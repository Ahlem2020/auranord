import Link from "next/link";
import { cookies } from "next/headers";
import { adminUrl, getAuthenticatedUser } from "../../lib/auth";
import { dict, LANG_COOKIE, pickLang } from "../../lib/i18n";
import { AnimatedLogo } from "./animated-logo";
import { LanguageSwitcher } from "./language-switcher";

export async function StoreHeader(){const[user,cookieStore]=await Promise.all([getAuthenticatedUser(),cookies()]);const lang=pickLang(cookieStore.get(LANG_COOKIE)?.value);const t=dict[lang];return <header className="store-header aura-header"><Link className="store-brand aura-brand" href="/"><AnimatedLogo/><span>Aura Nord</span></Link><nav><Link href="/">{t.home}</Link><Link href="/shop">{t.shop}</Link><a href="/our-story">{t.ourStory}</a><a href="/style-guide">{t.howToStyle}</a><Link href="/blog">{t.blog}</Link></nav><div className="header-actions"><LanguageSwitcher current={lang}/>{user?<>{user.role==="admin"&&<a className="header-admin-link" href={adminUrl()}>{t.admin}</a>}<Link href="/account">{t.account}</Link></>:<><Link href="/signin">{t.signIn}</Link><Link className="header-signup" href="/signup">{t.join}</Link></>}<Link className="bag-link" href="/shop#cart">{t.bag}</Link></div></header>}
