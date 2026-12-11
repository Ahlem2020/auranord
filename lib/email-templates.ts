// Transactional email bodies. Plain string templates on purpose: email clients
// strip <style> blocks and external CSS, so everything has to be inline anyway
// and a template engine would buy nothing.

import { money } from "./catalog.js";
import { formatDateTime } from "./dates.js";

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character] as string,
  );

const PAGE = "margin:0;padding:32px 16px;background:#efede8;font-family:Georgia,'Times New Roman',serif;color:#22231f";
const CARD = "max-width:560px;margin:0 auto;background:#fbfaf7;border:1px solid #dedad2;border-top:3px solid #1e201b;padding:38px 36px 32px";
const MASTHEAD = "text-align:center;padding-bottom:26px;border-bottom:1px solid #e4e0d8;margin-bottom:30px";
const LOGO = "display:inline-block;width:88px;height:auto;border:0";
const WORDMARK = "font-size:11px;letter-spacing:.34em;text-transform:uppercase;color:#777e70;margin:10px 0 0";
const HEADING = "font-size:30px;line-height:1.15;font-weight:400;margin:0 0 18px;color:#1e201b";
const TEXT = "font-size:15px;line-height:1.7;color:#4f4a43;margin:0 0 16px";
const BUTTON = "display:inline-block;background:#1e201b;color:#ffffff;text-decoration:none;padding:15px 26px;font-size:11px;letter-spacing:.16em;text-transform:uppercase;margin:12px 0 4px";
const FOOTER = "font-size:11px;line-height:1.7;color:#8a847a;margin:30px 0 0;padding-top:20px;border-top:1px solid #e4e0d8";
const FOOTER_LINK = "color:#777e70;text-decoration:none";
// Sits first in the body but renders nowhere: mail clients lift it into the inbox
// list beside the subject. Without one they scrape the masthead and show "Aura Nord".
const PREHEADER = "display:none!important;visibility:hidden;opacity:0;color:transparent;height:0;width:0;max-height:0;max-width:0;overflow:hidden;mso-hide:all";

// The wordmark stays below the mark on purpose: Gmail blocks remote images from
// unfamiliar senders, and the mark alone does not spell the brand name.
function shell(
  siteUrl: string,
  preheader: string,
  heading: string,
  body: string,
  footerExtra = "",
  showStoreLinks = true,
) {
  const site = escapeHtml(siteUrl);
  const link = (path: string, label: string) =>
    `<a href="${site}${path}" style="${FOOTER_LINK}">${label}</a>`;
  return (
    `<div style="${PAGE}">` +
    `<div style="${PREHEADER}">${escapeHtml(preheader)}</div>` +
    `<div style="${CARD}">` +
    `<div style="${MASTHEAD}">` +
    `<img src="${site}/email-logo.png" alt="Aura Nord" width="88" style="${LOGO}">` +
    `<p style="${WORDMARK}">Aura Nord</p>` +
    `</div>` +
    `<h1 style="${HEADING}">${heading}</h1>${body}` +
    `<div style="${FOOTER}">` +
    `<p style="margin:0 0 8px">Aura Nord · Scarves, hijabs and turbans for every way you wear them.</p>` +
    (showStoreLinks ? `<p style="margin:0 0 8px">${link("/shop", "Shop")} · ${link("/our-story", "Our story")} · ${link("/track-order", "Track an order")}</p>` : "") +
    footerExtra +
    `</div></div></div>`
  );
}

const button = (url: string, label: string) =>
  `<p style="margin:22px 0 6px"><a href="${escapeHtml(url)}" style="${BUTTON}">${escapeHtml(label)}</a></p>`;

