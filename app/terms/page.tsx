import type { Metadata } from "next";
import { StoreHeader } from "../components/store-header";
import { StoreFooter } from "../components/store-footer";

export const metadata: Metadata = {
  alternates: { canonical: "/terms" },
  title: "Terms & conditions",
  description:
    "Purchase terms for Aura Nord: payment with Swish, delivery, your 14-day right of withdrawal, returns, complaints and how we handle your personal data.",
};

const UPDATED = "2 September 2026";

// Square brackets mark the registration details that belong to the company
// and must be filled in before the shop takes real orders.
const SECTIONS: Array<[string, string[]]> = [
  ["1. Who you are buying from", [
    "Aura Nord is operated by [Company name AB], org. no. [organisation number], [street address, postcode, city], Sweden. You can reach us at hello@auranord.com and we answer within two working days.",
    "These terms apply to every order placed in this shop by a consumer. Where they conflict with mandatory Swedish consumer law, the law applies.",
  ]],
  ["2. Prices, currency and VAT", [
    "All prices are shown in Swedish kronor and include 25% VAT. Prices displayed in another currency are an indicative conversion only — the amount you transfer is always the amount in kronor shown at checkout.",
    "Delivery is charged separately unless your order reaches the free-delivery threshold shown at checkout. If a price is obviously wrong, we may cancel the order and refund you in full rather than dispatch at that price.",
  ]],
  ["3. Placing an order", [
    "You must be at least 18 years old, or have a guardian's consent, to order. When you confirm an order we send an acknowledgement email with your order number; this confirms we received the order, not that a contract exists.",
    "A binding contract is formed when we have received your payment and confirmed the order. Until then the order is held with the status \"awaiting payment\" and either side may cancel it.",
  ]],
  ["4. Payment with Swish", [
    "Payment is made with Swish to the number shown at checkout, with your order number as the message. Your order is reserved as soon as it is placed and confirmed once the transfer reaches us — usually the same working day.",
    "Please transfer the exact amount and keep the order number in the message, otherwise we cannot match the payment to your order. Orders left unpaid for five days are cancelled and the items returned to stock.",
    "We never see or store your card or bank details. The transfer happens entirely inside your own Swish app.",
  ]],
  ["5. Delivery", [
    "We ship with PostNord or to an Instabox parcel locker, as chosen at checkout. Orders are normally dispatched within two working days of payment, with delivery inside Sweden typically two to five working days after that.",
    "Delivery fees and any free-delivery threshold are shown before you confirm the order. If a parcel is delayed beyond a reasonable time, contact us and you may cancel the purchase and receive a refund.",
    "The risk for the goods passes to you when the parcel is delivered or collected. Parcels not collected within the carrier's holding period are returned to us, and we may charge the actual return shipping cost.",
  ]],
  ["6. Right of withdrawal — 14 days", [
    "Under the Swedish Distance Contracts Act (2005:59) you may withdraw from your purchase within 14 days of receiving the goods, without giving a reason. Tell us by email at hello@auranord.com before the period ends.",
    "Return the goods within 14 days of notifying us. They must be unused and in resalable condition with any labels attached. Scarves, hijabs and turbans may be tried on, but not worn, washed or scented.",
    "You pay the return shipping. We refund the purchase price, including the standard delivery charge you originally paid, within 14 days of receiving the goods back — to your Swish number, or to another method we agree with you.",
  ]],
  ["7. Faulty or incorrect goods", [
    "If an item is faulty or not what you ordered, contact us with your order number and a photograph. Under the Consumer Sales Act (2022:260) you may make a claim for up to three years; tell us within a reasonable time of discovering the fault.",
    "For an approved claim we pay the return shipping and, at your choice where reasonable, repair, replace or refund the item.",
  ]],
  ["8. Your personal data", [
    "We process the name, email address, phone number, delivery address and order history you give us in order to fulfil your purchase, and we keep order and payment records for seven years as Swedish accounting law requires.",
    "We do not sell your data. It is shared only with the carrier that delivers your parcel and the services we use to send email about your order.",
    "You may ask for a copy of your data, have it corrected, or have data we are not legally required to keep erased. Email hello@auranord.com, or complain to the Swedish Authority for Privacy Protection (IMY) if you are unhappy with how we handle it.",
  ]],
  ["9. Cookies and browser storage", [
    "We use a cookie to keep you signed in and one to remember your language. Your shopping bag is kept in your own browser's local storage, not on our servers. Clearing site data empties the bag and signs you out.",
  ]],
  ["10. Stock and availability", [
    "Items are sold subject to availability. If something sells out between your order and dispatch, we contact you and refund that item in full.",
  ]],
  ["11. Complaints and disputes", [
    "Talk to us first — most things are resolved in one email. If we cannot agree, you may take the matter to the Swedish National Board for Consumer Disputes (ARN, arn.se) and we follow its recommendations, or use the European Commission's online dispute resolution platform.",
    "These terms are governed by Swedish law.",
  ]],
  ["12. Changes to these terms", [
    "We may update these terms. The version published when you place your order is the one that applies to that purchase.",
  ]],
];

export default function Terms() {
  return <main className="site-shell aura-site"><StoreHeader/>
    <section className="legal-page">
      <p className="overline">Legal</p>
      <h1>Terms &amp; conditions</h1>
      <p className="legal-lead">These terms apply to every purchase made in the Aura Nord shop. Please read them before you order — confirming an order means you accept them.</p>
      <p className="legal-updated">Last updated {UPDATED}</p>
      {SECTIONS.map(([title, paragraphs]) => <article key={title}>
        <h2>{title}</h2>
        {paragraphs.map((paragraph) => <p key={paragraph.slice(0, 40)}>{paragraph}</p>)}
      </article>)}
    </section>
  <StoreFooter/></main>;
}
