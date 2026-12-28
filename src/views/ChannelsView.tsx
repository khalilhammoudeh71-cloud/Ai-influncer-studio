import { prepareWorkspaceValueForStorage } from "../services/workspaceMediaService";
import React, { useEffect, useState } from "react";
import { Sparkles, ArrowUpRight, Check, Clapperboard } from "lucide-react";
import { Persona } from "../types";
import {
  authFetch,
  generateImage,
  textToSpeech,
  fetchAvailableModels,
} from "../services/imageService";
import { pickDefaultImageModel } from "../../shared/mediaDefaults";
import { accountLocalStorage } from "../utils/accountStorage";
import Publisher from "../components/Publisher";
import type { SocialTrend } from "../services/apiService";

const earnings = {
  YouTube: [
    "Watch page ads · Shorts feed ads · YouTube Premium · Shopping and affiliate sales · Memberships · Super Chat, Stickers and Thanks",
    "https://support.google.com/youtube/answer/72857",
  ],
  Instagram: [
    "Subscriptions · Gifts on Reels · Creator marketplace · Branded content and partnership ads · Shopping · Invite-only bonuses where offered",
    "https://about.fb.com/news/2023/11/giving-creators-more-ways-to-earn-money-on-facebook-and-instagram/",
  ],
  TikTok: [
    "Creator Rewards · TikTok Shop and affiliate commissions · LIVE subscriptions and gifts · Video Gifts · Paid Series · TikTok One brand campaigns",
    "https://support.tiktok.com/en/business-and-creator",
  ],
};
const approaches = [
  [
    "Faceless",
    "Teach one useful technique with objects and diagrams. Offer an original downloadable checklist.",
  ],
  [
    "Children’s story",
    "Give a small animal a problem to solve. Consider book or illustration licensing for publishers. Mark child-directed content correctly and keep ads out of the story.",
  ],
  [
    "UGC ad",
    "Demonstrate one product in a real task. Pitch the brand a production fee and separate usage rights. Disclose ads and verify claims before posting.",
  ],
  [
    "Explainer",
    "Compare three approaches to a common problem. Offer a workshop or a paid guide.",
  ],
];
const networks = Object.keys(earnings),
  formats = ["Short form", "Long form"];
type Scene = { visual: string; narration: string };
type Episode = {
  id: string;
  topic: string;
  network: string;
  style: string;
  wide: boolean;
  status: string;
  title?: string;
  caption?: string;
  scenes?: Scene[];
  url?: string;
};
const button =
  "inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 text-sm font-semibold disabled:opacity-40";
const primary = button + " bg-amber-200 text-zinc-950";
const field =
  "w-full rounded-xl bg-zinc-900 border border-white/15 p-3 text-base text-white";
const card =
  "rounded-2xl border border-white/10 bg-white/[.035] p-5 space-y-4 min-w-0";
