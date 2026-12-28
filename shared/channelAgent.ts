import { z } from "zod";

export const channelActions = {
  answer: "Answer",
  idea: "Update idea",
  plan: "Apply plan",
  trends: "Find trends",
  research: "Research products",
  earn: "Show earning options",
  draft: "Prepare scripts",
  videos: "Show videos",
  edit: "Edit episode",
  render: "Generate video",
  retry: "Retry script",
  remove: "Remove episode",
  open: "Open video",
  publish: "Set up publishing",
  connect: "Connect account",
  create: "Create YouTube channel",
  disconnect: "Disconnect account",
  brand: "Prepare channel profile",
  applyBrand: "Apply channel artwork",
  avatar: "Download avatar",
  banner: "Download banner",
  portrait: "Choose portrait",
  upload: "Choose MP4 files",
  add: "Add finished episode",
  clip: "Edit post",
  drop: "Remove clip",
  thumbnail: "Download thumbnail",
  schedule: "Review schedule",
  queue: "Check scheduled posts",
  cancel: "Review cancellation",
  switch: "Open saved draft",
} as const;
const number = z.number().int().positive();
const text = (n: number) => z.string().trim().min(1).max(n);
const unique = <T extends z.ZodTypeAny>(value: T) =>
  z
    .array(value)
    .min(1)
    .refine((x) => new Set(x).size === x.length);
export const channelCommand = z
  .object({
    reply: text(1800),
    action: z.enum(
      Object.keys(channelActions) as [
        keyof typeof channelActions,
        ...(keyof typeof channelActions)[],
      ],
    ),
    topic: text(500),
    topics: z.array(text(500)).min(1).max(8),
    name: text(55),
    bio: text(1000),
    persona: text(120),
    platforms: unique(z.enum(["YouTube", "Instagram", "TikTok"])),
    formats: unique(z.enum(["Short form", "Long form"])),
    style: z.enum(["Faceless", "Children’s story", "UGC ad", "Explainer"]),
    days: number.max(365),
    episode: number,
    all: z.boolean(),
    scene: number,
    visual: text(1100),
    narration: text(1100),
    title: text(100),
    caption: text(2000),
    network: z.enum(["youtube", "instagram", "tiktok"]),
    account: text(180),
    visibility: z.enum([
      "private",
      "public",
      "unlisted",
      "followers",
      "friends",
    ]),
    audience: z.enum(["kids", "general"]),
    start: text(16).regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/),
    clip: number,
    post: number,
    draft: number,
  })
  .partial()
  .required({ reply: true, action: true })
  .strict();
export type ChannelCommand = z.infer<typeof channelCommand>;
export const publisherActions = new Set([
  "publish",
  "connect",
  "create",
  "disconnect",
  "brand",
  "applyBrand",
  "avatar",
  "banner",
  "portrait",
  "upload",
  "add",
  "clip",
  "drop",
  "thumbnail",
  "schedule",
  "queue",
  "cancel",
]);
export function channelIntent(message: string) {
  return /\b(?:connect|reconnect|link|disconnect)\b.{0,35}\b(?:youtube|instagram|tiktok|social accounts?)\b|\b(?:channel automation|channel wizard|channel kit|channel branding|channel plan|youtube channel|instagram channel|tiktok channel|channel setup|channel ideas?)\b|\b(?:create|start|set up|automate|manage|build|launch|plan)\b.{0,42}\bchannel\b|\b(?:schedule|auto.?post|auto.?publish)\b.{0,70}\b(?:videos?|reels?|shorts?|posts?|youtube|tiktok|instagram)\b|(?:أنشئ|انشئ|اعمل|سوي|أتمتة|ادارة|إدارة).{0,20}قناة/i.test(
    message,
  );
}
