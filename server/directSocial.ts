import { randomBytes } from "node:crypto";
import { and, eq, like } from "drizzle-orm";
import { workspaceStates as states } from "../shared/schema";
import { db } from "./db";
import { seal, open } from "./socialVault";

type Network = "instagram" | "tiktok";
const ig = "https://graph.instagram.com/";
const graph = ig + "v27.0/";
const tt = "https://open.tiktokapis.com/v2/";
const cookieOptions = {
  secure: true,
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
};
function config(n: Network) {
  if (n !== "instagram" && n !== "tiktok") throw Error();
  const env = process.env;
  const instagram = n === "instagram";
  const key = (instagram ? env.INSTAGRAM_APP_ID : env.TIKTOK_CLIENT_KEY) || "";
  const secret =
    (instagram ? env.INSTAGRAM_APP_SECRET : env.TIKTOK_CLIENT_SECRET) || "";
  const redirect_uri =
    (env.YOUTUBE_ORIGIN || "https://ai-influencerstudio.com") +
    "/api/publishing/" +
    n +
    "/callback";
  const scope = instagram
    ? "instagram_business_basic,instagram_business_content_publish"
    : "user.info.basic,video.publish";
  return { key, secret, redirect_uri, scope, instagram };
}
export function ready(n: Network) {
  const { key, secret } = config(n);
  return !!(
    key &&
    secret &&
    process.env.CRON_SECRET &&
    Buffer.from(process.env.YOUTUBE_TOKEN_KEY || "", "base64").length === 32
  );
}
export function directStart(n: Network, owner: string, res: any) {
  if (!ready(n)) return res.sendStatus(503);
  const { key, redirect_uri, scope, instagram } = config(n);
  const state = randomBytes(32).toString("hex"),
    cookie = "__Host-studio-" + n;
  res.cookie(
    cookie,
    seal(
      JSON.stringify({ owner, state, expires: Date.now() + 600000 }),
      cookie,
    ),
    { ...cookieOptions, maxAge: 600000 },
  );
  const params = new URLSearchParams({
    redirect_uri,
    response_type: "code",
    scope,
    state,
  });
  params.set(instagram ? "client_id" : "client_key", key);
  const url = instagram
    ? "https://www.instagram.com/oauth/authorize?"
    : "https://www.tiktok.com/v2/auth/authorize/";
  return res.json({ url: url + (instagram ? "" : "?") + params });
}
class ProviderFailure extends Error {}
async function json(url: string, init: RequestInit = {}) {
  const r = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(25000),
    redirect: "error",
  });
  const b = await r.json().catch(() => null);
  if (!r.ok || !b || (b.error && b.error.code !== "ok")) {
    const code = b?.error?.code ?? b?.error;
    const safe = [
      "invalid_grant", "invalid_client", "invalid_request", "scope_not_authorized",
      "access_token_invalid", "unauthorized", "invalid_scope", "invalid_redirect_uri",
      "invalid_client_key", "invalid_client_secret", "invalid_code", "server_error",
    ];
    const endpoint = !url.startsWith(tt) ? "instagram"
      : url.includes("oauth/token") ? "token"
      : url.includes("creator_info") ? "creator" : "tiktok";
    const reason = safe.includes(code) ? code : "other";
    throw new ProviderFailure([endpoint, r.status, reason].join(" "));
  }
  return b;
}
async function tik(token: string, path: string, body: object = {}) {
  const r = await json(tt + "post/publish/" + path + "/", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json; charset=UTF-8",
    },
    body: JSON.stringify(body),
  });
  return r.data;
}
function tikToken(args: Record<string, string>) {
  const { key, secret } = config("tiktok");
  return json(tt + "oauth/token/", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_key: key,
      client_secret: secret,
      ...args,
    }),
  });
}
function insta(token: string, path: string, body?: Record<string, string>) {
  return json(graph + path, {
    headers: { Authorization: "Bearer " + token },
    ...(body ? { method: "POST", body: new URLSearchParams(body) } : {}),
  });
}
type Credentials = { token: string; refresh?: string; expires: number };
function tokens(t: any): Credentials {
  if (!t.access_token || !(Number(t.expires_in) > 0)) throw Error();
  return {
    token: t.access_token,
    refresh: t.refresh_token,
    expires: Date.now() + Number(t.expires_in) * 1000,
  };
}
async function exchange(n: Network, code: string, progress: (stage: string) => void) {
  const { instagram, key, secret, redirect_uri, scope } = config(n);
  const args = { redirect_uri, code, grant_type: "authorization_code" };
  if (!instagram) {
    progress("token");
    const t = await tikToken(args);
    progress("token fields");
    if (!t.open_id || !t.refresh_token) throw Error();
    const auth = tokens(t);
    progress("permission");
    if (!t.scope?.split(/[,\s]+/).includes("video.publish")) throw Error();
    progress("profile");
    // Creator publishing settings are checked separately on refresh and before posting.
    const profile = await json(tt + "user/info/?fields=open_id,display_name,avatar_url", {
      headers: { Authorization: "Bearer " + auth.token },
    }).catch(() => null);
    const user = profile?.data?.user;
    if (user && user.open_id !== t.open_id) throw Error();
    const creator = user?.display_name ? null : await tik(auth.token, "creator_info/query");
    return {
      id: t.open_id,
      avatar: user?.avatar_url,
      name: user?.display_name || creator?.creator_username || creator?.creator_nickname,
      auth,
    };
  }
  const form = new FormData();
  for (const [k, v] of Object.entries({
    ...args,
    client_id: key,
    client_secret: secret,
  }))
    form.set(k, v);
  const response = await json("https://api.instagram.com/oauth/access_token", {
    method: "POST",
    body: form,
  });
  const t = response.data?.[0] || response;
  if (
    !t.access_token ||
    !scope.split(",").every((s) => t.permissions?.includes(s))
  )
    throw Error();
  const auth = tokens(
    await json(
      ig +
        "access_token?" +
        new URLSearchParams({
          grant_type: "ig_exchange_token",
          client_secret: secret,
          access_token: t.access_token,
        }),
    ),
  );
  const me = await insta(auth.token, "me?fields=user_id,username,profile_picture_url");
  return { id: me.user_id, name: me.username, avatar: me.profile_picture_url, auth };
}
export function directCallback(n: Network) {
  return async (req: any, res: any) => {
    res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
    const cookie = "__Host-studio-" + n;
    let stage = "session";
    try {
      if (!ready(n)) throw Error();
      const v = req.headers.cookie
        ?.split(/; */)
        .find((s: string) => s.startsWith(cookie + "="));
      const { state, owner, expires } = JSON.parse(
        open(decodeURIComponent(v.slice(cookie.length + 1)), cookie),
      );
      if (
        state !== req.query.state ||
        Date.now() > expires ||
        typeof req.query.code !== "string"
      )
        throw Error();
      res.clearCookie(cookie, cookieOptions);
      stage = "exchange";
      const { id, name, auth, avatar } = await exchange(n, req.query.code, (step) => { stage = step; });
      if (!id || !name) throw Error();
      stage = "storage";
      const stateKey = "direct:" + n + ":" + id;
      const value = JSON.stringify({
        name,
        avatar,
        auth: seal(JSON.stringify(auth), owner + stateKey),
      });
      await db
        .insert(states)
        .values({ userId: owner, stateKey, value })
        .onConflictDoUpdate({
          target: [states.userId, states.stateKey],
          set: { value, updatedAt: new Date() },
        });
      return res.redirect("/?social=connected");
    } catch (err) {
      const reason = err instanceof ProviderFailure ? err.message
        : err instanceof TypeError ? "request" : "validation";
      console.warn("Social callback failed", n, stage, reason);
      return res.redirect("/?social=retry");
    }
  };
}
const match = (owner: string, id: string) =>
  and(eq(states.userId, owner), eq(states.stateKey, id));
