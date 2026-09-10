// A deploy replaces every hashed asset, so a tab that was open across one asks
// the server for chunks that no longer exist: the import 404s and the render
// fails. The page is not broken, the tab is simply out of date — one reload
// picks up the new build.

// Each engine phrases the failed import differently, hence the list.
const STALE_BUILD_MESSAGES = [
  "failed to fetch dynamically imported module",
  "error loading dynamically imported module",
  "importing a module script failed",
  "chunkloaderror",
  "loading chunk",
  "unable to preload css",
];

export function isStaleBuildError(error: unknown): boolean {
  const source =
    error instanceof Error ? `${error.name} ${error.message}` : String(error ?? "");
  const message = source.toLowerCase();
  return STALE_BUILD_MESSAGES.some((phrase) => message.includes(phrase));
}

export const STALE_BUILD_KEY = "aura-stale-build-reload";
export const RELOAD_COOLDOWN_MS = 60_000;

// One reload per minute at most. If the chunk is genuinely gone rather than
// merely renamed, a second reload will not bring it back, and a page that
// reloads forever is worse than the error screen.
export function shouldReloadForStaleBuild(lastReloadAt: number, now: number): boolean {
  if (!Number.isFinite(lastReloadAt) || lastReloadAt <= 0) return true;
  return now - lastReloadAt >= RELOAD_COOLDOWN_MS;
}