// One email, not two: a separate "confirm your address" note arriving beside the
// welcome reads as a duplicate and halves the chance either is acted on.
export function welcomeEmail(name: string, siteUrl: string, verifyUrl = "") {
  return shell(
    siteUrl,
    verifyUrl
      ? "Confirm your email address to finish setting up your Aura Nord account."
      : "Your client account is ready — your orders and deliveries now live in one place.",
    "Welcome to Aura Nord.",
    `<p style="${TEXT}">${escapeHtml(name)}, your client account is ready. Your order history, delivery tracking and saved details now live in one place.</p>` +
      (verifyUrl
        ? `<p style="${TEXT}">One thing left: confirm this is your address, so we know where your order updates should go.</p>` +
          button(verifyUrl, "Confirm my email") +
          `<p style="${TEXT}">If you did not create this account, ignore this email and nothing further happens.</p>`
        : button(`${siteUrl}/shop`, "Explore the collection")),
  );
}

// Sent when someone asks for the link again from their account page.
export function verifyEmailAgain(siteUrl: string, verifyUrl: string) {
  return shell(
    siteUrl,
    "Here is a fresh link to confirm your email address.",
    "Confirm your email.",
    `<p style="${TEXT}">Here is a new link to confirm your address. It replaces any earlier one, so use this most recent email.</p>` +
      button(verifyUrl, "Confirm my email"),
  );
}

// The link is single-use and short-lived; say so, because a reset mail the user
// did not ask for is the one signal that someone is probing their account.
export function passwordResetEmail(
  siteUrl: string,
  resetUrl: string,
  ttlMinutes: number,
) {
  return shell(
    siteUrl,
    `Your single-use reset link, valid for ${ttlMinutes} minutes.`,
    "Reset your password.",
    `<p style="${TEXT}">We received a request to reset the password on your Aura Nord account. This link works once and expires in ${ttlMinutes} minutes.</p>` +
      button(resetUrl, "Choose a new password") +
      `<p style="${TEXT}">If you did not request this, ignore this email — your password stays unchanged.</p>`,
  );
}

// Same escape-and-split as a campaign, minus the unsubscribe footer and shop
// button: this is a one-to-one reply an admin typed, not marketing, so it must
// not carry a list-unsubscribe promise the recipient never opted into.
export function clientEmail(siteUrl: string, heading: string, body: string) {
  return shell(siteUrl, preheaderFrom(body), heading, paragraphsFrom(body));
}

const preheaderFrom = (body: string) =>
  body.replace(/\s+/g, " ").trim().slice(0, 120);

const paragraphsFrom = (body: string) =>
  body
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => `<p style="${TEXT}">${escapeHtml(block).replace(/\n/g, "<br>")}</p>`)
    .join("");

// Admins compose plain text; it is escaped and split on blank lines rather than
// passed through as HTML, so a stray "<" cannot silently break every recipient's
// copy of a campaign that has already gone out.
export function campaignEmail(
  siteUrl: string,
  heading: string,
  body: string,
  unsubscribeUrl: string,
) {
  return shell(
    siteUrl,
    preheaderFrom(body),
    heading,
    paragraphsFrom(body) + button(`${siteUrl}/shop`, "Shop the collection"),
    `<p style="margin:0">You are receiving this because you joined the Aura Nord list. <a href="${escapeHtml(unsubscribeUrl)}" style="${FOOTER_LINK}">Unsubscribe</a>.</p>`,
  );
}

// Forwarded copy of a message that arrived at the domain. The original sender is
// stated in the body rather than the From header: sending as them would fail SPF
// and DKIM, which is exactly what those checks are for.
export function forwardedInboundEmail(
  siteUrl: string,
  from: string,
  to: string,
  subject: string,
  bodyText: string,
) {
  const quoted = bodyText
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => `<p style="${TEXT}">${escapeHtml(block).replace(/\n/g, "<br>")}</p>`)
    .join("");
  return shell(
    siteUrl,
    `From ${from} to ${to}`,
    escapeHtml(subject) || "(no subject)",
    `<p style="${TEXT}"><strong>From:</strong> ${escapeHtml(from)}<br><strong>To:</strong> ${escapeHtml(to)}</p>` +
      (quoted || `<p style="${TEXT}"><em>This message had no plain-text body.</em></p>`),
  );
}

