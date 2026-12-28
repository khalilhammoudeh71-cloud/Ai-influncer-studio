import { test } from "node:test";
import assert from "node:assert/strict";
import { channelIntent } from "../shared/channelAgent";
import { readCommand } from "./channelAgent";
const parse = (cmd: object) =>
  readCommand(JSON.stringify({ reply: "Review the proposal", ...cmd }));
test("channel intent recognizes management and schedules without claiming unrelated tools", () => {
  for (const text of [
    "Start a YouTube channel",
    "Connect my TikTok account",
    "Reconnect Instagram",
    "Link my social accounts",
    "schedule three reels",
    "Create a channel for travel",
    "انشئ قناة يوتيوب",
  ])
    assert(channelIntent(text));
  for (const text of [
    "Draw a landscape",
    "Write a poem about the English Channel",
    "make a portrait for my profile",
  ])
    assert(!channelIntent(text));
});
test("channel assistant never processes consent or arbitrary external actions", () => {
  for (const cmd of [
    { action: "schedule", approved: true },
    { action: "post" },
    { action: "fetch", url: "https://example.org" },
    { action: "plan", days: 0 },
    { action: "plan", platforms: ["YouTube", "YouTube"] },
    { action: "draft", topics: Array(9).fill("example") },
    { action: "render", episode: -1 },
  ])
    assert.throws(() => parse(cmd));
  assert.deepEqual(parse({ action: "answer", name: "ignored" }), {
    action: "answer",
    reply: "Review the proposal",
  });
});
test("channel proposals support multiple episodes and scheduling with explicit fields", () => {
  assert.equal(
    parse({
      action: "draft",
      topics: ["Morning", "Evening"],
      platforms: ["TikTok", "Instagram"],
      persona: "none",
    }).action,
    "draft",
  );
  assert.equal(
    parse({
      action: "schedule",
      start: "2027-01-01T18:00",
      visibility: "private",
      audience: "general",
      days: 7,
    }).action,
    "schedule",
  );
});
