import {
  directAccounts,
  directStart,
  directUnlink,
  directDelivery,
  ready,
  tikSettings,
} from "./directSocial";
import {
  googleReady,
  googleStart,
  listChannels,
  postGoogle,
  setBranding,
  unlink,
} from "./youtubePublisher";
import { Router } from "express";
import { randomUUID } from "node:crypto";
import { and, eq, like, lte, asc, or } from "drizzle-orm";
import { workspaceStates as states } from "../shared/schema";
import { db } from "./db";
import { bucket } from "./videoProject";

const enabled = () =>
  configured() || googleReady() || ready("instagram") || ready("tiktok");
const networks = ["youtube", "instagram", "tiktok"];
const prefix = "publish:";
const configured = () =>
  Boolean(process.env.AYRSHARE_API_KEY && process.env.CRON_SECRET);
const match = (owner: string, key: string) =>
  and(eq(states.userId, owner), eq(states.stateKey, key));
async function load(owner: string, key: string) {
  return (await db.select().from(states).where(match(owner, key)))[0]?.value;
}
async function api(path: string, profile?: string, body?: object) {
  if (!configured()) throw Error();
  const result = await fetch("https://api.ayrshare.com/api/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + process.env.AYRSHARE_API_KEY,
      "Content-Type": "application/json",
      ...(profile ? { "Profile-Key": profile } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(45000),
  });
  const data = await result.json();
  if (!result.ok || data.status === "error" || data.errors?.length)
    throw Error();
  return data;
}
async function accounts(profile: string) {
  const user = await api("user", profile);
  const linked = (user.accounts || []).filter(
    (a: any) =>
      networks.includes(a.platform) &&
      a.linkedAccountId &&
      user.activeSocialAccounts?.includes(a.platform),
  );
  const primary = linked.map((a: any) => ({
    platform: a.platform,
    id: String(a.linkedAccountId),
    name: a.displayName || a.externalId || a.platform,
    linked: a.linkedAccountId,
  }));
  const legacy = (user.displayNames || [])
    .filter(
      (a: any) =>
        !primary.some((x: any) => x.platform === a.platform) &&
        (a.platform === "youtube" ? a.channelId : a.id) &&
        networks.includes(a.platform) &&
        user.activeSocialAccounts?.includes(a.platform) &&
        (user.accounts || []).filter((x: any) => x.platform === a.platform)
          .length <= 1 &&
        user.displayNames.filter((x: any) => x.platform === a.platform)
          .length === 1,
    )
    .map((a: any) => ({
      platform: a.platform,
      id: String(a.channelId || a.id),
      name:
        a.handle ||
        a.channelTitle ||
        a.username ||
        a.displayName ||
        String(a.id),
      linked: user.accounts?.find((x: any) => x.platform === a.platform)
        ?.linkedAccountId,
    }));
  return [...primary, ...legacy];
}
export function validatePost(item: any, user: string) {
  const {
    platform,
    visibility,
    video,
    thumbnail,
    title,
    caption,
    due,
    account,
    kids,
  } = item;
  const choices: Record<string, string[]> = {
    youtube: ["public", "private", "unlisted"],
    instagram: ["public"],
    tiktok: ["public", "private", "friends", "followers"],
  };
  const valid = (ref: string, kind: string, extension: string) =>
    typeof ref === "string" &&
    ref.startsWith("supabase-media://" + user + "/" + kind + "/") &&
    new RegExp("^[a-f0-9]{64}[.]" + extension + "$").test(
      ref.slice(("supabase-media://" + user + "/" + kind + "/").length),
    );
  if (
    !networks.includes(platform) ||
    !choices[platform].includes(visibility) ||
    !valid(video, "video", "mp4") ||
    (thumbnail && !valid(thumbnail, "image", "jpg")) ||
    typeof title !== "string" ||
    !title.trim() ||
    title.length > 100 ||
    /[<>]/.test(title) ||
    typeof caption !== "string" ||
    caption.length > 2000 ||
    !Number.isSafeInteger(due) ||
    due < Date.now() + 30000 ||
    due > Date.now() + 366 * 86400000 ||
    typeof account !== "string" ||
    (platform === "youtube" && typeof kids !== "boolean")
  )
    throw Error();
  return {
    platform,
    visibility,
    video,
    thumbnail: thumbnail || null,
    title,
    caption,
    due,
    account,
    kids: kids === true,
  };
}
type Post = ReturnType<typeof validatePost>;
export function payload(
  p: Post,
  id: string,
  media: string,
  thumb?: string,
  linked?: string,
) {
  const { platform, title, caption, visibility } = p;
  return {
    platforms: [platform],
    ...(linked ? { linkedAccountIds: { [platform]: linked } } : {}),
    mediaUrls: [media],
    isVideo: true,
    idempotencyKey: id,
    post: (platform === "youtube" ? "" : title + "\n") + caption,
    ...(platform === "youtube"
      ? {
          youTubeOptions: {
            title,
            visibility,
            thumbNail: thumb,
            madeForKids: p.kids,
            containsSyntheticMedia: true,
          },
        }
      : platform === "tiktok"
        ? {
            tikTokOptions: {
              visibility,
              isAIGenerated: true,
              disableComments: true,
              disableDuet: true,
              disableStitch: true,
            },
          }
        : { instagramOptions: { shareReelsFeed: true, isAIGenerated: true } }),
  };
}
export const publisher = Router();
publisher.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
publisher.all("/", async (req: any, res) => {
  const owner = prefix + req.user.id;
  try {
    const b = req.body || {};
    let profile = await load(owner, "profile");
    if (req.method === "GET") {
      const rows: (typeof states.$inferSelect)[] = await db
        .select()
        .from(states)
        .where(and(eq(states.userId, owner), like(states.stateKey, "post:%")));
      const posts = rows
        .map((row) => {
          const { title, due, platform, status, name, providerId } = JSON.parse(
            row.value,
          );
          return {
            id: row.stateKey,
            title,
            due,
            platform,
            status,
            name,
            providerId,
          };
        })
        .sort((a, b) => a.due - b.due);
      let accountLookupFailed = false;
      const external =
        configured() && profile
          ? await accounts(profile).catch(() => {
              accountLookupFailed = true;
              return [];
            })
          : [];
      const [youtube, direct] = await Promise.all([
        listChannels(owner, req.query.verify === "accounts"),
        directAccounts(owner),
      ]);
      return res.json({
        accountLookupFailed,
        configured: enabled(),
        tiktokPrivateOnly: process.env.TIKTOK_AUDITED !== "true",
        direct: { instagram: ready("instagram"), tiktok: ready("tiktok") },
        ayrshare: configured(),
        google: googleReady(),
        posts,
        accounts: [
          ...youtube,
          ...direct,
          ...external,
        ],
      });
    }
    if (req.method !== "POST") return res.sendStatus(405);
    if (
      b.action === "cancel" &&
      typeof b.id === "string" &&
      b.id.startsWith("post:")
    ) {
      const value = await load(owner, b.id);
      if (!value || JSON.parse(value).status !== "queued")
        return res.sendStatus(409);
      const removed = await db
        .delete(states)
        .where(and(match(owner, b.id), eq(states.value, value)))
        .returning();
      return res.sendStatus(removed.length ? 200 : 409);
    }
    if (b.action === "direct") return directStart(b.network, owner, res);
    if (b.action === "google") return googleStart(owner, res);
    if (b.action === "unlink") {
      if (String(b.id).startsWith("direct:")) await directUnlink(owner, b.id);
      else await unlink(owner, b.id);
      return res.sendStatus(200);
    }
    if (b.action === "brand") {
      await setBranding(owner, b);
      return res.sendStatus(200);
    }
    if (!enabled()) return res.sendStatus(503);
    if (b.action === "connect") {
      if (!configured() || (b.network && !networks.includes(b.network)))
        return res.sendStatus(400);
      if (!profile) {
        const result = await api("profiles", undefined, {
          title: "Studio " + req.user.id,
        });
        if (!result.profileKey) throw Error();
        await db
          .insert(states)
          .values({
            userId: owner,
            stateKey: "profile",
            value: result.profileKey,
          })
          .onConflictDoNothing();
        profile = await load(owner, "profile");
      }
      if (!profile) throw Error();
      const { url } = await api("profiles/generateJWT", undefined, {
        profileKey: profile,
        allowedSocial: b.network ? [b.network] : networks,
        redirect:
          (process.env.YOUTUBE_ORIGIN || "https://ai-influencerstudio.com") +
          "/?social=return",
      });
      if (new URL(url).origin !== "https://profile.ayrshare.com") throw Error();
      return res.json({ url });
    }
    if (
      b.action !== "schedule" ||
      b.approved !== true ||
      !Array.isArray(b.posts) ||
      !b.posts.length ||
      b.posts.length > 20
    )
      return res.sendStatus(400);
    const connected = [
      ...(await listChannels(owner)),
      ...(await directAccounts(owner)),
      ...(profile && configured() && b.posts.some((p: any) => !p.native)
        ? await accounts(profile)
        : []),
    ];
    const rows = b.posts.map((item: any) => {
      const p = validatePost(item, req.user.id);
      const target = connected.find(
        (a: any) =>
          a.id === p.account &&
          a.platform === p.platform &&
          Boolean(a.native) === Boolean(item.native),
      );
      if (!target || target.reconnect) throw Error();
      const tik =
        target.native && p.platform === "tiktok"
          ? tikSettings(item.tik, target.info, p.visibility)
          : undefined;
      return {
        userId: owner,
        stateKey: "post:" + p.platform + ":" + p.due,
        updatedAt: new Date(p.due),
        value: JSON.stringify({
          ...p,
          name: target.name,
          tik,
          native: !!target.native,
          status: "queued",
          id: randomUUID(),
        }),
      };
    });
    await db.insert(states).values(rows);
    return res.sendStatus(201);
  } catch {
    return res.status(400).json({
      error:
        "Check the connected account, video and schedule. Each platform needs a unique time.",
    });
  }
});

