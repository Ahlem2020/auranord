"use client";
import { useRouter } from "next/navigation";
import { LANG_COOKIE, type Lang } from "../../lib/i18n";

function storeLang(lang:Lang){document.cookie=`${LANG_COOKIE}=${lang}; path=/; max-age=31536000; samesite=lax`}

export function LanguageSwitcher({current}:{current:Lang}){
  const router=useRouter();
  function set(lang:Lang){storeLang(lang);router.refresh()}
  return <div className="lang-switch" role="group" aria-label="Language">{(["en","sv"] as Lang[]).map(lang=><button key={lang} type="button" className={lang===current?"active":""} onClick={()=>set(lang)} aria-pressed={lang===current}>{lang.toUpperCase()}</button>)}</div>;
}