export async function directUnlink(owner: string, id: string) {
  if (!/^direct:(instagram|tiktok):.+$/.test(id)) throw Error();
  await db.delete(states).where(match(owner, id));
}
async function authorize(owner: string, n: Network, id: string) {
  if (!ready(n) || !id.startsWith("direct:" + n + ":")) throw Error();
  const [row] = await db.select().from(states).where(match(owner, id));
  if (!row) throw Error();
  const saved = JSON.parse(row.value),
    auth: Credentials = JSON.parse(open(saved.auth, owner + id));
  if (auth.expires > Date.now() + (n === "instagram" ? 7 * 86400000 : 600000))
    return auth.token;
  const t =
    n === "instagram"
      ? await json(
          ig +
            "refresh_access_token?" +
            new URLSearchParams({
              grant_type: "ig_refresh_token",
              access_token: auth.token,
            }),
        )
      : await tikToken({
          grant_type: "refresh_token",
          refresh_token: auth.refresh!,
        });
  if (
    n === "tiktok" &&
    ("direct:tiktok:" + t.open_id !== id || !t.refresh_token)
  )
    throw Error();
  const next = tokens(t);
  const result = await db
    .update(states)
    .set({
      value: JSON.stringify({
        ...saved,
        auth: seal(JSON.stringify(next), owner + id),
      }),
      updatedAt: new Date(),
    })
    .where(and(match(owner, id), eq(states.value, row.value)))
    .returning();
  if (!result.length) throw Error();
  return next.token;
}
const privacy: Record<string, string> = {
  public: "PUBLIC_TO_EVERYONE",
  private: "SELF_ONLY",
  friends: "MUTUAL_FOLLOW_FRIENDS",
  followers: "FOLLOWER_OF_CREATOR",
};
export function creatorOptions(info: any) {
  return {
    name: info.creator_username || info.creator_nickname,
    choices: Object.keys(privacy).filter(
      (x) =>
        (x === "private" || process.env.TIKTOK_AUDITED === "true") &&
        info.privacy_level_options?.includes(privacy[x]),
    ),
    max: Number(info.max_video_post_duration_sec),
    comment: info.comment_disabled === false,
    duet: info.duet_disabled === false,
    stitch: info.stitch_disabled === false,
  };
}
export async function directAccounts(owner: string) {
  if (!ready("instagram") && !ready("tiktok")) return [];
  const rows = await db
    .select()
    .from(states)
    .where(and(eq(states.userId, owner), like(states.stateKey, "direct:%")));
  return Promise.all(
    rows
      .filter((row: any) => ready(row.stateKey.split(":")[1]))
      .map(async (row: any) => {
        const id = row.stateKey,
          platform = id.split(":")[1],
          account = {
            id,
            platform,
            name: JSON.parse(row.value).name,
            avatar: JSON.parse(row.value).avatar,
            native: true,
          };
        try {
          const token = await authorize(owner, platform, id);
          if (platform === "instagram") return account;
          const creator = await tik(token, "creator_info/query").catch((err) => {
            if (err instanceof ProviderFailure && /401|access_token_invalid|scope_not_authorized/.test(err.message)) throw err;
            return null;
          });
          if (!creator) return account;
          const info = creatorOptions(creator);
          return { ...account, avatar: creator.creator_avatar_url || account.avatar, name: info.name || account.name, info };
        } catch {
          return { ...account, reconnect: true };
        }
      }),
  );
}
export function tikSettings(
  options: any,
  info: ReturnType<typeof creatorOptions>,
  visibility: string,
) {
  if (
    !options ||
    !info?.choices.includes(visibility) ||
    !(options.duration > 0 && options.duration <= info.max) ||
    options.consent !== true
  )
    throw Error();
  const { comment, duet, stitch, own, partner, duration } = options;
  if (
    [comment, duet, stitch, own, partner].some((x) => typeof x !== "boolean") ||
    typeof duration !== "number" ||
    (comment && !info.comment) ||
    (duet && !info.duet) ||
    (stitch && !info.stitch) ||
    (partner && visibility === "private")
  )
    throw Error();
  return { comment, duet, stitch, own, partner, duration, consent: true };
}

