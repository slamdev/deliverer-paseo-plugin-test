import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, test } from "node:test";

const cli = path.resolve(import.meta.dirname, "../src/cli.js");
let folder;
let server;

const env = () => ({ ...process.env, PLANT_CARE_FILE: path.join(folder, "plants.json"), PLANT_CARE_TODAY: "2026-05-01" });
const plantCare = (...args) => spawnSync(process.execPath, [cli, ...args], { env: env(), encoding: "utf8" });

async function serve() {
  server = spawn(process.execPath, [cli, "serve", "0"], { env: env() });
  const [line] = await once(server.stdout, "data");
  return String(line).trim();
}

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "plant-care-"));
});

afterEach(() => {
  server?.kill();
  rmSync(folder, { recursive: true, force: true });
});

test("the web page shows each plant with the date it needs water next", async () => {
  plantCare("add", "Monstera", "7");
  plantCare("water", "Monstera");
  const page = await (await fetch(await serve())).text();
  assert.match(page, /Monstera<\/a>: 2026-05-08/);
});

test("a plant's photo is served", async () => {
  mkdirSync(path.join(folder, "photos"));
  writeFileSync(path.join(folder, "photos/Monstera.jpg"), "a photo");
  const response = await fetch(`${await serve()}photos/Monstera.jpg`);
  assert.equal(response.headers.get("content-type"), "image/jpeg");
  assert.equal(await response.text(), "a photo");
});

test("a plant's page shows its note", async () => {
  plantCare("add", "Monstera", "7");
  plantCare("note", "Monstera", "Turn it every week");
  const page = await (await fetch(`${await serve()}plants/Monstera`)).text();
  assert.match(page, /<h1>Monstera<\/h1>/);
  assert.match(page, /Turn it every week/);
});

test("a plant without a note says so", async () => {
  plantCare("add", "Monstera", "7");
  assert.match(await (await fetch(`${await serve()}plants/Monstera`)).text(), /No note yet/);
});

test("an unknown address is not found", async () => {
  assert.equal((await fetch(`${await serve()}nothing`)).status, 404);
});

test("the page of an unknown plant is not found, and the server goes on", async () => {
  plantCare("add", "Monstera", "7");
  const address = await serve();
  for (const unknown of ["plants/Ficus", "plants/", "plants/Monstera?x=1"]) {
    const response = await fetch(`${address}${unknown}`);
    assert.equal(response.status, 404, unknown);
    assert.equal(await response.text(), "Not found\n", unknown);
  }
  assert.equal((await fetch(`${address}plants/Monstera`)).status, 200);
});

test("a note with HTML characters is shown as typed", async () => {
  plantCare("add", "Monstera", "7");
  plantCare("note", "Monstera", `Use <diluted> feed & say "hi" to 'it'`);
  const page = await (await fetch(`${await serve()}plants/Monstera`)).text();
  assert.ok(page.includes("Use &lt;diluted&gt; feed &amp; say &quot;hi&quot; to &#39;it&#39;</p>"), page);
});

test("line breaks and repeated spaces in a note are shown as typed", async () => {
  plantCare("add", "Monstera", "7");
  plantCare("note", "Monstera", "Turn it:\n  every   week");
  const page = await (await fetch(`${await serve()}plants/Monstera`)).text();
  assert.match(page, /<p style="[^"]*white-space: pre-wrap[^"]*">Turn it:\n  every   week<\/p>/);
});

test("a very long word in a note wraps", async () => {
  plantCare("add", "Monstera", "7");
  plantCare("note", "Monstera", "a".repeat(200));
  const page = await (await fetch(`${await serve()}plants/Monstera`)).text();
  assert.match(page, /<p style="[^"]*overflow-wrap: anywhere[^"]*">a{200}<\/p>/);
});