export function newsletterWelcomeEmail(siteUrl: string, unsubscribeUrl = "") {
  return shell(
    siteUrl,
    "Your place on the Aura Nord waitlist is saved.",
    "You're on the waitlist.",
    `<p style="${TEXT}">Thank you for joining the Aura Nord waitlist. Your place is saved. We'll email you when our first collection is ready to discover.</p>` +
      button(siteUrl, "Return to Aura Nord") +
      (unsubscribeUrl ? `<p style="${TEXT}"><a href="${escapeHtml(unsubscribeUrl)}" style="color:inherit">Unsubscribe from the waitlist</a> whenever you like.</p>` : ""),
    "",
    false,
  );
}

const TH = "text-align:left;font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:#8a847a;padding:0 0 9px;border-bottom:1px solid #e4e0d8;font-weight:400";
const TD = "font-size:13px;line-height:1.5;color:#4f4a43;padding:12px 0;border-bottom:1px solid #efece5;vertical-align:top";
const SUMMARY = "font-size:13px;color:#4f4a43;padding:4px 0";
const TOTAL = "font-size:17px;color:#1e201b;padding:14px 0 0";
const SECTION_LABEL = "font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:#8a847a;margin:26px 0 8px";

export type OrderReceiptItem = { name: string; size: string; qty: number; price: number };

export type OrderReceipt = {
  id: string;
  customerName: string;
  createdAt: string;
  items: OrderReceiptItem[];
  subtotal: number;
  discount: number;
  promoCode: string;
  delivery: number;
  total: number;
  deliveryMethod: string;
  paymentMethod: string;
  address: string;
  city: string;
  phone: string;
};

const DELIVERY_LABELS: Record<string, string> = { postnord: "PostNord", instabox: "Instabox" };

