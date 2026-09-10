import assert from "node:assert/strict";
import test from "node:test";

const { isStaleBuildError, shouldReloadForStaleBuild, RELOAD_COOLDOWN_MS } = await import(
  new URL("../dist/testlib/stale-build.js", import.meta.url).href
);

test("the exact failure a tab shows after a deploy is recognised", () => {
  assert.ok(isStaleBuildError(new Error(
    "Failed to fetch dynamically imported module: https://dash.auranord.se/assets/admin-order-tracker-Bbnw2Pxt.js",
  )));
  assert.ok(isStaleBuildError(new Error("error loading dynamically imported module")));
  assert.ok(isStaleBuildError(new Error("Importing a module script failed.")));
  assert.ok(isStaleBuildError(Object.assign(new Error("Loading chunk 42 failed"), { name: "ChunkLoadError" })));
  assert.ok(isStaleBuildError("Unable to preload CSS for /assets/x.css"));
});

test("ordinary application errors never trigger a reload", () => {
  for (const message of [
    "Cannot read properties of undefined (reading 'slug')",
    "NetworkError when attempting to fetch resource",
    "Invalid post details",
    "D1_ERROR: no such table: blog_posts",
  ]) {
    assert.equal(isStaleBuildError(new Error(message)), false, message);
  }
  assert.equal(isStaleBuildError(null), false);
  assert.equal(isStaleBuildError(undefined), false);
});

test("the first failure reloads, a repeat within the cooldown does not", () => {
  const now = 1_800_000_000_000;
  assert.equal(shouldReloadForStaleBuild(0, now), true, "never reloaded before");
  assert.equal(shouldReloadForStaleBuild(Number.NaN, now), true, "unreadable storage");
  assert.equal(shouldReloadForStaleBuild(now - 1_000, now), false, "just reloaded — would loop");
  assert.equal(shouldReloadForStaleBuild(now - RELOAD_COOLDOWN_MS, now), true, "cooldown elapsed");
});
