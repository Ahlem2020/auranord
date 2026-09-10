"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { dict, LANG_COOKIE, pickLang, type Lang } from "../lib/i18n";
import { isStaleBuildError, shouldReloadForStaleBuild, STALE_BUILD_KEY } from "../lib/stale-build";
import { AnimatedLogo } from "./components/animated-logo";

// The language cookie is only readable in the browser, and reading it during
// render would disagree with the server pass. Same shape the track-order page
// uses: the server snapshot is the default, the browser snapshot is the truth.
const subscribe = () => () => {};
const serverLang = (): Lang => "en";
const browserLang = (): Lang =>
  pickLang(
    document.cookie
      .split("; ")
      .find((entry) => entry.startsWith(`${LANG_COOKIE}=`))
      ?.split("=")[1],
  );

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const lang = useSyncExternalStore(subscribe, browserLang, serverLang);
  const t = dict[lang];

  useEffect(() => {
    // A chunk that 404s is almost always this tab predating a deploy, not a
    // fault in the page. Reload into the current build instead of showing an
    // error the reader can do nothing about.
    if (isStaleBuildError(error)) {
      let lastReloadAt = 0;
      try {
        lastReloadAt = Number(sessionStorage.getItem(STALE_BUILD_KEY) ?? 0);
      } catch {
        // private mode or blocked storage: treat it as a first attempt
      }
      if (shouldReloadForStaleBuild(lastReloadAt, Date.now())) {
        try {
          sessionStorage.setItem(STALE_BUILD_KEY, String(Date.now()));
        } catch {
          // nothing to remember it with; the cooldown is best-effort
        }
        window.location.reload();
        return;
      }
    }

    // The digest is what ties this screen to a line in the server logs. The
    // message itself stays out of the DOM: it can carry internals, and a
    // stranger reading a stack trace is how a small failure becomes a map.
    console.error("Page failed to render", error.digest ?? "no digest");
  }, [error]);

  return (
    <main className="site-shell aura-site">
      <section className="status-page">
        <AnimatedLogo />
        <p className="overline">{t.errorOver}</p>
        <h1>
          {t.errorA}
          <br />
          <em>{t.errorEm}</em>
        </h1>
        <p className="status-body">{t.errorBody}</p>
        <div className="status-actions">
          <button type="button" className="aura-button dark" onClick={reset}>
            {t.errorRetry}
          </button>
          <Link className="status-link" href="/shop">
            {t.shopAll}
          </Link>
          <Link className="status-link" href="/track-order">
            {t.trackOrder}
          </Link>
        </div>
        {error.digest && (
          <p className="status-ref">
            {t.errorRef} <code>{error.digest}</code>
          </p>
        )}
      </section>
    </main>
  );
}
