import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { dict, LANG_COOKIE, pickLang } from "../lib/i18n";
import { StoreHeader } from "./components/store-header";
import { StoreFooter } from "./components/store-footer";
import { AnimatedLogo } from "./components/animated-logo";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: true },
};

// Also what /admin returns on the storefront hostname, which is the point: a
// dashboard that answers 404 has to look exactly like any other missing page,
// with no hint that something lives here under a different name.
export default async function NotFound() {
  const lang = pickLang((await cookies()).get(LANG_COOKIE)?.value);
  const t = dict[lang];

  return (
    <main className="site-shell aura-site">
      <StoreHeader />
      <section className="status-page">
        <AnimatedLogo />
        <p className="overline">{t.notFoundOver}</p>
        <h1>
          {t.notFoundA}
          <br />
          <em>{t.notFoundEm}</em>
        </h1>
        <p className="status-body">{t.notFoundBody}</p>
        <div className="status-actions">
          <Link className="aura-button dark" href="/shop">
            {t.shopAll} →
          </Link>
          <Link className="status-link" href="/track-order">
            {t.trackOrder}
          </Link>
          <Link className="status-link" href="/style-guide">
            {t.stylingGuide}
          </Link>
          <Link className="status-link" href="/our-story">
            {t.ourStory}
          </Link>
        </div>
      </section>
      <StoreFooter />
    </main>
  );
}
