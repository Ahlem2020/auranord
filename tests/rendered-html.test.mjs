import assert from "node:assert/strict";
import { readFile, readdir, stat } from "node:fs/promises";
import test from "node:test";

const projectFile = (path) => new URL(`../${path}`, import.meta.url);

test("build packages a Cloudflare Worker and Sites database metadata", async () => {
  const worker = await stat(projectFile("dist/server/index.js"));
  assert.ok(worker.isFile());
  assert.ok(worker.size > 1_000, "Worker entry should not be empty");

  const wrangler = JSON.parse(
    await readFile(projectFile("dist/server/wrangler.json"), "utf8"),
  );
  assert.equal(wrangler.main, "index.js");
  assert.ok(
    wrangler.d1_databases?.some((database) => database.binding === "DB"),
    "built Worker must retain the DB binding",
  );
  assert.equal(
    wrangler.assets?.binding,
    "ASSETS",
    "built Worker must expose static assets to the image optimizer",
  );
  assert.equal(
    wrangler.images?.binding,
    "IMAGES",
    "built Worker must retain the Cloudflare Images binding",
  );

  const hosting = JSON.parse(
    await readFile(projectFile("dist/.openai/hosting.json"), "utf8"),
  );
  assert.equal(hosting.d1, "DB");
  assert.equal(hosting.r2, null);

  const migrations = await readdir(projectFile("dist/.openai/drizzle"));
  const source = await readdir(projectFile("drizzle"));
  const sql = (files) => files.filter((file) => file.endsWith(".sql")).sort();
  assert.deepEqual(
    sql(migrations),
    sql(source),
    "every drizzle migration must ship with the built Worker",
  );
  assert.ok(sql(migrations).length > 0, "expected at least one migration");
});
