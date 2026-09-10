import assert from "node:assert/strict";
import test from "node:test";

const { formatDateTime, formatIsoDate, formatWallTime, toStoreInput, fromStoreInput } = await import(
  new URL("../dist/testlib/dates.js", import.meta.url).href
);

// The whole point: the same instant must render identically no matter what
// timezone the process is in, or the server pass and the browser pass of a
// client component disagree and React throws a hydration mismatch.
// 23:30 UTC in January is 00:30 the NEXT day in Stockholm, so an unpinned
// formatter running under TZ=UTC fails both the date and the time here.
test("a stored instant renders in store time regardless of process timezone", () => {
  assert.equal(formatDateTime("2026-01-15T23:30:00.000Z"), "16/01/2026, 00:30");
});

// Summer is +02:00 rather than +01:00; a fixed offset would get one of these wrong.
test("the pinned zone follows daylight saving", () => {
  assert.equal(formatDateTime("2026-07-15T23:30:00.000Z"), "16/07/2026, 01:30");
});

test("an empty timestamp renders as empty, not Invalid Date", () => {
  assert.equal(formatDateTime(""), "");
});

// The promo API stores the day the admin picked as end-of-day UTC. Reading it
// back through Date() in a browser east of UTC showed the NEXT day, so a code
// set to expire 30 Sept was displayed as 1 October.
test("a stored date-stamp shows the day that was chosen, not a re-zoned one", () => {
  assert.equal(formatIsoDate("2026-09-30T23:59:59.999Z"), "30/09/2026");
  assert.equal(formatIsoDate("2026-01-01T00:00:00.000Z"), "01/01/2026");
  assert.equal(formatIsoDate(""), "");
});

// A datetime-local value has no zone, so the label must echo it verbatim.
test("a wall-clock input is labelled exactly as typed", () => {
  assert.equal(formatWallTime("2026-09-02T13:10"), "02/09/2026, 13:10");
  assert.equal(formatWallTime("2026-09-02T00:00"), "02/09/2026, 00:00");
  assert.equal(formatWallTime(""), "");
});

// Opening a scheduled product in one place and saving it in another must not
// move the publish time. Both directions pin the store zone, so this holds.
test("a publish time round-trips through the form unchanged", () => {
  for (const iso of [
    "2026-09-02T11:00:00.000Z", // summer, store zone is UTC+2
    "2026-01-15T08:00:00.000Z", // winter, store zone is UTC+1
    "2026-12-31T23:00:00.000Z", // new year in UTC, already January in store time
  ]) {
    assert.equal(fromStoreInput(toStoreInput(iso)), iso, `${iso} did not round-trip`);
  }
});

test("store time is ahead of UTC by one hour in winter and two in summer", () => {
  assert.equal(toStoreInput("2026-01-15T08:00:00.000Z"), "2026-01-15T09:00");
  assert.equal(toStoreInput("2026-09-02T11:00:00.000Z"), "2026-09-02T13:00");
});

test("an absent or unparseable publish time stays empty rather than Invalid Date", () => {
  assert.equal(toStoreInput(undefined), "");
  assert.equal(toStoreInput("not a date"), "");
  assert.equal(fromStoreInput(""), "");
});
