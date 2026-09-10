import Link from"next/link";
import { cookies } from "next/headers";
import { dict, LANG_COOKIE, pickLang } from "../../lib/i18n";
import{AnimatedLogo}from"./animated-logo";

export async function StoreFooter(){const lang=pickLang((await cookies()).get(LANG_COOKIE)?.value);const t=dict[lang];return <footer className="store-footer aura-footer"><div><AnimatedLogo/><h3>Aura Nord</h3><p>{t.footerTag}</p></div><div><h4>{t.discover}</h4><Link href="/shop">{t.shopAll}</Link><a href="/our-story">{t.ourStory}</a><Link href="/collections">{t.collections}</Link><a href="/style-guide">{t.stylingGuide}</a><Link href="/blog">{t.blog}</Link><a href="/track-order">{t.trackOrder}</a></div><div><h4>{t.account}</h4><a href="/account">{t.myOrders}</a><a href="/signin">{t.signIn}</a><a href="/signup">{t.createAccount}</a><a href="mailto:hello@auranord.com">{t.contact}</a><a href="/terms">{t.terms}</a></div><div><h4>{t.follow}</h4><a href="#">Instagram</a><a href="#">Pinterest</a></div><small>© 2026 Aura Nord</small></footer>}
