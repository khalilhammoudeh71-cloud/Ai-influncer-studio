import {
  pendingScenes,
  produceScenes,
  type Progress,
} from "../../shared/seriesProgress";
import { channelNarrator } from "../../shared/stockVoices";
import ChannelAgent from "../components/ChannelAgent";
import type { PublisherAgent } from "../components/Publisher";
import {
  publisherActions,
  type ChannelCommand,
} from "../../shared/channelAgent";
import { prepareWorkspaceValueForStorage } from "../services/workspaceMediaService";
import React, { useEffect, useState } from "react";
import "./ChannelWizard.css";
import "../components/AccountSetup.css";
import {
  ArrowRight,
  ArrowLeft,
  TrendingUp,
  Dumbbell,
  Camera,
  House,
  Shirt,
  Laptop,
  BookOpen,
  PawPrint,
  Leaf,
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
  progress?: Progress;
  hostId?: string;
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
    earn: "Trip guides",
    title: "Weekend Atlas",
    icon: Map,
    idea: "A faceless guide to exploring a new city in 48 hours on a small budget",
  },
  {
    label: "Children’s stories",
    earn: "Book licensing",
    title: "Little Lantern Tales",
    icon: Moon,
    idea: "Bedtime stories about a little fox who helps a different forest friend each night",
  },
  {
    label: "Product demos",
    earn: "Paid UGC",
    title: "Everyday Test Lab",
    icon: ShoppingBag,
    idea: "UGC product demos that show how everyday gadgets solve one small problem",
  },
  {
    label: "Quick recipes",
    earn: "Recipe packs",
    title: "Five Ingredient Kitchen",
    icon: Utensils,
    idea: "Quick dinner recipes using just five ingredients and one pan",
  },
  {
    label: "AI tools",
    title: "Shortcut School",
    icon: Laptop,
    earn: "Software affiliates",
    idea: "Compare two AI tools for the same small business task with a real screen recording",
  },
  {
    label: "Fitness",
    title: "Move in Ten",
    icon: Dumbbell,
    earn: "Training plans",
    idea: "A ten-minute home fitness series with simple equipment-free exercises",
  },
  {
    label: "Home makeovers",
    title: "Room Reset",
    icon: House,
    earn: "Decor partnerships",
    idea: "Show a one-room makeover using only thrifted furniture and lighting",
  },
  {
    label: "Capsule fashion",
    title: "Repeat Wear",
    icon: Shirt,
    earn: "Affiliate links",
    idea: "Style one jacket for five occasions in a capsule fashion challenge",
  },
  {
    label: "Phone photography",
    title: "Pocket Studio",
    icon: Camera,
    earn: "Preset packs",
    idea: "Teach one phone photography technique per day with before and after examples",
  },
  {
    label: "Mini documentaries",
    title: "Hidden Histories",
    icon: BookOpen,
    earn: "Sponsorships",
    idea: "A faceless documentary series on the surprising origins of everyday objects",
  },
  {
    label: "Pet care",
    title: "Happy Paws",
    icon: PawPrint,
    earn: "Product reviews",
    idea: "Test simple enrichment toys for indoor pets and compare setup time",
  },
  {
    label: "Small gardens",
    title: "Balcony Harvest",
    icon: Leaf,
    earn: "Seed partnerships",
    idea: "Turn a small balcony into a kitchen herb garden and document weekly progress",
  },
];
const ideas = examples.map((item) => item.idea);
const workspaceKey = "creator_series_workspace_v2";
export default function ChannelsView({
  personas = [],
  agentPrompt,
}: {
  personas?: Persona[];
  agentPrompt?: string;
}) {
  const [draft, selectDraft] = useState(() => {
    const resume = /[?&](youtube|social)=/.test(location.search)
      ? sessionStorage.getItem("studio-account-draft") : null;
    return resume?.startsWith("creator_series_") ? resume : workspaceKey;
  });
  useEffect(() => { sessionStorage.removeItem("studio-account-draft"); }, []);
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
      personas={personas.filter(
        (p) => p.status !== "Deleted" && p.id !== "empty" && p.id !== "none",
      )}
      agentPrompt={agentPrompt}
      key={draft}
      storageKey={draft}
      saved={saved}
      selectDraft={selectDraft}
    />
  );
}
function ChannelWizard({
  personas,
  agentPrompt,
  storageKey: key,
  saved,
  selectDraft,
}: {
  personas: Persona[];
  agentPrompt?: string;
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

  const [hostId, chooseHost] = useState<string>(initial.hostId || "");
  const host = personas.find((p) => p.id === hostId);
  const [trendOffset, moreTrends] = useState(0);
  const [page, changePage] = useState(0);
  const [showTrends, show] = useState(false);
  const ideaBox = React.useRef<HTMLTextAreaElement>(null);

  const [step, setStep] = useState<number>(
    [0, 1, 2, 3, 4].includes(initial.step) ? initial.step : initial.topic || initial.episodes?.length ? 0 : 4,
  );
  const [brief, setBrief] = useState<string>(initial.brief || "");
  const [days, setDays] = useState<number>(initial.days || 3);
  const [reason, explain] = useState(initial.reason || "");
  const [channel, setChannel] = useState(initial.channel || examples[0].title);
  const [bio, setBio] = useState(initial.bio || "");
  const [editing, edit] = useState(false);
  const [publishVisited, visit] = useState(step >= 3);
  const heading = React.useRef<HTMLHeadingElement>(null);
  const stages = ["Idea", "Plan", "Videos", "Publish", "Accounts"];
  const titles = [
    "What’s your channel about?",
    "Your channel plan",
    "Bring your scripts to life",
    "Set up automatic publishing",
    "Where will you publish?",
  ];
  function go(i: number) {
    setError("");
    if (i >= 3) visit(true);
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
        hostId,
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
    hostId,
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
      const presenter = personas.find((p) => p.id === e.hostId);
      if (e.hostId && !presenter)
        throw Error(
          "This persona is unavailable. Choose another and draft a new script.",
        );
      const onCamera =
        presenter && e.style !== "Faceless" && e.style !== "Children’s story"
          ? presenter
          : null;
      if (!render) {
        patch(e.id, { status: "Writing script" });
        const s = await api("series/script", {
          wide: e.wide,
          topic: presenter
            ? e.topic +
              "\nChannel host: " +
              presenter.name +
              ". Tone: " +
              String(presenter.tone || "").slice(0, 140) +
              (onCamera
                ? ". Include the same presenter in each scene."
                : ". Keep the host off screen.")
            : e.topic,
          network: e.network,
          style: e.style,
        });
        patch(e.id, { ...s, status: "Ready to review" });
        return;
      }
      if (!e.scenes?.length) throw Error("No scenes to render.");
      const scenes = e.scenes;
      const model = pendingScenes(e).some((s) => !s.image)
        ? pickDefaultImageModel(await fetchAvailableModels())
        : null;
      const frames = await produceScenes(
        e,
        async (index, kind) => {
          const scene = scenes[index];
          if (kind === "audio") {
            patch(e.id, { status: "Narrating scene " + (index + 1) });
            const { audioUrl } = await textToSpeech({
              text: scene.narration,
              ...channelNarrator,
            });
            return prepareWorkspaceValueForStorage(audioUrl);
          }
          if (!model) throw Error("No image model available.");
          patch(e.id, {
            status:
              "Illustrating scene " + (index + 1) + " of " + scenes.length,
          });
          const result = await generateImage({
            persona:
              onCamera ||
              ({
                id: "none",
                name: "",
                niche: "",
                tone: "",
                visualStyle: "Editorial illustration",
              } as Persona),
            modelId: model.id,
            prompt: scene.visual,
            preservePromptVerbatim: !onCamera,
            identityLock: !!onCamera,
            aspectRatio: e.wide ? "16:9" : "9:16",
            allowNsfw: false,
          });
          const image = await jpeg(
            (Array.isArray(result) ? result[0] : result).imageUrl,
            e.wide,
          );
          return prepareWorkspaceValueForStorage(image);
        },
        (progress) => patch(e.id, { progress }),
      );
      patch(e.id, { status: "Assembling MP4" });
      const { url } = await api("series/render", { frames, wide: e.wide });
      patch(e.id, {
        url,
        progress: undefined,
        status: "Ready · download within 7 days",
      });
    } catch (error) {
      patch(e.id, {
        status:
          "Stopped · " + (error instanceof Error ? error.message : "Try again"),
      });
    }
  }
  function batch(list: Episode[], render: boolean) {
    if (render) {
      const scenes = list.flatMap(pendingScenes);
      const images = scenes.filter((s) => !s.image).length;
      const voices = scenes.filter((s) => !s.audio).length;
      const reused = scenes.length * 2 - images - voices;
      if (
        !confirm(
          `Produce ${list.length} video(s)? ${reused} saved assets will be reused. ` +
            `Up to ${images} new images and ${voices} voice clips will use Studio credits.`,
        )
      )
        return;
    }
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
        hostId: host?.id,
        topic,
        network,
        wide: format === formats[1],
        style,
        status: "Waiting",
      })),
    );
    startScripts(list);
  }
  function startScripts(list: Episode[]) {
    setEpisodes((prev) => [...list, ...prev]);
    go(2);
    batch(list, false);
  }
  async function loadTrends() {
    const t = await api("social/trends?platform=all");
    const posts: SocialTrend[] = t.trends.filter((x: SocialTrend) =>
      x.title?.trim(),
    );
    setTrends(posts.slice(0, 15));
    moreTrends(0);
    changePage(0);
    if (!posts.length)
      throw Error(
        "No recent trends found. Try again later or choose an example.",
      );
  }
  const ready = episodes.filter((e) => e.scenes && !e.url);

  const signals = [
    /travel|trip|luggage|flight|destination/i,
    /kids|bedtime|children/i,
    /gadget|unboxing|product review/i,
    /recipe|dinner|meal prep/i,
    /ai tools|chatgpt|automation/i,
    /fitness|workout|gym/i,
    /makeover|interior|decor/i,
    /outfit|fashion|wardrobe/i,
    /photography|camera|photo tips/i,
    /history|documentary/i,
    /puppy|dog|kitten|pets/i,
    /garden|planting|balcony/i,
  ];
  const ranked = examples
    .map((item, index) => ({
      ...item,
      hits: trends.filter((post) => signals[index].test(post.title)).length,
    }))
    .sort((a, b) => b.hits - a.hits);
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
  const publisher = React.useRef<PublisherAgent>(null);
  const agentContext = () => ({
    localTime: new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16),
    step: stages[step],
    topic,
    platforms,
    formats: forms,
    style,
    days,
    name: channel,
    bio,
    persona: host?.name || "none",
    personas: personas.slice(0, 40).map((p) => p.name),
    drafts: [
      workspaceKey,
      ...saved.map((d) => String(d.label).slice(0, 55)),
    ].slice(0, 20),
    examples: examples.map((e) => [e.label, e.earn]),
    trends: trends.slice(0, 8).map((t) => [t.platform, t.title.slice(0, 130)]),
    products: research?.ideas?.slice(0, 5).map((x: string) => x.slice(0, 240)),
    videos: episodes.slice(0, 20).map((e, i) => ({
      episode: i + 1,
      title: e.title || e.topic.slice(0, 80),
      network: e.network,
      finished: !!e.url,
      scenes: e.scenes?.length,
    })),
    firstScript: episodes[0]?.scenes?.map((s) => ({
      narration: s.narration.slice(0, 450),
      visual: s.visual.slice(0, 280),
    })),
    publishing: publisher.current?.snapshot(),
  });
  async function applyCommand(c: ChannelCommand): Promise<string> {
    const a = c.action;
    if (a === "switch") {
      const id = [workspaceKey, ...saved.map((d) => d.id)][(c.draft || 0) - 1];
      if (!id) throw Error("Specify a saved draft number.");
      selectDraft(id);
      return "Draft opened.";
    }
    if (publisherActions.has(a)) {
      go(a === "connect" || a === "create" ? 4 : 3);
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      for (let i = 0; i < 400 && !publisher.current?.ready; i++)
        await new Promise((r) => setTimeout(r, 25));
      if (!publisher.current?.ready) throw Error("Open Publish and try again.");
      const episode = c.episode
        ? episodes[c.episode - 1]
        : episodes.length === 1
          ? episodes[0]
          : undefined;
      return publisher.current.apply({
        ...c,
        network:
          c.network ||
          (a === "add"
            ? (episode?.network.toLowerCase() as ChannelCommand["network"])
            : undefined),
      });
    }
    if (a === "trends") {
      go(0);
      show(true);
      await loadTrends();
      requestAnimationFrame(() => reveal("cw-trends"));
      return "Review the sourced ideas below. Select one or ask me to build a plan around it.";
    }
    if (a === "research") {
      const subject = c.topic || topic;
      if (!subject) throw Error("Give me a topic to research.");
      go(0);
      setTopic(subject);
      setResearch(null);
      const data = await api("series/research", { topic: subject });
      setResearch(data);
      requestAnimationFrame(() => reveal("product-ideas"));
      return (
        "I found " +
        data.ideas.length +
        " sourced ideas. Review the suggestions and links below."
      );
    }
    if (a === "earn") {
      go(1);
      requestAnimationFrame(() => reveal("earn-options"));
      return "Opened earning options for your selected platforms.";
    }
    if (a === "videos") {
      go(2);
      return "Your videos are below.";
    }
    if (["edit", "remove", "render", "retry", "open"].includes(a)) {
      const e = episodes[(c.episode || (episodes.length === 1 ? 1 : 0)) - 1];
      if (a === "render" && c.all) {
        if (!ready.length) throw Error("No scripts are ready to render.");
        go(2);
        batch(ready, true);
        return "Check the video list for rendering progress.";
      }
      if (!e) throw Error("Choose an episode by its number.");
      go(2);
      if (a === "render") {
        if (!e.scenes || e.url)
          throw Error("Choose a script that is ready to render.");
        batch([e], true);
        return "Check the episode for rendering progress.";
      }
      if (a === "retry") {
        if (e.scenes || e.url)
          throw Error("This episode already has a script.");
        batch([e], false);
        return "Retrying the script.";
      }
      if (a === "remove") {
        setEpisodes((prev) => prev.filter((x) => x !== e));
        return "Episode removed from this draft.";
      }
      if (a === "open" && !e.url) throw Error("That episode has no MP4 yet.");
      if (a === "edit") {
        const changes: Partial<Episode> = {};
        if (c.title) changes.title = c.title;
        if (c.caption) changes.caption = c.caption;
        if (c.visual || c.narration) {
          if (e.url || !c.scene || !e.scenes?.[c.scene - 1])
            throw Error("Choose a scene number in an unrendered script.");
          changes.scenes = e.scenes.map((s, i) =>
            i === c.scene! - 1
              ? {
                  visual: c.visual || s.visual,
                  narration: c.narration || s.narration,
                }
              : s,
          );
        }
        if (!Object.keys(changes).length)
          throw Error("Specify the title, caption or scene text to change.");
        patch(e.id, changes);
      }
      requestAnimationFrame(() => reveal("episode-" + e.id));
      return a === "edit" ? "Updated the episode." : "Video ready to play.";
    }
    const names =
      c.persona && c.persona !== "none"
        ? personas.filter(
            (p) => p.name.toLowerCase() === c.persona!.toLowerCase(),
          )
        : [];
    if (c.persona && c.persona !== "none" && names.length !== 1)
      throw Error("Choose an available persona in the Idea step.");
    const nextHost = c.persona ? names[0] : host;
    const nextTopic = c.topic || topic || c.topics?.[0] || "";
    const nextNetworks = c.platforms || platforms,
      nextForms = c.formats || forms;
    if (
      a === "draft" &&
      (!nextTopic.trim() || !nextNetworks.length || !nextForms.length)
    )
      throw Error("Choose a topic, network and format before drafting.");
    if (c.topic && c.topic !== topic && a === "plan") suggest(c.topic);
    if (c.persona) chooseHost(nextHost?.id || "");
    if (c.topic && c.topic !== topic && a === "draft" && !c.name)
      setChannel(c.topic.split(/\s+/).slice(0, 4).join(" ").slice(0, 55));
    if (c.topic) setTopic(c.topic);
    if (c.name) setChannel(c.name);
    if (c.bio) setBio(c.bio);
    if (c.days) setDays(c.days);
    if (c.style) setStyle(c.style);
    if (c.platforms) setPlatforms(c.platforms);
    if (c.formats) setForms(c.formats);
    if (a === "idea") {
      go(0);
      return "Updated the channel idea.";
    }
    setBrief(nextTopic);
    explain(c.reply);
    edit(false);
    if (a === "draft") {
      const list = (c.topics || [nextTopic]).flatMap((episodeTopic) =>
        nextNetworks.flatMap((network) =>
          nextForms.map((format) => ({
            id: crypto.randomUUID(),
            hostId: nextHost?.id,
            topic: episodeTopic,
            network,
            wide: format === formats[1],
            style: c.style || style,
            status: "Waiting",
          })),
        ),
      );
      if (list.length > 20)
        throw Error("Please split this into batches of 20 or fewer scripts.");
      if (
        !confirm(
          "Draft " +
            list.length +
            " scripts for " +
            nextNetworks.join(", ") +
            " using Studio credits?",
        )
      )
        return "Script generation canceled. Your plan is saved.";
      startScripts(list);
      return "Drafting " + list.length + " scripts. Progress is shown below.";
    }
    go(1);
    return "Your channel plan is updated.";
  }
  function reveal(id: string) {
    const node = document.getElementById(id);
    if (!node) return;
    const details =
      node instanceof HTMLDetailsElement ? node : node.querySelector("details");
    if (details) details.open = true;
    node.scrollIntoView({ block: "center" });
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
      <ChannelAgent
        initial={agentPrompt}
        context={agentContext}
        onApply={applyCommand}
        disabled={!!busy}
      />
      <nav aria-label="Channel setup">
        {[4, 0, 1, 2, 3].map((i, position) => (
          <button
            key={stages[i]}
            disabled={!!busy}
            aria-current={step === i ? "step" : undefined}
            onClick={() =>
              i === 1 && brief !== topic.trim()
                ? suggest(topic.trim() || ideas[0])
                : go(i)
            }
          >
            <span>{position + 1}</span>
            {stages[i]}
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
                  Start with your own idea or explore what’s trending on
                  Instagram and TikTok.
                </p>
                <label>
                  Channel persona · optional
                  <select
                    className={field + " mt-2"}
                    value={host?.id || ""}
                    onChange={(event) => chooseHost(event.target.value)}
                  >
                    <option value="">No persona</option>
                    {personas.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                {host && (
                  <small className="block mt-2 text-zinc-300">
                    Use {host.name} for branding, script tone and presenter
                    scenes. Faceless videos and children’s stories keep the host
                    off screen.
                  </small>
                )}
                <label>
                  Channel idea
                  <textarea
                    rows={5}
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
                    void run("Checking social trends", loadTrends);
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
                    trends
                      .slice(trendOffset, trendOffset + 3)
                      .map((post, index) => {
                        const i = (index + trendOffset) % 5;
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
                            <small>
                              {
                                [
                                  "Sponsor a themed explainer",
                                  "Sell a step-by-step guide",
                                  "Use disclosed affiliate links for relevant products",
                                  "Offer a paid extended episode",
                                  "Create a downloadable FAQ",
                                ][i]
                              }
                            </small>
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
                  {trends.length > 3 && (
                    <button
                      className="cw-next"
                      type="button"
                      onClick={() =>
                        moreTrends(
                          trendOffset + 3 >= trends.length
                            ? 0
                            : trendOffset + 3,
                        )
                      }
                    >
                      More trending ideas · {Math.floor(trendOffset / 3) + 1} of{" "}
                      {Math.ceil(trends.length / 3)}
                    </button>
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
                <h2>
                  Channel ideas <small>· Ways to earn</small>
                </h2>
                {ranked
                  .slice(page * 6, page * 6 + 6)
                  .map(({ label, icon: Icon, idea, earn, hits }) => (
                    <button
                      type="button"
                      key={label}
                      aria-pressed={topic === idea}
                      onClick={() => {
                        setTopic(idea);
                      }}
                    >
                      <Icon size={17} aria-hidden="true" />
                      <span>
                        {label}
                        <small>
                          {hits > 0 ? "Trend match · " : ""}
                          {earn}
                        </small>
                      </span>
                      {topic === idea ? (
                        <Check size={18} />
                      ) : (
                        <ArrowRight size={16} />
                      )}
                    </button>
                  ))}
                <button
                  type="button"
                  className="cw-next"
                  onClick={() => changePage(page === 0 ? 1 : 0)}
                >
                  {page === 0 ? "More ideas" : "Previous ideas"} · {page + 1} of
                  2 <ArrowRight size={16} />
                </button>
              </aside>
            </div>
            <details id="product-ideas" className="cw-fold">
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
              {host && <p>Channel persona · {host.name}</p>}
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
            <details id="earn-options" className="cw-fold">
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
            {episodes.map((e, index) => (
              <article id={"episode-" + e.id} key={e.id} className={card}>
                <p className="text-amber-200 text-xs uppercase tracking-wide">
                  {e.hostId &&
                    (personas.find((p) => p.id === e.hostId)?.name ||
                      "Unavailable persona") + " · "}
                  {e.network} · {e.wide ? "Long form" : "Short form"} ·{" "}
                  {e.style}
                </p>
                <h3 className="text-xl font-semibold">
                  #{index + 1} {e.title || e.topic}
                </h3>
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
                      {e.progress?.length
                        ? "Resume video"
                        : "Generate illustrated video · credits"}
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
        <div hidden={step < 3}>
          <p hidden={step !== 3}>
            Connect your account or prepare your artwork first. Only videos you
            approve will be scheduled.
          </p>
          <Panel
            accountSetup={step === 4}
            onNext={() => go(0)}
            onManage={() => go(3)}
            draftKey={key}
            agentRef={publisher}
            persona={{
              name: channel || "My channel",
              avatar: host?.avatar || host?.referenceImage,
            }}
            episodes={episodes}
            defaults={{
              network: platforms[0]?.toLowerCase() || "youtube",
              days: days >= 1 && days <= 365 ? days : 3,
              bio,
            }}
          />
          <button hidden={step !== 3} className={button} onClick={() => go(2)}>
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