// The receipt an order gets the moment it is placed — before payment is
// confirmed, so it thanks the customer and states what happens next rather
// than claiming the order is confirmed. `swish` carries the ready-to-scan
// payment block when Swish is the payment method; omit it for anything else.
export function orderConfirmationEmail(
  siteUrl: string,
  order: OrderReceipt,
  swish?: { amountLabel: string; number: string; payUrl: string; qrSrc: string },
) {
  const rows = order.items
    .map((item) => {
      const label =
        escapeHtml(item.name) +
        (item.size ? ` <span style="color:#8a847a">(${escapeHtml(item.size)})</span>` : "");
      return (
        `<tr>` +
        `<td style="${TD}">${label}</td>` +
        `<td style="${TD};text-align:right">${item.qty}</td>` +
        `<td style="${TD};text-align:right;white-space:nowrap">${escapeHtml(money(item.price))}</td>` +
        `<td style="${TD};text-align:right;white-space:nowrap">${escapeHtml(money(item.price * item.qty))}</td>` +
        `</tr>`
      );
    })
    .join("");

  const summaryRow = (label: string, value: string, style = SUMMARY) =>
    `<tr>` +
    `<td style="${style};text-align:left">${label}</td>` +
    `<td style="${style};text-align:right;white-space:nowrap">${value}</td>` +
    `</tr>`;

  const summary =
    `<table role="presentation" style="width:100%;border-collapse:collapse;margin:0 0 26px">` +
    summaryRow("Subtotal", escapeHtml(money(order.subtotal))) +
    (order.discount > 0
      ? summaryRow(
          `Discount${order.promoCode ? ` (${escapeHtml(order.promoCode)})` : ""}`,
          `−${escapeHtml(money(order.discount))}`,
        )
      : "") +
    summaryRow("Delivery", order.delivery > 0 ? escapeHtml(money(order.delivery)) : "Free") +
    summaryRow("Total", `<strong>${escapeHtml(money(order.total))}</strong>`, TOTAL) +
    `</table>`;

  const deliveryLabel = DELIVERY_LABELS[order.deliveryMethod] ?? order.deliveryMethod;
  const details =
    `<p style="${SECTION_LABEL}">Delivery details</p>` +
    `<p style="${TEXT}">${escapeHtml(order.customerName)}<br>${escapeHtml(order.address)}<br>${escapeHtml(order.city)}<br>${escapeHtml(order.phone)}<br>Shipping via ${escapeHtml(deliveryLabel)}</p>`;

  const paymentSection =
    `<p style="${SECTION_LABEL}">Payment</p>` +
    (swish
      ? `<p style="${TEXT}">Swish <strong>${escapeHtml(swish.amountLabel)}</strong> to <strong>${escapeHtml(swish.number)}</strong> and put <strong>${escapeHtml(order.id)}</strong> in the message. Your order is confirmed the moment we see it land.</p>` +
        `<p style="margin:14px 0 6px"><a href="${escapeHtml(swish.payUrl)}" style="${BUTTON}">Open Swish, prefilled →</a></p>` +
        `<p style="margin:0 0 6px"><img src="${escapeHtml(swish.qrSrc)}" width="150" height="150" alt="Swish QR code for order ${escapeHtml(order.id)}" style="border:1px solid #e4e0d8"></p>`
      : `<p style="${TEXT}">${escapeHtml(order.paymentMethod)}</p>`);

  return shell(
    siteUrl,
    `Order ${order.id} received — your receipt is inside.`,
    `Thank you, ${escapeHtml(order.customerName)}.`,
    `<p style="${TEXT}">We have received your order and reserved your pieces. This email is your receipt for order <strong>${escapeHtml(order.id)}</strong>, placed ${escapeHtml(formatDateTime(order.createdAt))} — keep it for your records. We begin preparing your parcel as soon as your payment is confirmed.</p>` +
      `<table role="presentation" style="width:100%;border-collapse:collapse;margin:0 0 22px"><thead><tr><th style="${TH}">Item</th><th style="${TH};text-align:right">Qty</th><th style="${TH};text-align:right">Price</th><th style="${TH};text-align:right">Total</th></tr></thead><tbody>${rows}</tbody></table>` +
      summary +
      details +
      paymentSection +
      button(`${siteUrl}/track-order?order=${encodeURIComponent(order.id)}`, "Track this order") +
      `<p style="${TEXT}">Thank you for choosing Aura Nord — we are honoured to be part of your wardrobe.</p>`,
  );
}

// Sent whenever an admin advances an order or adds a parcel number. The heading
// carries the news; the tracking link is the reason anyone opens it.
const STATUS_HEADINGS: Record<string, string> = {
  awaiting_payment: "We are waiting for your Swish transfer.",
  confirmed: "Your payment landed — your order is confirmed.",
  packed: "Your order is packed.",
  shipped: "Your order is on its way.",
  delivered: "Your order has arrived.",
  cancelled: "Your order was cancelled.",
};

export function orderStatusEmail(
  siteUrl: string,
  orderId: string,
  status: string,
  note: string,
  tracking: { carrier: string; number: string; url: string },
) {
  const trackingLine = tracking.number
    ? `<p style="${TEXT}"><strong>${escapeHtml(tracking.carrier || "Tracking")}:</strong> ${
        tracking.url
          ? `<a href="${escapeHtml(tracking.url)}" style="${FOOTER_LINK}">${escapeHtml(tracking.number)}</a>`
          : escapeHtml(tracking.number)
      }</p>`
    : "";
  return shell(
    siteUrl,
    `Order ${orderId} is now ${status}.`,
    STATUS_HEADINGS[status] ?? "Your order has an update.",
    `<p style="${TEXT}">Order <strong>${escapeHtml(orderId)}</strong> is now <strong>${escapeHtml(status)}</strong>.</p>` +
      (note ? `<p style="${TEXT}">${escapeHtml(note)}</p>` : "") +
      trackingLine +
      button(`${siteUrl}/track-order?order=${encodeURIComponent(orderId)}`, "Follow your order"),
  );
}
