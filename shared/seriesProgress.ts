import { channelNarrator } from "./stockVoices";

type Asset = { key: string; ref: string };
export type Progress = { image?: Asset; audio?: Asset }[];
type Script = {
  scenes?: { visual: string; narration: string }[];
  wide: boolean;
  hostId?: string;
  style: string;
  progress?: Progress;
};

// Episode-local checkpoints hold private workspace references, never media bytes.
export function pendingScenes(e: Script) {
  return (e.scenes || []).map((scene, i) => {
    const imageKey = JSON.stringify([scene.visual, e.wide, e.hostId, e.style]);
    const audioKey = JSON.stringify([scene.narration, channelNarrator]);
    const saved = e.progress?.[i];
    return {
      imageKey,
      audioKey,
      image: saved?.image?.key === imageKey ? saved.image.ref : undefined,
      audio: saved?.audio?.key === audioKey ? saved.audio.ref : undefined,
    };
  });
}

export async function produceScenes(
  e: Script,
  generate: (i: number, kind: "image" | "audio") => Promise<string>,
  save: (progress: Progress) => void,
) {
  const progress = [...(e.progress || [])];
  const frames = [];
  for (const [i, pending] of pendingScenes(e).entries()) {
    for (const kind of ["image", "audio"] as const) {
      if (pending[kind]) continue;
      const ref = await generate(i, kind);
      if (!ref) throw Error("Could not save scene " + (i + 1));
      progress[i] = {
        ...progress[i],
        [kind]: {
          key: kind === "image" ? pending.imageKey : pending.audioKey,
          ref,
        },
      };
      save([...progress]);
    }
    frames.push({
      image: progress[i].image!.ref,
      audio: progress[i].audio!.ref,
    });
  }
  return frames;
}
