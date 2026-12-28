import { prepareWorkspaceValueForStorage } from "../services/workspaceMediaService";
import React, { useEffect, useState } from "react";
import "./ChannelWizard.css";
import {
  ArrowRight,
  ArrowLeft,
  TrendingUp,
  Map,
  Moon,
  ShoppingBag,
  Utensils,
  Sparkles,
  ArrowUpRight,
  Check,
  Clapperboard,
} from "lucide-react";
import { Persona } from "../types";
import {
  authFetch,
  generateImage,
  textToSpeech,
  fetchAvailableModels,
} from "../services/imageService";
import { pickDefaultImageModel } from "../../shared/mediaDefaults";
import { accountLocalStorage } from "../utils/accountStorage";
import { Panel } from "../components/Publisher";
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
const examples = [
  {
    label: "Faceless travel",
    title: "Weekend Atlas",
    icon: Map,
    idea: "A faceless guide to exploring a new city in 48 hours on a small budget",
  },
  {
    label: "Children’s stories",
    title: "Little Lantern Tales",
    icon: Moon,
    idea: "Bedtime stories about a little fox who helps a different forest friend each night",
  },
  {
    label: "Product demos",
    title: "Everyday Test Lab",
    icon: ShoppingBag,
    idea: "UGC product demos that show how everyday gadgets solve one small problem",
  },
  {
    label: "Quick recipes",
    title: "Five Ingredient Kitchen",
    icon: Utensils,
    idea: "Quick dinner recipes using just five ingredients and one pan",
  },
];
const ideas = examples.map((item) => item.idea);
const workspaceKey = "creator_series_workspace_v2";
export default function ChannelsView({
  personas = [],
}: {
  personas?: Persona[];
}) {
  const [draft, selectDraft] = useState(workspaceKey);
  const saved = React.useMemo(
    () =>
      personas.flatMap((p) => {
        const id = "creator_series_" + p.id;
        try {
          const old = JSON.parse(accountLocalStorage.getItem(id) || "null");
          if (
            old?.brief ||
            old?.episodes?.length ||
            (old?.topic && old.topic !== p.niche)
          )
            return [{ id, label: old.channel || old.topic || p.name }];
        } catch {}
        return [];
      }),
    [personas],
  );
  return (
    <ChannelWizard
      key={draft}
      storageKey={draft}
      saved={saved}
      selectDraft={selectDraft}
    />
  );
}
function ChannelWizard({
  storageKey: key,
  saved,
  selectDraft,
}: {
  storageKey: string;
  saved: { id: string; label: string }[];
  selectDraft: (id: string) => void;
}) {
  const [initial] = useState(() => {
    try {
      return JSON.parse(accountLocalStorage.getItem(key) || "{}") || {};
    } catch {
      return {};
    }
  });

  const [showTrends, show] = useState(false);
  const ideaBox = React.useRef<HTMLTextAreaElement>(null);

  const [step, setStep] = useState<number>(
    [1, 2, 3].includes(initial.step) ? initial.step : 0,
  );
  const [brief, setBrief] = useState<string>(initial.brief || "");
  const [days, setDays] = useState<number>(initial.days || 3);
  const [reason, explain] = useState(initial.reason || "");
  const [channel, setChannel] = useState(initial.channel || examples[0].title);
  const [bio, setBio] = useState(initial.bio || "");
  const [editing, edit] = useState(false);
  const [publishVisited, visit] = useState(step === 3);
  const heading = React.useRef<HTMLHeadingElement>(null);
  const stages = ["Idea", "Plan", "Videos", "Publish"];
  const titles = [
    "What’s your channel about?",
    "Your channel plan",
    "Bring your scripts to life",
    "Set up automatic publishing",
  ];
  function go(i: number) {
    setError("");
    if (i === 3) visit(true);
    setStep(i);
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      heading.current?.closest("main")?.scrollIntoView({ block: "start" });
    });
  }
  const [platforms, setPlatforms] = useState<string[]>(
      initial.platforms || ["YouTube"],
    ),
    [forms, setForms] = useState<string[]>(initial.forms || [formats[0]]),
    [topic, setTopic] = useState(initial.topic ?? ""),
    [style, setStyle] = useState(initial.style || approaches[0][0]);
  const [episodes, setEpisodes] = useState<Episode[]>(initial.episodes || []),
    [trends, setTrends] = useState<SocialTrend[]>([]),
    [research, setResearch] = useState<any>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState("");
  useEffect(() => {
    accountLocalStorage.setItem(
      key,
      JSON.stringify({
        platforms,
        forms,
        topic,
        episodes,
        step,
        style,
        days,
        reason,
        channel,
        bio,
        brief,
      }),
    );
  }, [
    platforms,
    forms,
    topic,
    episodes,
    step,
    style,
    days,
    reason,
    channel,
    bio,
    brief,
  ]);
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
    go(2);
    batch(list, false);
  }
  const ready = episodes.filter((e) => e.scenes && !e.url);

  const count = platforms.length * forms.length;
  function suggest(input: string, custom?: any) {
    const story = /children|kids|bedtime|fairy tale/i.test(input);
    const product = /^product|ugc|product demo|sponsored/i.test(input);
    const wide =
      story || /documentary|long.form|deep dive|full tutorial/i.test(input);
    const visual = /beauty|fashion|makeup|outfit|recipe|skincare/i.test(input);
    const network =
      product || visual
        ? "Instagram"
        : /tiktok/i.test(input)
          ? "TikTok"
          : "YouTube";
    if (brief !== input || custom) {
      setPlatforms([custom?.platform || network]);
      setForms([custom?.format || formats[wide ? 1 : 0]]);
      setStyle(
        custom?.style ||
          approaches[
            story
              ? 1
              : product
                ? 2
                : /faceless|objects|hands.only/i.test(input)
                  ? 0
                  : 3
          ][0],
      );
      setDays(custom?.days || (wide ? 7 : 3));
      const example = examples.find((item) => item.idea === input);
      setChannel(
        custom?.name ||
          example?.title ||
          (story
            ? "Little Lantern Tales"
            : product
              ? "Everyday Test Lab"
              : visual
                ? "The Daily Edit"
                : input.split(/\s+/).slice(0, 4).join(" ").slice(0, 55)),
      );
      setBio(
        custom?.bio ||
          (story
            ? "Original illustrated stories for curious young listeners."
            : input.slice(0, 250)),
      );
      explain(
        custom?.reason ||
          (wide
            ? "Eight chapters give the story room to develop. A weekly release leaves time to review the narration."
            : product
              ? "A vertical product demo fits Reels. Start with one use case and show the result."
              : visual
                ? "Reels are a good fit for showing a visual change in three quick scenes."
                : "Start with one useful takeaway in three vertical scenes. Test the idea before investing in a longer episode."),
      );
      setBrief(input);
    }
    setTopic(input);
    edit(false);
    go(1);
  }
  const next = (label: string, i: number) => (
    <button className={primary} onClick={() => go(i)}>
      {label}
      <ArrowRight size={17} />
    </button>
  );
  return (
    <main className="channel-wizard">
      {saved.length > 0 && (
        <label className="mb-4 flex flex-wrap items-center gap-2 text-sm text-zinc-300">
          Channel draft
          <select
            disabled={!!busy}
            className="min-w-0 max-w-full rounded-lg bg-zinc-900 p-2"
            value={key}
            onChange={(e) => selectDraft(e.target.value)}
          >
            <option value={workspaceKey}>Independent channel</option>
            {saved.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <nav aria-label="Channel setup">
        {stages.map((label, i) => (
          <button
            key={label}
            disabled={!!busy}
            aria-current={step === i ? "step" : undefined}
            onClick={() =>
              i === 1 && brief !== topic.trim()
                ? suggest(topic.trim() || ideas[0])
                : go(i)
            }
          >
            <span>{i + 1}</span>
            {label}
          </button>
        ))}
      </nav>
      <h1 ref={heading} tabIndex={-1}>
        {titles[step]}
      </h1>
      <fieldset disabled={!!busy} className="min-w-0 space-y-5">
        {step === 0 && (
          <>
            <div className="cw-intro">
              <div className="cw-copy">
                <p>
                  Choose any topic, with or without a persona. I can suggest
                  ideas based on what’s trending on Instagram and TikTok.
                </p>
                <label>
                  Channel idea
                  <textarea
                    rows={3}
                    maxLength={500}
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    ref={ideaBox}
                    placeholder="Describe your channel or tap “Suggest trending ideas” below."
                  />
                </label>
                <button
                  className="cw-link"
                  aria-expanded={showTrends}
                  aria-controls="cw-trends"
                  onClick={() => {
                    if (showTrends) {
                      show(false);
                      return;
                    }
                    show(true);
                    void run("Checking social trends", async () => {
                      const t = await api("social/trends?platform=all");
                      const posts: SocialTrend[] = t.trends.filter(
                        (x: SocialTrend) => x.title?.trim(),
                      );
                      setTrends(posts.slice(0, 5));
                      if (!posts.length)
                        throw Error(
                          "No recent trends found. Try again later or choose an example.",
                        );
                    });
                  }}
                >
                  <TrendingUp size={18} />
                  {showTrends
                    ? "Hide trending ideas"
                    : "Suggest trending ideas"}
                </button>
                <div hidden={!showTrends} id="cw-trends" className="cw-trends">
                  {busy === "Checking social trends" ? (
                    <p role="status">Checking Instagram and TikTok…</p>
                  ) : (
                    trends.map((post, i) => {
                      const subject = post.title.trim().slice(0, 96);
                      const idea =
                        [
                          "Explain why people are sharing",
                          "Show a beginner how to try",
                          "Compare three different takes on",
                          "Tell the story behind",
                          "Answer common questions about",
                        ][i] +
                        " “" +
                        subject +
                        "”";
                      return (
                        <div key={post.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setTopic(idea);
                              show(false);
                              ideaBox.current?.focus();
                            }}
                          >
                            {idea}
                          </button>
                          {/^https:\/\//.test(post.sourceUrl) ? (
                            <a
                              href={post.sourceUrl}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {post.platform} source ↗
                            </a>
                          ) : (
                            <small>{post.platform}</small>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
                <div className="cw-actions">
                  <button
                    className={primary}
                    disabled={!topic.trim()}
                    onClick={() => suggest(topic.trim())}
                  >
                    Build my plan <ArrowRight size={17} />
                  </button>
                  <small>Free preview</small>
                </div>
              </div>
              <aside aria-label="Channel examples">
                <h2>Try a channel idea</h2>
                {examples.map(({ label, icon: Icon, idea }) => (
                  <button
                    type="button"
                    key={label}
                    aria-pressed={topic === idea}
                    onClick={() => {
                      setTopic(idea);
                    }}
                  >
                    <Icon size={21} aria-hidden="true" />
                    <span>{label}</span>
                    {topic === idea ? (
                      <Check size={18} />
                    ) : (
                      <ArrowRight size={16} />
                    )}
                  </button>
                ))}
              </aside>
            </div>
            <details className="cw-fold">
              <summary>Research products and video ideas</summary>
              <div className="flex gap-2 flex-wrap">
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
              {research && (
                <section className={card}>
                  <h2 className="text-xl">
                    Choose an idea to use as your brief
                  </h2>
                  {research?.ideas.map((idea: string) => (
                    <button
                      key={idea}
                      className={button + " text-left"}
                      onClick={() => {
                        suggest(idea.slice(0, 500));
                        if (/^product/i.test(idea)) setStyle("UGC ad");
                      }}
                    >
                      {idea}
                    </button>
                  ))}
                  {research && (
                    <p className="text-sm">
                      Research sources · Product ideas are independent
                      suggestions. Verify details before filming.{" "}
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
            </details>
            <div className="cw-actions">
              {episodes.length > 0 && (
                <button className="cw-link" onClick={() => go(2)}>
                  My videos ({episodes.length})
                </button>
              )}
              <button className="cw-link" onClick={() => go(3)}>
                Already have videos? Set up publishing <ArrowRight size={16} />
              </button>
            </div>
          </>
        )}
        {step === 1 && (
          <>
            <section className="cw-plan">
              <h2>{channel}</h2>
              <p>{topic}</p>
              <dl>
                {[
                  ["Platform", platforms.join(" + ")],
                  ["Video", forms.join(" + ")],
                  ["Style", style],
                  ["Post every", days + " days"],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v || "Choose below"}</dd>
                  </div>
                ))}
              </dl>
              <p>{reason}</p>
              <div className="cw-actions">
                <button
                  className="cw-link"
                  aria-expanded={editing}
                  onClick={() => edit(!editing)}
                >
                  {editing ? "Done editing" : "Customize plan"}
                </button>
                <button
                  className="cw-link"
                  disabled={!topic.trim()}
                  onClick={() =>
                    run("Personalizing your plan", async () => {
                      const result = await api("series/plan", { topic });
                      suggest(result.idea, result);
                    })
                  }
                >
                  <Sparkles size={16} />
                  Refine with AI · uses credits
                </button>
              </div>
              {editing && (
                <div className="space-y-3">
                  <label>
                    Channel name
                    <input
                      className={field}
                      maxLength={55}
                      value={channel}
                      onChange={(e) => setChannel(e.target.value)}
                    />
                  </label>
                  <label>
                    First episode
                    <textarea
                      className={field}
                      value={topic}
                      maxLength={500}
                      onChange={(e) => {
                        setTopic(e.target.value);
                        setBrief(e.target.value);
                        explain("");
                      }}
                    />
                  </label>
                  <p>Choose one or more platforms and formats.</p>
                  <Choices
                    items={networks}
                    value={platforms}
                    change={setPlatforms}
                  />
                  <Choices items={formats} value={forms} change={setForms} />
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

                  <label>
                    Days between videos
                    <input
                      className={field}
                      type="number"
                      min={1}
                      max={365}
                      value={days || ""}
                      onChange={(e) => setDays(Number(e.target.value))}
                    />
                  </label>
                </div>
              )}
            </section>
            <details className="cw-fold">
              <summary>How could this channel earn money?</summary>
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
            </details>
            <p className="text-sm">
              Check factual claims before publishing. You’ll review the script
              before generating images or narration.
            </p>
            <div className="cw-actions">
              <button className={button} onClick={() => go(0)}>
                Back
              </button>
              <button
                className={primary}
                disabled={
                  !Number.isInteger(days) ||
                  days < 1 ||
                  days > 365 ||
                  !topic.trim() ||
                  !platforms.length ||
                  !forms.length
                }
                onClick={plan}
              >
                <Sparkles size={16} />
                Draft {count} {count === 1 ? "script" : "scripts"} · uses
                credits
              </button>
            </div>
          </>
        )}
        {step === 2 && (
          <>
            {!episodes.length && (
              <p>
                Draft a script in Plan, or skip to Publish to use an existing
                MP4.
              </p>
            )}
            <div className="cw-actions">
              <button
                className={button}
                onClick={() => suggest(topic.trim() || ideas[0])}
              >
                <ArrowLeft size={16} />
                Plan
              </button>
              {next("Set up publishing", 3)}
            </div>
            {ready.length > 1 && (
              <button className={primary} onClick={() => batch(ready, true)}>
                Generate all {ready.length} videos · credits
              </button>
            )}
            {episodes.map((e) => (
              <article key={e.id} className={card}>
                <p className="text-amber-200 text-xs uppercase tracking-wide">
                  {e.network} · {e.wide ? "Long form" : "Short form"} ·{" "}
                  {e.style}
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
                    <button
                      className={primary}
                      onClick={() => batch([e], true)}
                    >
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
                  onClick={() =>
                    setEpisodes((prev) => prev.filter((x) => x !== e))
                  }
                >
                  Remove from list
                </button>
              </article>
            ))}
          </>
        )}
      </fieldset>
      {publishVisited && (
        <div hidden={step !== 3}>
          <p>
            Connect your account or prepare your artwork first. Only videos you
            approve will be scheduled.
          </p>
          <Panel
            key={JSON.stringify([channel, days, platforms, bio])}
            persona={{ name: channel || "My channel" }}
            episodes={episodes}
            defaults={{
              network: platforms[0]?.toLowerCase() || "youtube",
              days: days >= 1 && days <= 365 ? days : 3,
              bio,
            }}
          />
          <button className={button} onClick={() => go(2)}>
            Back to videos
          </button>
        </div>
      )}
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
