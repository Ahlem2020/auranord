"use client";
import { useState } from "react";
import { money } from "../../lib/catalog";
import { dict, type Lang } from "../../lib/i18n";
import { swishLink } from "../../lib/swish";
import { Modal } from "./modal";

// The payment step for an unpaid order: the same QR, app link and copyable
// details right after checkout and later from the order history.
export function SwishPay({
  order,
  amount,
  payee,
  lang = "en",
  collapsible = false,
}: {
  order: string;
  amount: number;
  payee: string;
  lang?: Lang;
  // in an order list the panel opens in a dialog from its own toggle
  collapsible?: boolean;
}) {
  const t = dict[lang];
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState("");
  const copy = (value: string) =>
    navigator.clipboard?.writeText(value).then(
      () => setCopied(value),
      () => setCopied(""),
    );

  const panel = <div className="swish-pay">{payee&&amount>0&&<><div className="swish-amount"><span>{t.amountToPay}</span><strong>{money(amount)}</strong></div><img className="swish-qr" src={`/api/swish/qr?order=${encodeURIComponent(order)}&amount=${amount}`} alt={t.swishScan} width={200} height={200}/><p className="swish-scan">{t.swishScan}</p><a className="checkout-btn" href={swishLink(payee,amount,order)} target="_blank" rel="noreferrer noopener">{t.swishOpenApp}</a></>}<dl className="swish-details">{payee&&<div><dt>{t.swishPayTo}</dt><dd><span>{payee}</span><button type="button" onClick={()=>copy(payee)}>{copied===payee?t.copied:t.copy}</button></dd></div>}<div><dt>{t.swishMessage}</dt><dd><span>{order}</span><button type="button" onClick={()=>copy(order)}>{copied===order?t.copied:t.copy}</button></dd></div></dl><p className="swish-foot">{payee?t.swishEmailed:t.swishUnset} {t.swishPending}</p></div>;

  if (!collapsible) return panel;

  return <><button type="button" className="order-track-link" onClick={()=>setOpen(true)}>{t.payNow}</button><Modal open={open} onClose={()=>setOpen(false)} labelledBy={`pay-${order}`} className="pay-modal"><button type="button" className="modal-close" onClick={()=>setOpen(false)} aria-label={t.close}>×</button><h2 id={`pay-${order}`}>{t.payWithSwish}</h2>{panel}</Modal></>;
}
