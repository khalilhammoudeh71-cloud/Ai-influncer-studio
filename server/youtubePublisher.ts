import {
  randomBytes,
  createCipheriv,
  createDecipheriv,
  createHash,
} from "node:crypto";
import { and, eq, like } from "drizzle-orm";
import { workspaceStates as s } from "../shared/schema";
import { db } from "./db";
import { bucket } from "./videoProject";
const callback = "/api/publishing/google/callback";
const oauth = () => ({
  client_id: process.env.YOUTUBE_CLIENT_ID || "",
  client_secret: process.env.YOUTUBE_CLIENT_SECRET || "",
  redirect_uri:
    (process.env.YOUTUBE_ORIGIN || "https://ai-influencerstudio.com") +
    callback,
});
export function googleReady() {
  return Boolean(
    oauth().client_id &&
      oauth().client_secret &&
      process.env.CRON_SECRET &&
      Buffer.from(process.env.YOUTUBE_TOKEN_KEY || "", "base64").length === 32,
  );
}
function key() {
  return Buffer.from(process.env.YOUTUBE_TOKEN_KEY!, "base64");
}
function seal(input: string, owner: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(owner));
  return Buffer.concat([
    iv,
    cipher.update(input),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");
}
function open(input: string, owner: string) {
  const b = Buffer.from(input, "base64"),
    cipher = createDecipheriv("aes-256-gcm", key(), b.subarray(0, 12));
  cipher.setAAD(Buffer.from(owner));
  cipher.setAuthTag(b.subarray(-16));
  return Buffer.concat([
    cipher.update(b.subarray(12, -16)),
    cipher.final(),
  ]).toString();
}
const cookie = "__Host-studio-youtube";
const options = {
  secure: true,
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
};
export function googleStart(owner: string, res: any) {
  if (!googleReady()) return res.sendStatus(503);
  const verifier = randomBytes(48).toString("base64url");
  const state = randomBytes(32).toString("hex");
  res.cookie(
    cookie,
    seal(
      JSON.stringify({ owner, state, verifier, expires: Date.now() + 600000 }),
      cookie,
    ),
    { ...options, maxAge: 600000 },
  );
  const { client_id, redirect_uri } = oauth();
  return res.json({
    url:
      "https://accounts.google.com/o/oauth2/v2/auth?" +
      new URLSearchParams({
        client_id,
        redirect_uri,
        state,
        scope: "https://www.googleapis.com/auth/youtube",
        response_type: "code",
        access_type: "offline",
        prompt: "select_account consent",
        code_challenge_method: "S256",
        code_challenge: createHash("sha256")
          .update(verifier)
          .digest("base64url"),
      }),
  });
}
async function token(args: Record<string, string>) {
  const { client_id, client_secret } = oauth();
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ client_id, client_secret, ...args }),
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) throw Error();
  const t = await r.json();
  if (!t.access_token) throw Error();
  return t;
}
const base = "https://www.googleapis.com/youtube/v3/",
  upload = "https://www.googleapis.com/upload/youtube/v3/";
async function youtube(access: string, url: string, init: RequestInit = {}) {
  const r = await fetch(url, {
    ...init,
    headers: { ...init.headers, Authorization: "Bearer " + access },
    signal: AbortSignal.timeout(90000),
  });
  if (!r.ok) throw Error();
  return r;
}
async function channel(access: string) {
  const data = await (
    await youtube(
      access,
      base + "channels?mine=true&part=snippet,brandingSettings",
    )
  ).json();
  if (!Array.isArray(data.items) || data.items.length > 1) throw Error();
  return data.items[0];
}
const where = (owner: string, id: string) =>
  and(eq(s.userId, owner), eq(s.stateKey, "yt:" + id));
