import { test } from "node:test";
import assert from "node:assert/strict";
import { assembleStory, checkScript, seriesPrompt } from "./creatorSeries";
test("series validates complete scripts and separates short and long plans", () => {
  const story = {
    title: "The fox",
    caption: "#Story",
    scenes: Array(3).fill({ visual: "A fox", narration: "On a hill" }),
  };
  assert.equal(checkScript(JSON.stringify(story), false).scenes.length, 3);
  assert.throws(() => checkScript(JSON.stringify(story), true));
  assert.match(
    seriesPrompt("fox", true, "children", "YouTube"),
    /eight chapters/,
  );
});
test("series rejects media belonging to a different workspace before downloading", async () => {
  let called = false;
  const storage = {
    download() {
      called = true;
    },
  } as any;
  await assert.rejects(
    assembleStory(
      "qa",
      Array(3).fill({
        image: "supabase-media://other/image/" + "a".repeat(64) + ".jpg",
      }),
      false,
      storage,
    ),
  );
  assert(!called);
});