async function api(path: string, body?: object) {
  const r = await authFetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const result = await r.json().catch(() => null);
  if (!r.ok || !result)
    throw Error(result?.error || "Studio request failed. Try again.");
  return result;
}
async function jpeg(url: string, wide: boolean) {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = url;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = wide ? 1280 : 720;
  c.height = wide ? 720 : 1280;
  const scale = Math.max(c.width / img.width, c.height / img.height);
  c.getContext("2d")!.drawImage(
    img,
    (c.width - img.width * scale) / 2,
    (c.height - img.height * scale) / 2,
    img.width * scale,
    img.height * scale,
  );
  return c.toDataURL("image/jpeg", 0.9);
}
function Choices({
  items,
  value,
  change,
}: {
  items: string[];
  value: string[];
  change: (v: string[]) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((x) => (
        <button
          key={x}
          className={
            button +
            (value.includes(x)
              ? " bg-amber-200/10 text-amber-200 border-amber-200/60"
              : "")
          }
          aria-pressed={value.includes(x)}
          onClick={() =>
            change(
              value.includes(x) ? value.filter((y) => y !== x) : [...value, x],
            )
          }
        >
          {value.includes(x) && <Check size={14} />}
          {x}
        </button>
      ))}
    </div>
  );
}
export default function ChannelsView({ persona }: { persona: Persona }) {
  const key = "creator_series_" + persona.id;
  const [initial] = useState(() => {
    try {
      return JSON.parse(accountLocalStorage.getItem(key) || "{}") || {};
    } catch {
      return {};
    }
  });
  const [platforms, setPlatforms] = useState<string[]>(
      initial.platforms || ["YouTube"],
    ),
    [forms, setForms] = useState<string[]>(initial.forms || [formats[0]]),
    [topic, setTopic] = useState(initial.topic || persona.niche || ""),
    [style, setStyle] = useState(approaches[0][0]);
  const [episodes, setEpisodes] = useState<Episode[]>(initial.episodes || []),
    [trends, setTrends] = useState<SocialTrend[]>([]),
    [research, setResearch] = useState<any>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState("");
  useEffect(() => {
    accountLocalStorage.setItem(
      key,
      JSON.stringify({ platforms, forms, topic, episodes }),
    );
  }, [platforms, forms, topic, episodes]);
  function patch(id: string, changes: Partial<Episode>) {
    setEpisodes((prev) =>
      prev.map((x) => (x.id === id ? { ...x, ...changes } : x)),
    );
  }
  async function run(label: string, fn: () => Promise<void>) {
    setError("");
    setBusy(label);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Try again.");
    } finally {
      setBusy("");
    }
  }
  async function agent(e: Episode, render: boolean) {
    try {
      if (!render) {
        patch(e.id, { status: "Writing script" });
        const s = await api("series/script", {
          wide: e.wide,
          topic: e.topic,
          network: e.network,
          style: e.style,
        });
        patch(e.id, { ...s, status: "Ready to review" });
        return;
      }
      const frames = [];
      const model = pickDefaultImageModel(await fetchAvailableModels());
      if (!model || !e.scenes) throw Error("No image model available.");
      for (const [index, scene] of e.scenes.entries()) {
        patch(e.id, {
          status:
            "Illustrating scene " + (index + 1) + " of " + e.scenes.length,
        });
        const result = await generateImage({
          persona: {
            id: "none",
            name: "",
            niche: "",
            tone: "",
            visualStyle: "Editorial illustration",
          } as Persona,
          modelId: model.id,
          prompt: scene.visual,
          preservePromptVerbatim: true,
          identityLock: false,
          aspectRatio: e.wide ? "16:9" : "9:16",
          allowNsfw: false,
        });
        const image = await jpeg(
          (Array.isArray(result) ? result[0] : result).imageUrl,
          e.wide,
        );
        patch(e.id, { status: "Narrating scene " + (index + 1) });
        const { audioUrl } = await textToSpeech({
          text: scene.narration,
          engine: "elevenlabs",
          voiceName: "nova",
        });
        frames.push({
          image: await prepareWorkspaceValueForStorage(image),
          audio: await prepareWorkspaceValueForStorage(audioUrl),
        });
      }
      patch(e.id, { status: "Assembling MP4" });
      const { url } = await api("series/render", { frames, wide: e.wide });
      patch(e.id, { url, status: "Ready · download within 7 days" });
    } catch (error) {
      patch(e.id, {
        status:
          "Stopped · " + (error instanceof Error ? error.message : "Try again"),
      });
    }
  }
  function batch(list: Episode[], render: boolean) {
    if (
      render &&
      !confirm(
        "Generate " +
          list.length +
          " illustrated videos using up to " +
          list.reduce((n, e) => n + (e.scenes?.length || 0), 0) +
          " images and the same number of voice generations? Studio credits apply.",
      )
    )
      return;
    void run(render ? "Producing videos" : "Writing scripts", async () => {
      const queue = [...list];
      async function worker() {
        while (queue.length) await agent(queue.shift()!, render);
      }
      await Promise.all([worker(), worker()]);
    });
  }
  function plan() {
    const list = platforms.flatMap((network) =>
      forms.map((format) => ({
        id: crypto.randomUUID(),
        topic,
        network,
        wide: format === formats[1],
        style,
        status: "Waiting",
      })),
    );
    setEpisodes((prev) => [...list, ...prev]);
    batch(list, false);
  }
  const ready = episodes.filter((e) => e.scenes && !e.url);
  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 pb-32 text-zinc-100 md:p-8">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-widest text-amber-200">
          YouTube · Instagram · TikTok
        </p>
        <h1 className="text-3xl md:text-5xl font-serif">
          Create a channel & automate your posts
        </h1>
        <p className="text-zinc-400">
          Set up a channel or connect one you own. Create a video series, then choose how often your approved videos go live.
        </p>
      </header>
      <Publisher persona={persona} episodes={episodes} channelSetup />
      <fieldset disabled={!!busy} className="min-w-0 space-y-5">
        <div className="grid gap-5 lg:grid-cols-2">
          <section className={card}>
            <h2 className="text-xl font-semibold">Plan your content</h2>
            <Choices items={networks} value={platforms} change={setPlatforms} />
            <Choices items={formats} value={forms} change={setForms} />
            <label className="block text-sm">
              Niches or episode brief
              <textarea
                className={field + " mt-2"}
                maxLength={500}
                value={topic}
                placeholder="Budget travel, packing light, overnight trains"
                onChange={(e) => setTopic(e.target.value)}
              />
            </label>
            <div className="flex gap-2 flex-wrap">
              <button
                className={button}
                onClick={() =>
                  run("Checking social trends", async () => {
                    const t = await api("social/trends?platform=all");
                    setTrends(t.trends.slice(0, 8));
                    if (!t.trends.length)
                      throw Error("No recent social signals available.");
                  })
                }
              >
                Explore social trends
              </button>
              <button
                className={button}
                disabled={!topic.trim()}
                onClick={() =>
                  run("Searching the web", async () => {
                    setResearch(null);
                    setResearch(await api("series/research", { topic }));
                  })
                }
              >
                Find products & ideas · credits
              </button>
            </div>
          </section>
          <section className={card}>
            <h2 className="text-xl font-semibold">Ways to earn</h2>
            {platforms.map((p) => (
              <div key={p}>
                <a
                  className="text-amber-200 inline-flex items-center gap-1"
                  href={earnings[p as keyof typeof earnings][1]}
                  target="_blank"
                  rel="noreferrer"
                >
                  {p}
                  <ArrowUpRight size={14} />
                </a>
                <p className="text-sm leading-6">
                  {earnings[p as keyof typeof earnings][0]}
                </p>
              </div>
            ))}
            <p className="text-sm text-zinc-400">
              Across platforms, consider sponsorships, UGC production,
              licensing, affiliate links, paid communities, crowdfunding,
              merchandise, digital products, courses and services. Check
              availability, original content rules and eligibility in each
              account. Income is never guaranteed.
            </p>
          </section>
        </div>
        {(trends.length > 0 || research) && (
          <section className={card}>
            <h2 className="text-xl">Choose an idea to use as your brief</h2>
            {trends.map((t) => (
              <div key={t.id} className="flex items-center gap-3">
                <button
                  className="text-left grow"
                  onClick={() => setTopic(t.title.slice(0, 500))}
                >
                  {t.platform} · {t.title}
                </button>
                {/^https:\/\//.test(t.sourceUrl) && (
                  <a
                    className="text-amber-200"
                    target="_blank"
                    rel="noreferrer"
                    href={t.sourceUrl}
                  >
                    Source
                  </a>
                )}
              </div>
            ))}
            {research?.ideas.map((idea: string) => (
              <button
                key={idea}
                className={button + " text-left"}
                onClick={() => {
                  setTopic(idea.slice(0, 500));
                  if (/^product/i.test(idea)) setStyle("UGC ad");
                }}
              >
                {idea}
              </button>
            ))}
            {research && (
              <p className="text-sm">
                Research sources · Product ideas are independent suggestions.
                Verify details before filming.{" "}
                {research.sources.map((s: any) => (
                  <a
                    key={s.url}
                    className="underline mr-3 text-amber-200"
                    target="_blank"
                    rel="noreferrer"
                    href={s.url}
                  >
                    {s.title}
                  </a>
                ))}
              </p>
            )}
          </section>
        )}
        <section className={card}>
          <h2 className="text-xl font-semibold">Plan your series</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {approaches.map(([label, desc]) => (
              <button
                key={label}
                aria-pressed={style === label}
                className={
                  "text-left rounded-xl p-4 border " +
                  (style === label
                    ? "border-amber-200 bg-amber-100/5"
                    : "border-white/10")
                }
                onClick={() => setStyle(label)}
              >
                <strong className="text-amber-100">{label}</strong>
                <p className="text-sm text-zinc-300 mt-2">{desc}</p>
              </button>
            ))}
          </div>
          <p className="text-sm">
            One script per platform and format. Short videos use three vertical
            scenes for Shorts, Reels or TikTok. Long videos use eight landscape
            chapters. Check the destination’s length limits. Review each script
            before rendering.
          </p>
          <button
            className={primary}
            disabled={!topic.trim() || !platforms.length || !forms.length}
            onClick={plan}
          >
            <Sparkles size={16} />
            Draft {platforms.length * forms.length} scripts · uses credits
          </button>
        </section>
        {ready.length > 1 && (
          <button className={primary} onClick={() => batch(ready, true)}>
            Generate all {ready.length} videos · credits
          </button>
        )}
        {episodes.map((e) => (
          <article key={e.id} className={card}>
            <p className="text-amber-200 text-xs uppercase tracking-wide">
              {e.network} · {e.wide ? "Long form" : "Short form"} · {e.style}
            </p>
            <h3 className="text-xl font-semibold">{e.title || e.topic}</h3>
            <p>{e.caption}</p>
            <p role="status">{e.status}</p>
            {e.url ? (
              <>
                <video
                  controls
                  preload="metadata"
                  className="max-h-96 max-w-full"
                  src={e.url}
                />
                <a
                  href={e.url}
                  target="_blank"
                  rel="noreferrer"
                  className={button}
                >
                  Open MP4
                </a>
              </>
            ) : e.scenes ? (
              <>
                <details>
                  <summary className="cursor-pointer">
                    Review scenes & narration
                  </summary>
                  {e.scenes.map((s, i) => (
                    <div key={i} className="my-3">
                      <p>Scene {i + 1}</p>
                      {(["visual", "narration"] as const).map((k) => (
                        <label key={k} className="block capitalize">
                          {k}
                          <textarea
                            className={field}
                            maxLength={1100}
                            value={s[k]}
                            onChange={(event) =>
                              patch(e.id, {
                                scenes: e.scenes?.map((x) =>
                                  x === s
                                    ? { ...x, [k]: event.target.value }
                                    : x,
                                ),
                              })
                            }
                          />
                        </label>
                      ))}
                    </div>
                  ))}
                </details>
                <button className={primary} onClick={() => batch([e], true)}>
                  <Clapperboard size={16} />
                  Generate illustrated video · credits
                </button>
              </>
            ) : (
              <button className={button} onClick={() => batch([e], false)}>
                Retry script · credits
              </button>
            )}
            <button
              className="ml-3 text-sm text-zinc-400"
              onClick={() => setEpisodes((prev) => prev.filter((x) => x !== e))}
            >
              Remove from list
            </button>
          </article>
        ))}
      </fieldset>
      {busy && (
        <p
          className="sticky bottom-24 rounded-xl bg-zinc-800 p-4 text-amber-200"
          role="status"
        >
          {busy}… Keep this tab open until the batch finishes.
        </p>
      )}
      {error && (
        <p className="text-red-300" role="alert">
          {error}
        </p>
      )}
    </main>
  );
}
