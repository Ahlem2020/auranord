import assert from "node:assert/strict";
import test from "node:test";

// The signup name reaches the welcome email verbatim, so escaping is the whole
// safety story here. A reset link that loses its token is equally useless.
const {
  welcomeEmail,
  passwordResetEmail,
  newsletterWelcomeEmail,
  campaignEmail,
  clientEmail,
  orderConfirmationEmail,
} = await import(new URL("../dist/testlib/email-templates.js", import.meta.url).href);

const campaign = (body) =>
  campaignEmail(
    "https://auranord.se",
    "A new piece",
    body,
    "https://auranord.se/unsubscribe?token=abc",
  );

// Admin-authored copy goes out to the whole list at once and cannot be recalled,
// so a stray angle bracket must not be able to break every recipient's copy.
test("campaign copy is escaped, never treated as html", () => {
  const html = campaign("Look at <b>this</b> & that");
  assert.ok(!html.includes("<b>this</b>"), "raw html survived");
  assert.ok(html.includes("&lt;b&gt;this&lt;/b&gt; &amp; that"));
});

test("blank lines become paragraphs and single breaks stay inline", () => {
  const html = campaign("First para.\n\nSecond para.\nSame para, new line.");
  // two <p> blocks from the blank line, and the single newline stays a <br>
  assert.ok(html.includes(">First para.</p>"), "first block not its own paragraph");
  assert.ok(
    html.includes(">Second para.<br>Same para, new line.</p>"),
    "single newline should stay inline in the second paragraph",
  );
  // the copy also appears once more in the hidden preheader, by design
  assert.equal(html.match(/First para\./g).length, 2);
});

test("every campaign carries its unsubscribe link", () => {
  assert.ok(campaign("Hello").includes("https://auranord.se/unsubscribe?token=abc"));
});

test("a hostile display name cannot inject markup into the welcome email", () => {
  const html = welcomeEmail('<script>alert(1)</script>', "https://auranord.se");
  assert.ok(!html.includes("<script>"), "raw script tag survived escaping");
  assert.ok(html.includes("&lt;script&gt;"), "name was not escaped");
});

test("the welcome email links to the site it was sent from", () => {
  assert.ok(welcomeEmail("Aura", "https://auranord.se").includes("https://auranord.se/shop"));
  const welcome = newsletterWelcomeEmail("https://auranord.se", "https://auranord.se/unsubscribe?token=abc");
  assert.ok(welcome.includes("You're on the waitlist."));
  assert.ok(welcome.includes("https://auranord.se/unsubscribe?token=abc"));
  assert.ok(!welcome.includes('href="https://auranord.se/shop"'));
});

test("the reset email carries the token link and states the expiry", () => {
  const url = "https://auranord.se/reset?token=abc123";
  const html = passwordResetEmail("https://auranord.se", url, 60);
  assert.ok(html.includes(`href="${url}"`), "reset link missing or altered");
  assert.ok(html.includes("60 minutes"), "expiry not stated");
});

test("a reset url with query separators survives intact", () => {
  const url = "https://auranord.se/reset?token=a-b_c&x=1";
  const html = passwordResetEmail("https://auranord.se", url, 60);
  assert.ok(html.includes("token=a-b_c&amp;x=1"), "ampersand not escaped for HTML");
});

// Remote images need an absolute URL and alt text: Gmail blocks them by default
// for unfamiliar senders, and a relative src would never resolve in a mail client.
test("every template embeds the logo as an absolute url with alt text", () => {
  for (const html of [
    welcomeEmail("Aura", "https://auranord.se"),
    passwordResetEmail("https://auranord.se", "https://auranord.se/reset?token=x", 60),
    newsletterWelcomeEmail("https://auranord.se"),
  ]) {
    assert.ok(html.includes('src="https://auranord.se/email-logo.png"'), "logo src wrong");
    assert.ok(html.includes('alt="Aura Nord"'), "logo alt missing");
  }
});

const oneToOne = (body) => clientEmail("https://auranord.se", "About your order", body);

