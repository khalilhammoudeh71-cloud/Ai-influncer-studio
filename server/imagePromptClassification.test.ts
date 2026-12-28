import test from "node:test";
import assert from "node:assert/strict";
import { isNsfwPromptText } from "./imagePromptClassification";

test("camera directions are neutral while independent content flags remain active", () => {
  assert.equal(
    isNsfwPromptText(
      "A vertical lifestyle shot from behind showing a traveler at the airport",
    ),
    false,
  );
  assert.equal(
    isNsfwPromptText("PHOTOGRAPHED FROM BEHIND, a hiker in the forest"),
    false,
  );
  assert.equal(isNsfwPromptText("nude subject photographed from behind"), true);
  assert.equal(isNsfwPromptText("camera angle from behind", true), true);
  assert.equal(isNsfwPromptText("shot from behind, explicit"), true);
});