async function sign(ref: string) {
  const { data, error } = await bucket().createSignedUrl(
    ref.slice("supabase-media://".length),
    7200,
  );
  if (error || !data?.signedUrl) throw Error();
  return data.signedUrl;
}
export async function deliver(row: typeof states.$inferSelect) {
  const p = JSON.parse(row.value);
  const processing =
    p.status === "processing" &&
    p.native &&
    ["instagram", "tiktok"].includes(p.platform) &&
    p.providerId;
  if ((!processing && p.status !== "queued") || p.due > Date.now()) return;
  const where = match(row.userId, row.stateKey);
  const claim = await db
    .update(states)
    .set({
      updatedAt: new Date(),
      value: JSON.stringify({ ...p, status: "sending" }),
    })
    .where(and(where, eq(states.value, row.value)))
    .returning();
  if (!claim.length) return;
  p.status = "blocked";
  try {
    const profile = await load(row.userId, "profile");
    if (Date.now() - p.due > 3600000) throw Error();
    if (p.native && ["instagram", "tiktok"].includes(p.platform)) {
      if (processing) p.status = "processing";
      await directDelivery(
        row.userId,
        p,
        processing ? undefined : await sign(p.video),
      );
    } else if (p.native) {
      p.status = "check YouTube Studio before retrying";
      await postGoogle(row.userId, p);
    } else {
      if (!profile) throw Error();
      const target = (await accounts(profile)).find(
        (a: any) => a.platform === p.platform && a.id === p.account,
      );
      if (!target) throw Error();
      const body = payload(
        p,
        p.id,
        await sign(p.video),
        p.thumbnail ? await sign(p.thumbnail) : undefined,
        target.linked,
      );
      p.status = "check provider before retrying";
      const result = await api("post", profile, body);
      if (!result.id) throw Error();
      p.providerId = result.id;
      p.status = result.status === "success" ? "published" : "submitted";
    }
  } catch {
    /* Ambiguous requests must never be automatically replayed. */
  }
  await db
    .update(states)
    .set({ value: JSON.stringify(p), updatedAt: new Date() })
    .where(where);
}
export async function publishingWorker(req: any, res: any) {
  if (
    !enabled() ||
    req.headers.authorization !== "Bearer " + process.env.CRON_SECRET
  )
    return res.sendStatus(401);
  try {
    const rows: (typeof states.$inferSelect)[] = await db
      .select()
      .from(states)
      .where(
        and(
          like(states.userId, "publish:%"),
          like(states.stateKey, "post:%"),
          or(
            like(states.value, '%"status":"queued"%'),
            like(states.value, '%"status":"processing"%'),
          ),
          lte(states.updatedAt, new Date()),
        ),
      )
      .orderBy(asc(states.updatedAt))
      .limit(12);
    for (let i = 0; i < rows.length; i += 3)
      await Promise.all(rows.slice(i, i + 3).map(deliver));
    res.json({ checked: rows.length });
  } catch {
    res.sendStatus(500);
  }
}
