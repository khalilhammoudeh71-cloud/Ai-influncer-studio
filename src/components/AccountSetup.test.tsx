import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AccountSetup } from "./AccountSetup";

const noop = () => {};
const props = { connect: noop, next: noop, manage: noop, refresh: noop, busy: false, error: "", message: "" };
const data = { google: true, direct: { tiktok: true }, tiktokPrivateOnly: true, ayrshare: false, accounts: [] };

test("new accounts can skip, see private testing limits and only connect supported networks", () => {
  const html = renderToStaticMarkup(<AccountSetup {...props} data={data} />);
  assert.match(html, /Skip for now/);
  assert.match(html, /Test accounts only/);
  assert.match(html, /Connect YouTube/);
  assert.match(html, /Connect TikTok/);
  assert.doesNotMatch(html, /Connect Instagram/);
  assert.match(html, /Create one on YouTube/);
});

test("accounts display names and reconnect prompts without exposing provider IDs", () => {
  const accounts = [
    { id: "internal-one", platform: "youtube", name: "My travel series" },
    { id: "internal-two", platform: "youtube", name: "My recipes", reconnect: true },
  ];
  const html = renderToStaticMarkup(<AccountSetup {...props} data={{ ...data, accounts }} />);
  assert.match(html, /My travel series/);
  assert.match(html, /My recipes/);
  assert.match(html, /Reconnect YouTube/);
  assert.match(html, /Connected/);
  assert.doesNotMatch(html, /internal-|Skip for now/);
});
