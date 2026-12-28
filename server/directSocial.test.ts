import assert from "node:assert/strict";
import test from "node:test";
import {
  creatorOptions,
  tikSettings,
  uploadPlan,
  directStart,
  directCallback,
} from "./directSocial";
test("TikTok only offers allowed options and requires explicit approval", () => {
  const before = process.env.TIKTOK_AUDITED;
  try {
    delete process.env.TIKTOK_AUDITED;
    const raw = {
      privacy_level_options: ["SELF_ONLY", "PUBLIC_TO_EVERYONE"],
      comment_disabled: true,
      max_video_post_duration_sec: 60,
    };
    const info = creatorOptions(raw);
    assert.deepEqual(info.choices, ["private"]);
    const opts = {
      duration: 20,
      comment: false,
      duet: false,
      stitch: false,
      own: false,
      partner: false,
      consent: true,
    };
    assert.deepEqual(tikSettings(opts, info, "private"), opts);
    for (const invalid of [
      { comment: true },
      { consent: false },
      { partner: true },
      { duration: 61 },
    ])
      assert.throws(() =>
        tikSettings({ ...opts, ...invalid }, info, "private"),
      );
    assert.throws(() => tikSettings(opts, info, "public"));
    process.env.TIKTOK_AUDITED = "true";
    assert.deepEqual(creatorOptions(raw).choices, ["public", "private"]);
  } finally {
    if (before === undefined) delete process.env.TIKTOK_AUDITED;
    else process.env.TIKTOK_AUDITED = before;
  }
});
test("TikTok sends tiny clips whole and appends trailing bytes to final chunk", () => {
  assert.equal(uploadPlan(4096).chunk_size, 4096);
  assert.equal(uploadPlan(50_000_123).total_chunk_count, 5);
  for (const size of [0, -1, Number.NaN, 160_000_000])
    assert.throws(() => uploadPlan(size));
});
test("unauthorized return paths never exchange an OAuth code", async () => {
  for (const platform of ["instagram", "tiktok"] as const) {
    let redirect = "";
    await directCallback(platform)(
      { headers: {}, query: { code: "test" } },
      {
        set() {},
        redirect(url: string) {
          redirect = url;
        },
      },
    );
    assert.equal(redirect, "/?social=retry");
  }
  assert.throws(() => directStart("other" as any, "publish:test", {}));
});
