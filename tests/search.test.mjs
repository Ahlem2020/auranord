import assert from "node:assert/strict";
import test from "node:test";

const { matchesQuery } = await import(
  new URL("../dist/testlib/search.js", import.meta.url).href
);

test("an empty or blank query keeps every row", () => {
  assert.equal(matchesQuery("", "Anna Lind", "anna@example.se"), true);
  assert.equal(matchesQuery("   ", "Anna Lind", "anna@example.se"), true);
});

test("matching is case-insensitive in both directions and trims the query", () => {
  assert.equal(matchesQuery("anna", "Anna Lind"), true);
  assert.equal(matchesQuery("ANNA", "anna lind"), true);
  assert.equal(matchesQuery("  Lind  ", "Anna Lind"), true);
});

test("any field can match, and a miss is a miss", () => {
  assert.equal(matchesQuery("example.se", "Anna Lind", "anna@example.se"), true);
  assert.equal(matchesQuery("welcome", "Anna Lind", "anna@example.se", "Welcome to Aura Nord"), true);
  assert.equal(matchesQuery("bertil", "Anna Lind", "anna@example.se"), false);
});

test("missing names do not throw — guest buyers have none", () => {
  assert.equal(matchesQuery("anna", null, "anna@example.se"), true);
  assert.equal(matchesQuery("anna", undefined, "bertil@example.se"), false);
  assert.equal(matchesQuery("anna"), false);
});