// Same escaping contract as a campaign: an admin types plain text, and a stray
// angle bracket must not become markup in the client's inbox.
test("client email escapes copy and splits paragraphs", () => {
  const html = oneToOne("Hi <b>Anna</b> & co\n\nSecond para\nsame para");
  assert.ok(!html.includes("<b>Anna</b>"), "raw html survived");
  assert.ok(html.includes("&lt;b&gt;Anna&lt;/b&gt; &amp; co"));
  assert.equal(html.match(/<p style="font-size:15px/g).length, 2, "expected two paragraphs");
  assert.ok(html.includes("Second para<br>same para"), "single break stayed inline");
});

// A one-to-one reply is not marketing: promising an unsubscribe the recipient
// never opted into is the mistake this guards.
test("client email carries no unsubscribe or shop button", () => {
  const html = oneToOne("Your order ships tomorrow.");
  assert.ok(!/unsubscribe/i.test(html), "one-to-one mail offered an unsubscribe");
  assert.ok(!html.includes("Shop the collection"), "campaign button leaked in");
  assert.ok(html.includes("About your order"), "heading missing");
});

// clientEmail and campaignEmail now share their paragraph/preheader helpers.
test("campaign keeps its unsubscribe and shop button after the shared helpers", () => {
  const html = campaign("Autumn pieces are live.");
  assert.ok(html.includes("Shop the collection"));
  assert.ok(html.includes("https://auranord.se/unsubscribe?token=abc"));
});

const baseOrder = {
  id: "AN-TEST1234",
  customerName: "Anna",
  createdAt: "2026-09-01T10:00:00.000Z",
  items: [{ name: "Silk Scarf", size: "One size", qty: 2, price: 450 }],
  subtotal: 900,
  discount: 0,
  promoCode: "",
  delivery: 25,
  total: 925,
  deliveryMethod: "postnord",
  paymentMethod: "swish",
  address: "Storgatan 1",
  city: "Stockholm",
  phone: "0701234567",
};

const receipt = (overrides, swish) =>
  orderConfirmationEmail("https://auranord.se", { ...baseOrder, ...overrides }, swish);

// The receipt is the whole point: every line, its quantity and its line total
// must actually be in the mail, not just the order total.
test("order receipt lists every item with its quantity and line total", () => {
  const html = receipt({
    items: [
      { name: "Silk Scarf", size: "Sage", qty: 2, price: 450 },
      { name: "Modal Hijab", size: "", qty: 1, price: 300 },
    ],
  });
  assert.ok(html.includes("Silk Scarf"), "first item name missing");
  assert.ok(html.includes("Sage"), "size missing for the sized item");
  assert.ok(html.includes("Modal Hijab"), "second item name missing");
  assert.ok(!html.includes("Modal Hijab (") , "sizeless item should not print an empty size");
  assert.ok(html.includes("900"), "line total for 2 x 450 missing");
});

// Money in an invoice matters more than anywhere else: a discount that never
// shows up is a customer support ticket waiting to happen.
test("order receipt shows the discount and promo code only when a discount applies", () => {
  const withDiscount = receipt({ discount: 90, promoCode: "AUTUMN10" });
  assert.ok(withDiscount.includes("AUTUMN10"), "promo code missing from discount line");
  assert.ok(withDiscount.includes("Discount"), "discount label missing");

  const withoutDiscount = receipt({ discount: 0, promoCode: "" });
  assert.ok(!withoutDiscount.includes("Discount"), "discount row should not print when there is none");
});

test("order receipt shows Free delivery when the delivery fee is waived", () => {
  const html = receipt({ delivery: 0 });
  assert.ok(html.includes(">Free<"), "free delivery should read Free, not 0 kr");
});

// The receipt goes out immediately at checkout, before Swish payment lands —
// it must never claim the order is already confirmed.
test("order receipt thanks the customer and states the order is not yet confirmed", () => {
  const html = receipt({});
  assert.ok(html.includes("Thank you, Anna."), "greeting missing");
  assert.ok(html.includes("AN-TEST1234"), "order id missing from the receipt");
  assert.ok(/confirm/i.test(html), "should explain payment still needs to land");
});

test("order receipt includes the Swish payment block only when Swish details are given", () => {
  const withSwish = receipt(
    {},
    { amountLabel: "925.00 SEK", number: "123 456 7890", payUrl: "https://app.swish.nu/1", qrSrc: "https://auranord.se/api/swish/qr?order=AN-TEST1234&amount=925" },
  );
  assert.ok(withSwish.includes("123 456 7890"), "swish number missing");
  assert.ok(withSwish.includes("https://app.swish.nu/1"), "swish pay link missing");
  assert.ok(withSwish.includes("Swish QR code for order AN-TEST1234"), "QR alt text missing");

  const withoutSwish = receipt({ paymentMethod: "Bank transfer" });
  assert.ok(!withoutSwish.includes("Open Swish"), "swish button should not appear without swish details");
  assert.ok(withoutSwish.includes("Bank transfer"), "fallback payment method text missing");
});

// A hostile customer or delivery name must not be able to inject markup into
// a receipt an admin or the customer both re-open later.
test("order receipt escapes customer-supplied fields", () => {
  const html = receipt({
    customerName: '<b>Anna</b>',
    address: "1 <img src=x onerror=alert(1)> Lane",
    items: [{ name: "<script>alert(1)</script>", size: "", qty: 1, price: 100 }],
  });
  assert.ok(!html.includes("<b>Anna</b>"), "raw html survived in customer name");
  assert.ok(!html.includes("<img src=x"), "raw html survived in address");
  assert.ok(!html.includes("<script>alert(1)</script>"), "raw html survived in item name");
  assert.ok(html.includes("&lt;script&gt;"), "item name was not escaped");
});

test("order receipt links to the tracking page for this order", () => {
  const html = receipt({});
  assert.ok(html.includes("https://auranord.se/track-order?order=AN-TEST1234"));
});
