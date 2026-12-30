export const editingTools = {
  image: { label: 'Image tools and apps', description: 'Retouch, resize and edit photos' },
  video: { label: 'Video tools and Apps', description: 'Edit, repair and join clips' },
  audio: { label: 'Sound and Voice tools', description: 'Clone voices, make voiceovers and clean audio' },
} as const;

export type ToolMedia = keyof typeof editingTools;

const videoOnly = new Set(['video-edit', 'video-portraits', 'video-repair', 'video-retake', 'video-skin', 'extend-video', 'join', 'lip-sync', 'voice', 'viral-hooks']);

export function editorMedia(params?: { toolMedia?: ToolMedia; initialTool?: string }): ToolMedia {
  if (params?.toolMedia === 'audio') return 'audio';
  return params?.toolMedia === 'video' || videoOnly.has(params?.initialTool ?? '') ? 'video' : 'image';
}

// These tools work with both media types or support the whole campaign.
const shared = new Set([
  'talk', 'motion', 'frame', 'continuity', 'notes', 'places', 'product-studio',
  'ab-tester', 'platform-adapter', 'repurpose-studio', 'comment-intelligence', 'collab-engine',
  'quote', 'brand-deal', 'media-kit', 'avatar-profiler', 'dream-collab',
]);

export function supportsMedia(id: string, media: 'image' | 'video') {
  if (shared.has(id)) return true;
  return media === 'video' ? videoOnly.has(id) : !videoOnly.has(id);
}