export async function googleCallback(req: any, res: any) {
  res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
  try {
    if (!googleReady()) throw Error();
    const value = req.headers.cookie
      ?.split(/; */)
      .find((x: string) => x.startsWith(cookie + "="));
    const { owner, state, expires, verifier } = JSON.parse(
      open(decodeURIComponent(value.slice(cookie.length + 1)), cookie),
    );
    if (
      state !== req.query.state ||
      Date.now() > expires ||
      typeof req.query.code !== "string"
    )
      throw Error();
    res.clearCookie(cookie, options);
    const t = await token({
      code: req.query.code,
      grant_type: "authorization_code",
      redirect_uri: oauth().redirect_uri,
      code_verifier: verifier,
    });
    if (!t.refresh_token) throw Error();
    const c = await channel(t.access_token);
    if (!c) return res.redirect("/?youtube=create");
    const record = JSON.stringify({
      name: c.snippet.title,
      token: seal(t.refresh_token, owner + c.id),
    });
    await db
      .insert(s)
      .values({ userId: owner, stateKey: "yt:" + c.id, value: record })
      .onConflictDoUpdate({
        target: [s.userId, s.stateKey],
        set: { value: record, updatedAt: new Date() },
      });
    return res.redirect("/?youtube=connected");
  } catch {
    return res.redirect("/?youtube=retry");
  }
}
export async function listChannels(owner: string) {
  if (!googleReady()) return [];
  const rows = await db
    .select()
    .from(s)
    .where(and(eq(s.userId, owner), like(s.stateKey, "yt:%")));
  return rows.map((r: typeof s.$inferSelect) => ({
    platform: "youtube",
    id: r.stateKey.slice(3),
    name: JSON.parse(r.value).name,
    native: true,
  }));
}
export async function unlink(owner: string, id: string) {
  await db.delete(s).where(where(owner, id));
}
async function authorize(owner: string, id: string) {
  const [row] = await db.select().from(s).where(where(owner, id));
  if (!row || !googleReady()) throw Error();
  const t = await token({
    grant_type: "refresh_token",
    refresh_token: open(JSON.parse(row.value).token, owner + id),
  });
  const c = await channel(t.access_token);
  if (c?.id !== id) throw Error();
  return { access: t.access_token, c };
}
async function media(owner: string, ref: string, kind: string) {
  const prefix =
    "supabase-media://" + owner.slice("publish:".length) + "/" + kind + "/";
  if (
    !ref.startsWith(prefix) ||
    !/^[a-f0-9]{64}\.(jpg|mp4)$/.test(ref.slice(prefix.length))
  )
    throw Error();
  const { data, error } = await bucket().download(
    ref.slice("supabase-media://".length),
  );
  if (error || !data || data.size > 150 * 1024 * 1024) throw Error();
  return data;
}
export async function setBranding(owner: string, b: any) {
  const { access, c } = await authorize(owner, b.id);
  if (typeof b.description !== "string" || b.description.length > 1000)
    throw Error();
  const image = await media(owner, b.banner, "image");
  const result = await (
    await youtube(access, upload + "channelBanners/insert?uploadType=media", {
      method: "POST",
      headers: { "Content-Type": "image/jpeg" },
      body: image,
    })
  ).json();
  if (!result.url) throw Error();
  const brandingSettings = {
    channel: { ...c.brandingSettings?.channel, description: b.description },
    image: { bannerExternalUrl: result.url },
  };
  await youtube(access, base + "channels?part=brandingSettings", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: c.id, brandingSettings }),
  });
}
export async function postGoogle(owner: string, p: any) {
  const { access } = await authorize(owner, p.account);
  const file = await media(owner, p.video, "video");
  const init = await youtube(
    access,
    upload + "videos?uploadType=resumable&part=snippet,status",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Upload-Content-Type": "video/mp4",
        "X-Upload-Content-Length": String(file.size),
      },
      body: JSON.stringify({
        snippet: { title: p.title, description: p.caption, categoryId: "24" },
        status: {
          privacyStatus: p.visibility,
          containsSyntheticMedia: true,
          selfDeclaredMadeForKids: p.kids,
        },
      }),
    },
  );
  const url = new URL(init.headers.get("location") || "");
  if (url.protocol !== "https:" || !url.hostname.endsWith(".googleapis.com"))
    throw Error();
  const { id } = await (
    await youtube(access, url.href, {
      method: "PUT",
      headers: { "Content-Type": "video/mp4" },
      body: file,
    })
  ).json();
  if (!id) throw Error();
  p.providerId = id;
  p.status = "uploaded · check processing and visibility in Studio";
  if (p.thumbnail) {
    try {
      const thumb = await media(owner, p.thumbnail, "image");
      await youtube(
        access,
        upload +
          "thumbnails/set?uploadType=media&videoId=" +
          encodeURIComponent(id),
        {
          method: "POST",
          headers: { "Content-Type": "image/jpeg" },
          body: thumb,
        },
      );
    } catch {
      p.status = "uploaded · set thumbnail in Studio";
    }
  }
}
