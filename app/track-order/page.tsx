import { cookies } from "next/headers";
import { LANG_COOKIE, pickLang } from "../../lib/i18n";
import { TrackOrderClient } from "./track-order-client";

// ?order= prefills the form for one visitor; it is not a page of its own.
export const metadata={title:"Track your order",description:"Follow an Aura Nord order with its order number and the email used at checkout.",alternates:{canonical:"/track-order"}};

export default async function TrackOrder(){
  const lang=pickLang((await cookies()).get(LANG_COOKIE)?.value);
  return <TrackOrderClient lang={lang}/>;
}