export function uploadPlan(size: number) {
  if (!Number.isSafeInteger(size) || size < 1 || size > 150 * 1024 * 1024)
    throw Error();
  const chunk_size = Math.min(size, 10_000_000);
  return {
    source: "FILE_UPLOAD",
    video_size: size,
    chunk_size,
    total_chunk_count: Math.floor(size / chunk_size),
  };
}
async function uploadTik(token: string, p: any, url: string) {
  const info = creatorOptions(await tik(token, "creator_info/query"));
  const o = tikSettings(p.tik, info, p.visibility);
  const head = await fetch(url, {
    method: "HEAD",
    signal: AbortSignal.timeout(15000),
  });
  if (!head.ok) throw Error();
  const plan = uploadPlan(Number(head.headers.get("content-length")));
  const { publish_id, upload_url } = await tik(token, "video/init", {
    post_info: {
      title: p.title + "\n" + p.caption,
      privacy_level: privacy[p.visibility],
      disable_comment: !o.comment,
      disable_duet: !o.duet,
      disable_stitch: !o.stitch,
      brand_content_toggle: o.partner,
      brand_organic_toggle: o.own,
      is_aigc: true,
    },
    source_info: plan,
  });
  if (!publish_id || new URL(upload_url).protocol !== "https:") throw Error();
  p.providerId = publish_id;
  p.status = "check TikTok before retrying";
  for (let i = 0; i < plan.total_chunk_count; i++) {
    const start = i * plan.chunk_size;
    const end =
      (i === plan.total_chunk_count - 1
        ? plan.video_size
        : start + plan.chunk_size) - 1;
    const range = start + "-" + end;
    const r = await fetch(url, {
      headers: { Range: "bytes=" + range },
      signal: AbortSignal.timeout(30000),
    });
    if (!r.ok || (plan.total_chunk_count > 1 && r.status !== 206))
      throw Error();
    const body = await r.arrayBuffer();
    if (body.byteLength !== end - start + 1) throw Error();
    const sent = await fetch(upload_url, {
      method: "PUT",
      headers: {
        "Content-Type": "video/mp4",
        "Content-Range": "bytes " + range + "/" + plan.video_size,
      },
      body,
      signal: AbortSignal.timeout(45000),
      redirect: "error",
    });
    if (!sent.ok) throw Error();
  }
  p.status = "processing";
}
export async function directDelivery(owner: string, p: any, media?: string) {
  const token = await authorize(owner, p.platform, p.account);
  if (p.platform === "tiktok") {
    if (media) return uploadTik(token, p, media);
    const result = await tik(token, "status/fetch", {
      publish_id: p.providerId,
    });
    p.status =
      result.status === "PUBLISH_COMPLETE"
        ? "published"
        : result.status === "FAILED"
          ? "failed"
          : "processing";
    return;
  }
  const id = encodeURIComponent(p.account.slice("direct:instagram:".length));
  if (media) {
    const container = await insta(token, id + "/media", {
      media_type: "REELS",
      video_url: media,
      caption: p.title + "\n" + p.caption,
    });
    if (!container.id) throw Error();
    p.providerId = container.id;
    p.status = "processing";
    return;
  }
  const { status_code } = await insta(
    token,
    encodeURIComponent(p.providerId) + "?fields=status_code",
  );
  if (status_code === "IN_PROGRESS") {
    p.status = "processing";
    return;
  }
  if (status_code === "PUBLISHED") {
    p.status = "published";
    return;
  }
  if (status_code !== "FINISHED") {
    p.status = "failed";
    return;
  }
  p.status = "check Instagram before retrying";
  const reel = await insta(token, id + "/media_publish", {
    creation_id: p.providerId,
  });
  if (!reel.id) throw Error();
  p.providerId = reel.id;
  p.status = "published";
}
