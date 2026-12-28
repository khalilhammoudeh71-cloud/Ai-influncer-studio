import { AccountSetup } from "./AccountSetup";
import type { ChannelCommand } from "../../shared/channelAgent";
export type PublisherAgent = {
  ready: boolean;
  snapshot: () => unknown;
  apply: (cmd: ChannelCommand) => Promise<string>;
};
import React, { useEffect, useState } from "react";
import { authFetch } from "../services/imageService";
import {
  prepareWorkspaceValueForStorage,
  uploadWorkspaceVideo,
} from "../services/workspaceMediaService";

const socialSites = [
  { id: "youtube", label: "YouTube", url: "https://studio.youtube.com/" },
  { id: "instagram", label: "Instagram", url: "https://www.instagram.com/" },
  { id: "tiktok", label: "TikTok", url: "https://www.tiktok.com/tiktokstudio" },
];

const emptyTik = {
  comment: false,
  duet: false,
  stitch: false,
  disclose: false,
  own: false,
  partner: false,
};
function MoviePreview({ file }: { file: File }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return src ? (
    <video
      controls
      playsInline
      preload="metadata"
      className="w-full max-h-64"
      src={src}
    />
  ) : null;
}
function art(
  kind: string,
  text: string,
  source?: HTMLImageElement | HTMLVideoElement,
) {
  const c = document.createElement("canvas"),
    g = c.getContext("2d")!;
  const avatar = kind === "avatar",
    banner = kind === "banner";
  const w = (c.width = avatar ? 800 : banner ? 2560 : 1280),
    h = (c.height = avatar ? 800 : banner ? 1440 : 720);
  g.fillStyle = "#17151e";
  g.fillRect(0, 0, w, h);
  if (source) {
    const sw =
        source instanceof HTMLVideoElement
          ? source.videoWidth
          : source.naturalWidth,
      sh =
        source instanceof HTMLVideoElement
          ? source.videoHeight
          : source.naturalHeight;
    const scale = Math.max(w / sw, h / sh);
    g.drawImage(
      source,
      (w - sw * scale) / 2,
      (h - sh * scale) * 0.34,
      sw * scale,
      sh * scale,
    );
  }
  const fade = g.createLinearGradient(0, 0, w, 0);
  fade.addColorStop(0, "#100e19fa");
  fade.addColorStop(1, "#25183120");
  if (!avatar || !source) {
    g.fillStyle = fade;
    g.fillRect(0, 0, w, h);
    const x = banner ? 570 : 75;
    g.fillStyle = "#e7c47b";
    g.fillRect(x, h / 2 - 117, 110, 10);
    g.fillStyle = "white";
    g.font = "bold " + (avatar ? 274 : 106) + "px Georgia";
    const words = text.trim().split(/\s+/);
    if (avatar)
      g.fillText(
        words
          .slice(0, 2)
          .map((s) => s[0])
          .join("")
          .toUpperCase(),
        145,
        520,
        510,
      );
    else {
      const lines =
        text.length > 19
          ? [
              words.slice(0, Math.ceil(words.length / 2)),
              words.slice(Math.ceil(words.length / 2)),
            ]
          : [words];
      lines.forEach((line, i) =>
        g.fillText(
          line.join(" "),
          x,
          h / 2 + (lines.length === 1 ? 28 : -8) + i * 106,
          banner ? 1370 : 1050,
        ),
      );
    }
  }
  return c.toDataURL("image/jpeg", 0.89);
}
async function frame(file: File) {
  const v = document.createElement("video"),
    url = URL.createObjectURL(file);
  try {
    v.muted = true;
    v.playsInline = true;
    await new Promise<void>((ok, fail) => {
      const timer = setTimeout(
        () => fail(Error("Video preview timed out.")),
        15000,
      );
      v.onloadedmetadata = () => {
        v.currentTime = Math.min(1, v.duration / 3);
      };
      v.onseeked = () => {
        clearTimeout(timer);
        ok();
      };
      v.onerror = () => {
        clearTimeout(timer);
        fail(Error("Choose a playable MP4."));
      };
      v.src = url;
    });
    const c = document.createElement("canvas");
    c.width = 1280;
    c.height = 720;
    const s = Math.max(1280 / v.videoWidth, 720 / v.videoHeight);
    c.getContext("2d")!.drawImage(
      v,
      (1280 - v.videoWidth * s) / 2,
      (720 - v.videoHeight * s) / 2,
      v.videoWidth * s,
      v.videoHeight * s,
    );
    const img = new Image();
    img.src = c.toDataURL("image/jpeg", 0.92);
    await img.decode();
    return Object.assign(img, { duration: v.duration });
  } finally {
    URL.revokeObjectURL(url);
    v.removeAttribute("src");
    v.load();
  }
}
async function request(body?: object, verify = false) {
  const r = await authFetch(
    verify ? "/api/publishing?verify=accounts" : "/api/publishing",
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  if (!r.ok)
    throw Error(
      "Check your connection, account and posting times. Refresh before retrying.",
    );
  return r.headers.get("content-type")?.includes("application/json")
    ? r.json()
    : null;
}
type Clip = {
  file: File;
  image: HTMLImageElement & { duration: number };
  title: string;
  caption: string;
};
const field =
  "block w-full min-w-0 rounded-xl bg-zinc-900 border border-white/15 px-3 py-2 text-base text-white";
const button =
  "rounded-xl border border-white/20 px-4 py-2 font-semibold disabled:opacity-40";
type Finished = {
  url?: string;
  title?: string;
  caption?: string;
  network: string;
  style: string;
  id: string;
};
export default function Publisher({
  channelSetup = false,
  persona,
  episodes = [],
}: {
  channelSetup?: boolean;
  episodes?: Finished[];
  persona: { name: string; avatar?: string; niche?: string };
}) {
  const [open, setOpen] = useState(
    new URLSearchParams(location.search).has("youtube"),
  );
  return (
    <details
      className="premium-card mb-6 rounded-2xl p-4"
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary
        className={
          channelSetup
            ? "cursor-pointer rounded-xl bg-amber-200 px-4 py-3 font-bold text-zinc-950"
            : "cursor-pointer font-semibold text-amber-200"
        }
      >
        {channelSetup
          ? "Set up a channel & schedule posts"
          : "Channel kit & automatic publishing"}
        {!channelSetup && (
          <span className="block text-xs font-normal text-zinc-400 mt-1">
            YouTube · Instagram · TikTok
          </span>
        )}
      </summary>
      {open && <Panel persona={persona} episodes={episodes} />}
    </details>
  );
}
export function Panel({
  accountSetup = false, onNext, onManage, draftKey,
  agentRef,
  defaults,
  persona,
  episodes = [],
}: {
  accountSetup?: boolean;
  onNext?: () => void;
  onManage?: () => void;
  draftKey?: string;
  agentRef?: React.Ref<PublisherAgent>;
  defaults?: { network: string; days: number; bio: string };
  episodes?: Finished[];
  persona: { name: string; avatar?: string; niche?: string };
}) {
  const [name, N] = useState(persona.name),
    [photo, P] = useState<HTMLImageElement>(),
    [clips, C] = useState<Clip[]>([]),
    [data, D] = useState<any>(),
    [error, E] = useState(""),
    [busy, B] = useState(false);
  const [platform, F] = useState(defaults?.network || "youtube"),
    [visibility, V] = useState(""),
    [audience, A] = useState(""),
    [date, T] = useState(() => {
      if (!defaults) return "";
      const d = new Date();
      d.setDate(d.getDate() + 1);
      d.setHours(18, 0, 0, 0);
      return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16);
    }),
    [interval, I] = useState(defaults?.days || 1);
  const [chosen, choose] = useState(""),
    [bio, setBio] = useState(
      defaults?.bio ||
        persona.name +
          " shares original videos about " +
          (persona.niche || "the things that inspire us") +
          ".",
    );
  useEffect(() => {
    if (defaults) N(persona.name);
  }, [persona.name]);
  useEffect(() => {
    if (defaults?.days) I(defaults.days);
  }, [defaults?.days]);
  useEffect(() => {
    if (defaults?.bio) setBio(defaults.bio);
  }, [defaults?.bio]);
  useEffect(() => {
    if (defaults?.network) {
      F(defaults.network);
      choose("");
      V("");
      A("");
    }
  }, [defaults?.network]);
  const destinations =
    data?.accounts?.filter((a: any) => a.platform === platform) || [];
  const target =
    destinations.find((a: any) => a.id === chosen) ||
    (!chosen && destinations.length === 1 ? destinations[0] : null);
  const directTik = platform === "tiktok" && target?.native;
  const [tik, setTik] = useState(emptyTik);
  useEffect(() => {
    setTik(emptyTik);
    if (directTik) V("");
  }, [target?.id, directTik]);
  const info = directTik ? target?.info : null;
  const available = !!(
    data?.direct?.[platform] ||
    data?.ayrshare ||
    (platform === "youtube" && data?.google)
  );
  const callback =
    new URLSearchParams(location.search).get("youtube") ||
    new URLSearchParams(location.search).get("social");
  const artwork = React.useMemo(
    () => ({
      avatar: art("avatar", name, photo),
      banner: art("banner", name, photo),
    }),
    [name, photo],
  );
  const previews = React.useMemo(
    () => clips.map((c) => art("thumbnail", c.title, c.image)),
    [clips],
  );
  async function run(fn: () => Promise<void>) {
    B(true);
    E("");
    try {
      await fn();
    } catch (err) {
      E(err instanceof Error ? err.message : "Please try again.");
    } finally {
      B(false);
    }
  }
  const linking = React.useRef(false);
  const [connectionNote, note] = useState(
    callback === "create" ? "Create a channel on YouTube, then connect again."
    : callback === "retry" ? "Sign-in didn’t finish. Please try again." : ""
  );
  const [fallback, setFallback] = useState("");
  const setupRef = React.useRef(accountSetup);
  setupRef.current = accountSetup;
  const latestRefresh = React.useRef(0);
  async function refresh() {
    const version = ++latestRefresh.current;
    const next = await request(undefined, setupRef.current);
    if (version !== latestRefresh.current) return;
    D(next);
    if (next.accountLookupFailed)
      E("Could not verify connected social accounts. Refresh before posting.");
  }
  function switchNetwork(id: string) {
    if (id === platform) return;
    F(id);
    choose("");
    V("");
    A("");
  }
  function linkAccount(id: string, google: boolean) {
    setFallback("");
    note("");
    let tab = window.open("about:blank", "_blank");
    if (tab) {
      try {
        tab.opener = null;
        tab.sessionStorage.setItem("studio-link-window", "1");
      } catch {
        tab.close();
        tab = null;
      }
    }
    switchNetwork(id);
    void run(async () => {
      try {
        const result = await request(
          google
            ? { action: "google" }
            : {
                action: data?.direct?.[id] ? "direct" : "connect",
                network: id,
              },
        );
        const origin = new URL(result.url).origin;
        if (
          origin !==
          (google
            ? "https://accounts.google.com"
            : data?.direct?.[id]
              ? id === "instagram"
                ? "https://www.instagram.com"
                : "https://www.tiktok.com"
              : "https://profile.ayrshare.com")
        )
          throw Error("Unexpected account provider.");
        if (!tab || tab.closed) {
          if (draftKey && !clips.length && accountSetup && !data?.ayrshare) {
            sessionStorage.setItem("studio-account-draft", draftKey);
            window.location.assign(result.url);
            return;
          }
          setFallback(result.url);
          note("Your browser blocked the sign-in window. Open the link below, then return and refresh.");
          return;
        }
        linking.current = true;
        note("Finish connecting in the new tab. Your draft stays here.");
        tab.location.replace(result.url);
      } catch (err) {
        tab?.close();
        throw err;
      }
    });
  }
  useEffect(() => {
    if (accountSetup || !data) void run(refresh);
  }, [accountSetup]);
  useEffect(() => {
    const channel =
      typeof BroadcastChannel === "function"
        ? new BroadcastChannel("studio-publishing")
        : null;
    const resume = (event?: MessageEvent) => {
      if (!linking.current) return;
      if (event) {
        linking.current = false;
        note(
          event.data === "create"
            ? "Create a YouTube channel and connect again."
            : event.data === "retry"
              ? "Account did not connect. Try again."
              : "Check the connected accounts below.",
        );
      } else note("");
      void refresh().catch(() =>
        E("Could not verify the connection. Try Refresh."),
      );
    };
    const focus = () => resume();
    window.addEventListener("focus", focus);
    if (channel) channel.onmessage = resume;
    return () => {
      channel?.close();
      window.removeEventListener("focus", focus);
    };
  }, []);
  useEffect(() => {
    P(undefined);
    if (accountSetup || !persona.avatar) return;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => P(img);
    img.src = persona.avatar;
    return () => {
      img.onload = null;
    };
  }, [persona.avatar, accountSetup]);
  function due(i: number) {
    const d = new Date(date);
    d.setDate(d.getDate() + i * interval);
    return d.getTime();
  }
  async function queue() {
    const posts = [];
    for (const [i, c] of clips.entries()) {
      const video = await uploadWorkspaceVideo(c.file);
      const thumbnail =
        platform === "youtube"
          ? await prepareWorkspaceValueForStorage(previews[i])
          : null;
      posts.push({
        platform,
        account: target.id,
        native: !!target.native,
        tik: directTik
          ? { ...tik, duration: c.image.duration, consent: true }
          : undefined,
        visibility,
        video,
        thumbnail,
        title: c.title,
        caption: c.caption,
        due: due(i),
        kids: audience === "kids",
      });
    }
    await request({ action: "schedule", approved: true, posts });
    C([]);
    T("");
    await refresh();
  }
  const root = React.useRef<HTMLFieldSetElement>(null);
  React.useImperativeHandle(agentRef, () => ({
    ready: !busy && (!!data || !!error),
    snapshot: () => ({
      platform,
      account: target?.name,
      connections: data ? {
        youtube: !!(data.google || data.ayrshare),
        instagram: !!(data.direct?.instagram || data.ayrshare),
        tiktok: !!(data.direct?.tiktok || data.ayrshare),
        tiktokPrivateOnly: !!data.tiktokPrivateOnly,
      } : undefined,
      accounts: data?.accounts?.map((a: any) => ({
        platform: a.platform,
        name: a.name,
        reconnect: !!a.reconnect,
      })),
      visibility,
      audience,
      start: date,
      days: interval,
      name,
      bio,
      clips: clips.map((c, i) => ({
        clip: i + 1,
        title: c.title,
        caption: c.caption.slice(0, 240),
      })),
      posts: data?.posts?.slice(-20).map((p: any, i: number, list: any[]) => ({
        post: data.posts.length - list.length + i + 1,
        title: p.title,
        status: p.status,
        due: p.due,
        platform: p.platform,
      })),
    }),
    apply: async (cmd: ChannelCommand) => {
      if (busy) throw Error("Wait for the current publishing task to finish.");
      const network =
        cmd.action === "create" ? "youtube" : cmd.network || platform;
      const account = cmd.account
        ? data?.accounts?.filter(
            (a: any) => a.platform === network && a.name === cmd.account,
          )
        : null;
      if (cmd.account && account?.length !== 1)
        throw Error("Choose a connected destination in Publish.");
      if (
        cmd.visibility &&
        !(
          network === "youtube"
            ? ["public", "private", "unlisted"]
            : network === "instagram"
              ? ["public"]
              : ["public", "private", "friends", "followers"]
        ).includes(cmd.visibility)
      )
        throw Error("Choose a visibility supported by that network.");
      if (
        cmd.start &&
        (!Number.isFinite(Date.parse(cmd.start)) ||
          Date.parse(cmd.start) < Date.now() + 300000)
      )
        throw Error("Choose a local time at least five minutes ahead.");
      const index = (cmd.clip || 1) - 1;
      if (
        ["clip", "drop", "thumbnail"].includes(cmd.action) &&
        (!clips[index] || (!cmd.clip && clips.length > 1))
      )
        throw Error("Choose a clip number from the upload list.");
      const post = cmd.post && data?.posts?.[cmd.post - 1];
      if (cmd.action === "cancel" && post?.status !== "queued")
        throw Error("Choose a queued post by number.");
      if (network !== platform) {
        F(network);
        choose("");
        V("");
        A("");
      }
      if (account) choose(account[0].id);
      if (cmd.visibility && network !== "tiktok") V(cmd.visibility);
      if (cmd.audience) A(cmd.audience);
      if (cmd.start) T(cmd.start);
      if (cmd.days) I(cmd.days);
      if (cmd.name) N(cmd.name);
      if (cmd.bio) setBio(cmd.bio);
      if (cmd.action === "clip")
        C(
          clips.map((c, i) =>
            i === index
              ? {
                  ...c,
                  title: cmd.title || c.title,
                  caption: cmd.caption || c.caption,
                }
              : c,
          ),
        );
      if (cmd.action === "drop") C(clips.filter((_, i) => i !== index));
      if (cmd.action === "queue") await refresh();
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
      const find = (key: string) =>
        root.current?.querySelector<HTMLElement>(
          '[data-channel="' + key + '"]',
        );
      let key: string = cmd.action;
      if (key === "create" && accountSetup) {
        const link = find("create");
        if (!link) throw Error("YouTube setup is currently unavailable.");
        const details = link.closest("details");
        if (details) details.open = true;
        link.focus();
        return "Open YouTube to choose a name and create your channel. Then return and select Connect.";
      }
      if (key === "connect" && accountSetup) {
        const link = find("link-" + network);
        if (!link) return "This connection is not available yet. You can still plan videos for this platform.";
        link.focus();
        link.scrollIntoView({block: "center"});
        return "Use the highlighted button to sign in on the platform. Your password stays there.";
      }
      if (key === "connect")
        key =
          network === "youtube" && data?.google
            ? "google"
            : data?.direct?.[network]
              ? "direct"
              : "ayrshare";
      if (key === "cancel") key = "cancel-" + (cmd.post! - 1);
      if (key === "thumbnail" || key === "clip") key += "-" + index;
      if (key === "add") {
        const item = episodes[(cmd.episode || 1) - 1];
        if (!item?.url || (!cmd.episode && episodes.length > 1))
          throw Error("Choose a finished video by number.");
        const add = find("add-" + item.id) as HTMLButtonElement | null;
        if (!add || add.disabled)
          throw Error(
            "Choose an eligible video for the selected network that is not already in the list.",
          );
        add.click();
        return "Adding the finished video. Review its thumbnail and caption below.";
      }
      if (key === "schedule" && !clips.length) key = "upload";
      const el = find(key);
      if (el && !el.hidden) {
        const fold = el.closest("details");
        if (fold) fold.open = true;
        el.scrollIntoView({ block: "center" });
        el.focus({ preventScroll: true });
        if (["avatar", "banner"].includes(key) || cmd.action === "thumbnail")
          el.click();
      } else if (
        [
          "google",
          "direct",
          "ayrshare",
          "disconnect",
          "applyBrand",
          "create",
        ].includes(key)
      )
        throw Error(
          "This account action is unavailable. Check your selected network and connection.",
        );
      return cmd.action === "schedule"
        ? "Review the destination, videos, audience and times below. Nothing has been scheduled yet."
        : cmd.action === "cancel"
          ? "Confirm cancellation beside the selected post."
          : cmd.action === "queue"
            ? "Queue refreshed."
            : "Review the publishing controls below.";
    },
  }));
  const manualLink = fallback && (
    <a className="inline-block py-3 text-amber-200 underline" href={fallback} target="_blank" rel="noreferrer">
      Open secure sign-in ↗
    </a>
  );
  if (accountSetup && onNext && onManage) return (
    <fieldset className="min-w-0" ref={root}>
      <AccountSetup
        data={data} busy={busy} message={connectionNote} error={error}
        connect={linkAccount} next={onNext}
        refresh={() => { note(""); setFallback(""); void run(refresh); }}
        manage={id => {
          switchNetwork(id);
          onManage();
          requestAnimationFrame(() => {
            const fold = root.current?.querySelector<HTMLDetailsElement>("details[data-accounts]");
            if (fold) { fold.open = true; fold.scrollIntoView({block: "center"}); }
          });
        }}
      />
      {manualLink}
    </fieldset>
  );
  return (
    <fieldset
      ref={root}
      disabled={busy}
      className="mt-5 min-w-0 space-y-4 text-sm text-zinc-300"
    >
      <section className="space-y-3 rounded-2xl bg-white/5 p-4">
        <h2 className="text-lg font-semibold">Social accounts</h2>
        <p>Connect each account once. You approve which videos go live.</p>
        {connectionNote && <p role="status">{connectionNote}</p>}
        {manualLink}
        {data?.accounts?.some((a: any) => a.reconnect) && (
          <p role="alert">An account needs to reconnect. Open Accounts to check its status.</p>
        )}
        <div className="grid gap-2 lg:grid-cols-3">
          {socialSites.map((site) => {
            const linked =
              data?.accounts?.filter((a: any) => a.platform === site.id) || [];
            const google = site.id === "youtube" && !!data?.google;
            const enabled = google || data?.direct?.[site.id] || data?.ayrshare;
            return (
              <div
                key={site.id}
                className="min-w-0 rounded-xl border border-white/15 p-3 space-y-2"
              >
                <a
                  href={site.url}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-white underline"
                >
                  {site.label} ↗
                </a>
                <p className="break-words">
                  {linked.length
                    ? linked.map((a: any) => a.name).join(", ")
                    : !data
                      ? "Checking connection…"
                      : !enabled
                        ? "Coming soon"
                        : data.accountLookupFailed
                          ? "Status unknown"
                          : "Not connected"}
                </p>
                {site.id === "tiktok" && data?.direct?.tiktok && data.tiktokPrivateOnly &&
                  <p className="text-xs">Test accounts only · Private videos</p>}
                {linked.length ? (
                  <button
                    type="button"
                    className={button}
                    onClick={() => {
                      switchNetwork(site.id);
                      root.current
                        ?.querySelector('[data-channel="publish"]')
                        ?.scrollIntoView({ block: "center" });
                    }}
                  >
                    {platform === site.id ? "Selected" : "Use account"}
                  </button>
                ) : enabled ? (
                  <button
                    type="button"
                    className={button + " text-amber-200"}
                    onClick={() => linkAccount(site.id, google)}
                  >
                    Connect {site.label}
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
        <label>
          Network
          <select
            data-channel="publish"
            className={field}
            value={platform}
            onChange={(e) => switchNetwork(e.target.value)}
          >
            <option value="youtube">YouTube</option>
            <option value="instagram">Instagram Reels</option>
            <option value="tiktok">TikTok</option>
          </select>
        </label>
        {platform === "youtube" && (
          <a
            data-channel="create"
            className="block text-amber-200 underline"
            target="_blank"
            rel="noreferrer"
            href="https://www.youtube.com/channel_switcher"
          >
            Create a new channel on YouTube ↗
          </a>
        )}
        {directTik && target && !target.reconnect && !info && (
          <p role="status">
            TikTok is connected. Posting is paused until TikTok returns privacy
            options. Refresh under Manage connected accounts to try again.
          </p>
        )}
        {target?.reconnect && (
          <p role="alert">
            Reconnect this account under Manage connected accounts before
            posting.
          </p>
        )}
        {target && (
          <p>
            Posting to {target.name}
          </p>
        )}
        {data && !available && (
          <p>
            Automatic posting is unavailable for this network. You can still
            prepare your profile and download artwork and thumbnails.
          </p>
        )}
        <details data-accounts=""
          key={platform + String(destinations.length)}
          open={destinations.length > 1 && !target}
          className="space-y-3"
        >
          <summary className="cursor-pointer font-semibold">
            {target
              ? "Manage connected accounts"
              : available
                ? "More connection options"
                : "Check connection status"}
          </summary>
          {callback === "create" && (
            <p>
              Create your channel on YouTube, then continue with Google again.
            </p>
          )}
          {callback === "retry" && (
            <p>Sign-in did not finish. Try connecting your account again.</p>
          )}
          {callback === "connected" && (
            <p>Account connected. Review your destination below.</p>
          )}
          {data?.direct?.[platform] && (
            <button
              type="button"
              data-channel="direct"
              className={button}
              onClick={() => linkAccount(platform, false)}
            >
              Connect or reconnect{" "}
              {platform === "tiktok" ? "TikTok" : "Instagram"}
            </button>
          )}
          {platform === "youtube" && data?.google && (
            <>
              {" "}
              <button
                data-channel="google"
                type="button"
                className={button + " bg-white text-black"}
                disabled={!data?.google}
                onClick={() => linkAccount("youtube", true)}
              >
                Continue with Google
              </button>
            </>
          )}{" "}
          {destinations.length > 0 && (
            <label className="block">
              Destination
              <select
                className={field}
                value={target?.id || ""}
                onChange={(e) => choose(e.target.value)}
              >
                <option value="">Choose an account</option>
                {destinations.map((d: any) => (
                  <option key={d.id} value={d.id}>
                    {d.name} · {d.native ? "Direct" : "Ayrshare"}
                  </option>
                ))}
              </select>
            </label>
          )}
          {target?.native && (
            <div className="flex flex-wrap gap-2">
              {platform === "youtube" && (
                <button
                  data-channel="applyBrand"
                  type="button"
                  className={button}
                  onClick={() =>
                    run(async () => {
                      if (
                        !confirm(
                          "Replace the banner and description on " +
                            target.name +
                            "?",
                        )
                      )
                        return;
                      await request({
                        action: "brand",
                        id: target.id,
                        description: bio,
                        banner: await prepareWorkspaceValueForStorage(
                          artwork.banner,
                        ),
                      });
                      E("Channel details updated.");
                    })
                  }
                >
                  Apply banner & description
                </button>
              )}
              <button
                data-channel="disconnect"
                type="button"
                className={button}
                onClick={() =>
                  run(async () => {
                    await request({ action: "unlink", id: target.id });
                    choose("");
                    await refresh();
                  })
                }
              >
                Disconnect channel
              </button>
            </div>
          )}
          <div className="flex flex-wrap gap-2 items-center">
            <button
              data-channel="ayrshare"
              type="button"
              className={button}
              hidden={!data?.ayrshare}
              onClick={() => linkAccount(platform, false)}
            >
              Manage accounts via Ayrshare ↗
            </button>
            <button
              type="button"
              className={button}
              onClick={() => run(refresh)}
            >
              Refresh
            </button>
          </div>
        </details>
      </section>
      <details className="cw-fold space-y-4">
        <summary className="cursor-pointer font-semibold">
          Channel artwork & profile
        </summary>
        {platform === "youtube" && (
          <>
            {" "}
            <div className="flex gap-3 flex-wrap text-amber-200 underline">
              <a
                target="_blank"
                rel="noreferrer"
                href="https://www.youtube.com/channel_switcher"
              >
                Create a YouTube channel ↗
              </a>
              <a
                target="_blank"
                rel="noreferrer"
                href="https://studio.youtube.com/"
              >
                Apply artwork in YouTube Studio ↗
              </a>
            </div>
            <p>
              Choose your handle on YouTube. Download the artwork below, then
              open Customization in YouTube Studio.
            </p>
          </>
        )}{" "}
        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            Channel name
            <input
              data-channel="brand"
              className={field}
              value={name}
              maxLength={55}
              onChange={(e) => N(e.target.value)}
            />
          </label>
          <label>
            Channel portrait
            <input
              data-channel="portrait"
              className={field}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f)
                  void run(async () => {
                    const i = new Image();
                    i.src = URL.createObjectURL(f);
                    try {
                      await i.decode();
                      P(i);
                    } finally {
                      URL.revokeObjectURL(i.src);
                    }
                  });
              }}
            />
          </label>
        </div>
        <div className="flex gap-4">
          {["avatar", "banner"].map((k) => (
            <a
              data-channel={k}
              key={k}
              className="text-amber-200 min-w-0"
              download={k + ".jpg"}
              href={artwork[k as keyof typeof artwork]}
            >
              <img
                className={
                  "mb-2 h-24 object-contain " +
                  (k === "avatar" ? "rounded-full" : "rounded-xl")
                }
                src={artwork[k as keyof typeof artwork]}
                alt={k}
              />
              ↓ {k === "avatar" ? "Avatar" : "Banner"}
            </a>
          ))}
        </div>
        <label className="block">
          Suggested handle
          <input
            className={field}
            key={name}
            defaultValue={"@" + name.replace(/[^a-zA-Z0-9]/g, "").slice(0, 30)}
          />
        </label>
        <label className="block">
          Channel description
          <textarea
            className={field}
            value={bio}
            maxLength={1000}
            onChange={(e) => setBio(e.target.value)}
          />
        </label>
      </details>
      <h2 className="text-lg font-semibold">Your posting schedule</h2>
      {defaults && (
        <p>
          The schedule uses your local time. Adjust the start and spacing below.
        </p>
      )}{" "}
      <div className="grid sm:grid-cols-2 gap-3">
        <label>
          Visibility
          <select
            className={field}
            value={visibility}
            onChange={(e) => V(e.target.value)}
          >
            <option value="">Choose visibility</option>
            {(platform === "youtube"
              ? ["private", "unlisted", "public"]
              : platform === "instagram"
                ? ["public"]
                : directTik
                  ? ((info?.choices as string[]) || []).filter(
                      (x) => !tik.partner || x !== "private",
                    )
                  : ["private", "friends", "followers", "public"]
            ).map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        {directTik && info && (
          <div className="space-y-2">
            <p>
              Posting to {info.name}. Maximum length is {info.max} seconds per
              video.
            </p>
            {info.choices.length === 0 && (
              <p role="alert">
                No eligible visibility setting. During TikTok review, only
                private posts from eligible accounts are available.
              </p>
            )}
            {(
              [
                "comment",
                "duet",
                "stitch",
                "disclose",
                "own",
                "partner",
              ] as const
            ).map((k) => {
              if ((k === "own" || k === "partner") && !tik.disclose)
                return null;
              const disabled =
                ["comment", "duet", "stitch"].includes(k) && !info[k];
              return (
                <label key={k} className="block">
                  <input
                    type="checkbox"
                    checked={tik[k]}
                    disabled={disabled}
                    onChange={(e) => {
                      const on = e.target.checked;
                      if (k === "partner" && on && visibility === "private")
                        V("");
                      setTik({
                        ...tik,
                        [k]: on,
                        ...(k === "disclose" && !on
                          ? { own: false, partner: false }
                          : {}),
                      });
                    }}
                  />{" "}
                  {
                    {
                      comment: "Allow comments",
                      duet: "Allow Duet",
                      stitch: "Allow Stitch",
                      disclose: "Disclose commercial content",
                      own: "Your brand",
                      partner: "Branded content (paid partnership)",
                    }[k]
                  }{" "}
                  {disabled ? "· disabled by creator" : ""}
                </label>
              );
            })}
            {tik.partner ? (
              <p>Paid partnership posts cannot be private.</p>
            ) : tik.own ? (
              <p>These videos will be labeled promotional content.</p>
            ) : null}
            {clips.some((c) => c.image.duration > info.max) && (
              <p role="alert">Remove videos longer than {info.max} seconds.</p>
            )}
          </div>
        )}
        {platform === "youtube" && (
          <label>
            Audience
            <select
              className={field}
              value={audience}
              onChange={(e) => A(e.target.value)}
            >
              <option value="">Choose audience</option>
              <option value="general">Not made for kids</option>
              <option value="kids">Made for kids</option>
            </select>
          </label>
        )}
        <label>
          First post · local time
          <input
            type="datetime-local"
            className={field}
            value={date}
            onChange={(e) => T(e.target.value)}
          />
        </label>
        <label>
          Days between videos
          <input
            type="number"
            min="1"
            max="365"
            className={field}
            value={interval || ""}
            onChange={(e) => I(Number(e.target.value))}
          />
        </label>
      </div>
      {episodes
        .filter((e) => e.url && e.network.toLowerCase() === platform)
        .map((e) => (
          <button
            data-channel={"add-" + e.id}
            className={button}
            key={e.id}
            type="button"
            disabled={
              clips.length >= 20 ||
              clips.some((c) => c.file.name === e.id + ".mp4") ||
              (platform === "tiktok" && e.style === "UGC ad")
            }
            onClick={() =>
              run(async () => {
                const response = await fetch(e.url!, { credentials: "omit" });
                if (!response.ok)
                  throw Error(
                    "Video link expired. Select your downloaded MP4.",
                  );
                const blob = await response.blob();
                if (blob.size > 150 * 1024 * 1024)
                  throw Error("Choose a video up to 150 MB.");
                const file = new File([blob], e.id + ".mp4", {
                  type: "video/mp4",
                });
                C([
                  ...clips,
                  {
                    file,
                    image: await frame(file),
                    title: e.title || name,
                    caption: e.caption || "",
                  },
                ]);
              })
            }
          >
            + {e.title}
          </button>
        ))}
      <label className="block">
        Choose up to 20 MP4s in posting order. Each posts once, then the series
        stops.
        <input
          data-channel="upload"
          type="file"
          multiple
          accept="video/mp4"
          className={field}
          onChange={(e) => {
            const files = Array.from(e.target.files || []);
            e.target.value = "";
            void run(async () => {
              if (
                files.length + clips.length > 20 ||
                files.some((f) => f.type !== "video/mp4")
              )
                throw Error("Select up to 20 MP4 files.");
              if (files.some((f) => f.size > 150 * 1024 * 1024))
                throw Error("Choose MP4s up to 150 MB each.");
              const list = [];
              for (const file of files) {
                const topic = file.name
                  .replace(/\.mp4$/i, "")
                  .replace(/[-_]+/g, " ")
                  .trim();
                const tags = [name, persona.niche, topic]
                  .map((s) => s?.replace(/[^\p{L}\p{N}]/gu, "").slice(0, 35))
                  .filter(Boolean);
                list.push({
                  file,
                  image: await frame(file),
                  title: (topic + " | " + name).slice(0, 100),
                  caption:
                    "Behind the scenes with " +
                    name +
                    " — " +
                    topic +
                    "\n" +
                    tags.map((t) => "#" + t).join(" "),
                });
              }
              C([...clips, ...list]);
            });
          }}
        />
      </label>
      {clips.map((c, i) => (
        <div
          key={i}
          className="grid gap-3 sm:grid-cols-[160px_1fr] rounded-xl border border-white/10 p-3"
        >
          {directTik && <MoviePreview file={c.file} />}
          <a
            data-channel={"thumbnail-" + i}
            className="text-amber-200"
            download={"thumbnail-" + (i + 1) + ".jpg"}
            href={previews[i]}
          >
            <img
              className="rounded-md mb-2"
              src={previews[i]}
              alt={c.file.name}
            />
            ↓ Thumbnail
          </a>
          <div className="min-w-0 space-y-2">
            <p>
              {date ? new Date(due(i)).toLocaleString() : "Video " + (i + 1)}
            </p>
            <input
              data-channel={"clip-" + i}
              className={field}
              aria-label="Title"
              maxLength={100}
              value={c.title}
              onChange={(e) =>
                C(
                  clips.map((x) =>
                    x === c ? { ...c, title: e.target.value } : x,
                  ),
                )
              }
            />
            <textarea
              className={field}
              aria-label="Description and hashtags"
              maxLength={2000}
              value={c.caption}
              onChange={(e) =>
                C(
                  clips.map((x) =>
                    x === c ? { ...c, caption: e.target.value } : x,
                  ),
                )
              }
            />
            <button
              type="button"
              onClick={() => C(clips.filter((x) => x !== c))}
            >
              Remove video
            </button>
          </div>
        </div>
      ))}
      {clips.length > 0 && (
        <>
          <p>
            Choose a start at least five minutes ahead and finish within one
            year. By approving you confirm rights to the videos and music and
            authorize{" "}
            {target?.native
              ? socialSites.find((s) => s.id === platform)?.label
              : "Ayrshare"}{" "}
            to publish each video as shown.{" "}
            {platform === "tiktok"
              ? directTik
                ? "AI-generated label on."
                : "Only noncommercial content. AI label on. Comments, duet and stitch off."
              : platform === "youtube"
                ? "AI disclosure on. Custom thumbnails depend on YouTube eligibility."
                : ""}
          </p>
          {directTik && (
            <p>
              By posting, you agree to TikTok’s{" "}
              {tik.partner && (
                <>
                  <a
                    className="underline"
                    target="_blank"
                    rel="noreferrer"
                    href="https://www.tiktok.com/legal/page/global/bc-policy/en"
                  >
                    Branded Content Policy
                  </a>{" "}
                  and{" "}
                </>
              )}
              <a
                className="underline"
                target="_blank"
                rel="noreferrer"
                href="https://www.tiktok.com/legal/page/global/music-usage-confirmation/en"
              >
                Music Usage Confirmation
              </a>
              .
            </p>
          )}
          <button
            data-channel="schedule"
            type="button"
            className={button + " bg-amber-200 text-black"}
            disabled={
              !target ||
              target.reconnect ||
              (directTik &&
                (!info?.choices.includes(visibility) ||
                  (tik.disclose && !tik.own && !tik.partner) ||
                  (tik.partner && visibility === "private") ||
                  clips.some(
                    (c) =>
                      !(c.image.duration > 0 && c.image.duration <= info.max),
                  ))) ||
              !visibility ||
              !date ||
              due(0) < Date.now() + 300000 ||
              due(clips.length - 1) > Date.now() + 366 * 86400000 ||
              !Number.isInteger(interval) ||
              interval < 1 ||
              interval > 365 ||
              (platform === "youtube" && !audience) ||
              clips.some((c) => !c.title.trim())
            }
            onClick={() => run(queue)}
          >
            Approve & schedule {clips.length} for {target?.name || platform}
          </button>
        </>
      )}
      {busy && <p role="status">Working…</p>}
      {error && (
        <p role="alert" className="text-red-300">
          {error}
        </p>
      )}
      {data?.posts?.map((p: any, i: number) => (
        <div key={p.id} className="border-t border-white/10 pt-3 break-words">
          <span data-channel={i === 0 ? "queue" : undefined}>#{i + 1}</span>{" "}
          {p.title} · {p.platform} · {p.name} ·{" "}
          {new Date(p.due).toLocaleString()} · {p.status}{" "}
          {p.status === "queued" && (
            <button
              data-channel={"cancel-" + i}
              type="button"
              className={button}
              onClick={() =>
                run(async () => {
                  await request({ action: "cancel", id: p.id });
                  await refresh();
                })
              }
            >
              Cancel
            </button>
          )}
        </div>
      ))}
    </fieldset>
  );
}
