import assert from "node:assert/strict";
import test from "node:test";

const { isSameOriginPath, normalizeEmail, isReservedEmailDomain } = await import(
  new URL("../dist/testlib/validation.js", import.meta.url).href
);

test("isSameOriginPath accepts uploaded paths only", () => {
  assert.equal(isSameOriginPath("/api/media/2f1c9c1e-6f0e-4f2b-9a1d-8c7b6a5e4d3c"), true);
  assert.equal(isSameOriginPath("/product-sage-turban.png"), true);
  assert.equal(isSameOriginPath("/"), true);
});

test("isSameOriginPath rejects anything that can leave the origin", () => {
  for (const bad of [
    "https://example.com/x.png",
    "http://169.254.169.254/latest/meta-data/",
    "//evil.com/x.png",
    "/../../etc/passwd",
    "/a/../../b",
    "\\\\evil.com\\share",
    "data:image/png;base64,AAAA",
    "api/media/x",
    "",
    null,
    undefined,
    42,
  ]) {
    assert.equal(isSameOriginPath(bad), false, `${String(bad)} must be rejected`);
  }
});

test("normalizeEmail rejects scanner payloads that reached the signup form", () => {
  for (const bad of [
    `sample@email.tst"||sleep(27*1000)*wbwyjfll"`,
    `sample@email.tst'||sleep(27*1000)*ovpjlk||'`,
    `sample@email.tst"&&sleep(27*1000)*cvdxmh&&"`,
    `sample@email.tst&n998354=v967367`,
    "sample@email.tst9355200",
    "user@example.com.",
    "user@localhost",
    "user@-example.com",
    "user@example..com",
    "@example.com",
    "no-at-sign.com",
  ]) {
    assert.equal(normalizeEmail(bad), null, `${bad} must be rejected`);
  }
});

test("normalizeEmail keeps real addresses and normalizes case", () => {
  assert.equal(normalizeEmail(" Anna@Example.SE "), "anna@example.se");
  for (const good of [
    "first.last@sub.domain.co.uk",
    "user+tag@gmail.com",
    "o'brien@example.com",
    "x-y@my-host.example.museum",
    "user_name@xn--bcher-kva.de",
  ]) {
    assert.equal(normalizeEmail(good), good, `${good} must be accepted`);
  }
});

// QA fixtures land on example.com; matching the reserved domain instead of a
// "qa-" prefix is what keeps a renamed fixture out of the recipient directory.
test("reserved domains cover the QA fixtures and every RFC-reserved suffix", () => {
  for (const reserved of [
    "qa-swish-1788346312621@example.com",
    "qa-align-1788349752919@example.com",
    "someone@example.net",
    "someone@example.org",
    "someone@qa.example.com",
    "someone@box.test",
    "someone@thing.invalid",
    "someone@localhost",
  ]) {
    assert.equal(isReservedEmailDomain(reserved), true, `${reserved} must be reserved`);
  }
});

// The rule must never hide a payable customer at a deliverable domain.
test("real domains that merely look reserved are not treated as reserved", () => {
  for (const real of [
    "ahlem.bnfradj@gmail.com",
    "admin@auranord.se",
    "ahlem.benfradj@esprit.tn",
    "someone@notexample.com",
    "someone@latest.com",
    "someone@contest.se",
    "someone@example.se",
    "someone@testing.com",
  ]) {
    assert.equal(isReservedEmailDomain(real), false, `${real} must stay a real recipient`);
  }
});
