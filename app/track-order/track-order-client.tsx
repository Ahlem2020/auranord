"use client";
import Link from "next/link";
import { FormEvent, useState, useSyncExternalStore } from "react";
import {
  defaultCurrency,
  formatMoney,
  type CurrencySettings,
} from "../../lib/catalog";
import type { Lang } from "../../lib/i18n";

type Order = {
  id: string;
  status: string;
  total: number;
  items_json: string;
  created_at: string;
  base_currency?: string;
  tracking_carrier?: string | null;
  tracking_number?: string | null;
  tracking_url?: string;
};

type OrderEvent = { status: string; note: string | null; createdAt: string };

type TrackResponse = {
  order?: Order;
  events?: OrderEvent[];
  currency?: CurrencySettings;
  error?: string;
};

// The stored status is one lowercase slug; these are what the customer reads.
const statusCopy = {
  en: {awaiting_payment:"Awaiting payment",confirmed:"Confirmed",packed:"Packed",shipped:"Shipped",delivered:"Delivered",cancelled:"Cancelled"} as Record<string,string>,
  sv: {awaiting_payment:"Väntar på betalning",confirmed:"Bekräftad",packed:"Packad",shipped:"Skickad",delivered:"Levererad",cancelled:"Avbruten"} as Record<string,string>,
};

const copy={
en:{over:"Order tracking",h1a:"Where is",h1em:"your Aura?",sub:"Enter the order number from your confirmation and the email used at checkout. No account is required.",orderNo:"Order number",email:"Email address",finding:"Finding your order…",track:"Track order →",failed:"We could not look up that order right now",order:"Order",status:"Status",placed:"Placed",total:"Total",preparing:"We’re preparing your Aura Nord pieces. You’ll receive an email when your order advances.",awaitingPay:"Swish the total with your order number as the message. We start preparing the moment it lands — scan below, or use the details in your confirmation email.",help:"Need help?",asideA:"Quiet confidence,",asideB:"from order to arrival.",progress:"Progress",parcel:"Parcel",trackParcel:"Follow the parcel ↗"},
sv:{over:"Orderspårning",h1a:"Var är",h1em:"din Aura?",sub:"Ange ordernumret från din bekräftelse och e-postadressen från kassan. Inget konto krävs.",orderNo:"Ordernummer",email:"E-postadress",finding:"Söker din order…",track:"Spåra order →",failed:"Vi kunde inte hitta den ordern just nu",order:"Order",status:"Status",placed:"Lagd",total:"Totalt",preparing:"Vi förbereder dina Aura Nord-plagg. Du får ett mejl när din order går vidare.",awaitingPay:"Swisha summan med ditt ordernummer som meddelande. Vi börjar förbereda så fort den kommit in — skanna nedan eller använd uppgifterna i din orderbekräftelse.",help:"Behöver du hjälp?",asideA:"Stilla självförtroende,",asideB:"från order till leverans.",progress:"Förlopp",parcel:"Paket",trackParcel:"Följ paketet ↗"}
};

const subscribeToLocation = () => () => {};
const getServerOrder = () => "";
const getBrowserOrder = () =>
  new URLSearchParams(window.location.search).get("order")?.trim().slice(0, 67) ?? "";

export function TrackOrderClient({lang="en"}:{lang?:Lang}) {
  const c=copy[lang];
  const locale=lang==="sv"?"sv-SE":undefined;
  const orderFromUrl = useSyncExternalStore(
    subscribeToLocation,
    getBrowserOrder,
    getServerOrder,
  );
  const [editedId, setEditedId] = useState<string | null>(null);
  const id = editedId ?? orderFromUrl;
  const [email, setEmail] = useState("");
  const [result, setResult] = useState<Order | null>(null);
  const [events, setEvents] = useState<OrderEvent[]>([]);
  const [currency, setCurrency] = useState<CurrencySettings>(defaultCurrency);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setResult(null);
    setEvents([]);

    try {
      const response = await fetch("/api/track-order", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, email }),
      });
      const data = (await response.json().catch(() => ({}))) as TrackResponse;
      if (response.ok && data.order) {
        setResult(data.order);
        setEvents(data.events ?? []);
        setCurrency(data.currency ?? defaultCurrency);
      } else {
        setError(data.error ?? c.failed);
      }
    } catch {
      setError(c.failed);
    } finally {
      setLoading(false);
    }
  }

  return <main className="track-page"><Link className="track-brand" href="/">AURA NORD</Link><section className="track-card"><p className="overline">{c.over}</p><h1>{c.h1a}<br/><em>{c.h1em}</em></h1><p>{c.sub}</p><form onSubmit={submit}><label>{c.orderNo}<input value={id} onChange={event=>setEditedId(event.target.value)} placeholder="AN-XXXXXXXX" autoComplete="off" required/></label><label>{c.email}<input type="email" value={email} onChange={event=>setEmail(event.target.value)} placeholder="you@example.com" autoComplete="email" required/></label><button className="aura-button dark" disabled={loading}>{loading?c.finding:c.track}</button></form>{error&&<div className="track-error" role="alert">{error}</div>}{result&&<div className="track-result"><div><small>{c.order}</small><b>{result.id}</b></div><div><small>{c.status}</small><b className={`status ${result.status}`}>{statusCopy[lang][result.status]??result.status}</b></div><div><small>{c.placed}</small><b>{new Date(result.created_at).toLocaleDateString(locale)}</b></div><div><small>{c.total} · {currency.currency}</small><b>{formatMoney(result.total,currency)}</b></div>{result.status!=="awaiting_payment"&&result.tracking_number&&<div className="track-parcel"><small>{c.parcel} · {result.tracking_carrier}</small><b>{result.tracking_url?<a href={result.tracking_url} target="_blank" rel="noreferrer noopener">{result.tracking_number} — {c.trackParcel}</a>:result.tracking_number}</b></div>}{result.status!=="awaiting_payment"&&events.length>0&&<div className="track-timeline"><small>{c.progress}</small><ol>{events.map((event,index)=><li key={`${event.createdAt}-${index}`} className={index===events.length-1?"current":undefined}><b>{statusCopy[lang][event.status]??event.status}</b><span>{new Date(event.createdAt).toLocaleString(locale,{dateStyle:"medium",timeStyle:"short"})}</span>{event.note&&<em>{event.note}</em>}</li>)}</ol></div>}{result.status==="awaiting_payment"&&<div className="track-pay"><p>{c.awaitingPay}</p><img className="swish-qr" src={`/api/swish/qr?order=${encodeURIComponent(result.id)}&amount=${result.total}`} alt={c.awaitingPay} width={180} height={180} onError={event=>{event.currentTarget.style.display="none"}}/></div>}{(result.status==="confirmed"||result.status==="packed")&&<p>{c.preparing}</p>}</div>}<div className="track-help"><span>{c.help}</span><a href="mailto:hello@auranord.com">hello@auranord.com ↗</a></div></section><aside className="track-art"><svg viewBox="0 0 120 72"><path d="M8 62 34 24 60 39 86 24 112 62 60 8 8 62 86 24 112 62 34 24Z"/></svg><p>{c.asideA}<br/>{c.asideB}</p></aside></main>;
}
