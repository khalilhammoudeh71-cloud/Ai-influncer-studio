import { test } from "node:test";
import assert from "node:assert/strict";
import { payload, validatePost } from "./publisher";
const ref = "supabase-media://owner/";
const post = {
  platform: "youtube",
  title: "Trip",
  caption: "#Travel",
  due: Date.now() + 600000,
  video: ref + "video/" + "a".repeat(64) + ".mp4",
  thumbnail: ref + "image/" + "b".repeat(64) + ".jpg",
  account: "channel",
  visibility: "private",
  kids: false,
};
test("publishing restricts files to the owner and requires explicit audience, visibility and future dates", () => {
  for (const patch of [
    { video: "https://example.com" },
    { thumbnail: post.thumbnail.replace("owner", "another") },
    { kids: null },
    { visibility: "" },
    { due: 1 },
    { platform: "other" },
    { title: "" },
  ]) {
    assert.throws(() => validatePost({ ...post, ...patch }, "owner"));
  }
  assert.throws(() => validatePost(post, "another"));
});
test("publishing sends one destination, AI disclosures, thumbnail and stable delivery key", () => {
  for (const platform of ["youtube", "instagram", "tiktok"]) {
    const result: any = payload(
      validatePost({ ...post, platform, visibility: "public" }, "owner"),
      "once",
      "movie",
      "art",
      "account",
    );
    assert.deepEqual(result.platforms, [platform]);
    assert.equal(result.idempotencyKey, "once");
    assert.equal(result.linkedAccountIds[platform], "account");
    if (platform === "youtube") {
      assert.equal(result.youTubeOptions.containsSyntheticMedia, true);
      assert.equal(result.youTubeOptions.thumbNail, "art");
    } else if (platform === "tiktok")
      assert.equal(result.tikTokOptions.isAIGenerated, true);
    else assert.equal(result.instagramOptions.isAIGenerated, true);
  }
});
