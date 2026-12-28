import test from "node:test";
import assert from "node:assert/strict";
import { pendingScenes, produceScenes, type Progress } from "./seriesProgress";

test("retry preserves completed assets across reload, edits and assembly failures", async () => {
  const episode = {
    wide: false,
    style: "Faceless",
    scenes: [1, 2, 3].map((i) => ({
      visual: "shot" + i,
      narration: "line" + i,
    })),
  };
  let progress: Progress = [];
  const save = (p: Progress) => {
    progress = JSON.parse(JSON.stringify(p));
  };
  const calls: string[] = [];
  async function make(i: number, kind: string) {
    calls.push(kind + i);
    if (calls.length === 4) throw Error("offline");
    return "saved-" + kind + i;
  }
  await assert.rejects(produceScenes(episode, make, save), /offline/);
  assert.equal(progress[1].image?.ref, "saved-image1");
  const retry = () => produceScenes({ ...episode, progress }, make, save);
  const frames = await retry();
  assert.deepEqual(calls, [
    "image0",
    "audio0",
    "image1",
    "audio1",
    "audio1",
    "image2",
    "audio2",
  ]);
  calls.length = 0;
  assert.deepEqual(await retry(), frames);
  assert.deepEqual(calls, []);
  episode.scenes[0].narration += " edited";
  episode.scenes[2].visual += " edited";
  await retry();
  assert.deepEqual(calls, ["audio0", "image2"]);
  for (const s of pendingScenes({ ...episode, progress, hostId: "other" })) {
    assert.ok(s.audio);
    assert.equal(s.image, undefined);
  }
});
