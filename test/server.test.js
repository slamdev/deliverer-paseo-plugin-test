import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { request } from "node:http";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, test } from "node:test";

const cli = path.resolve(import.meta.dirname, "../src/cli.js");

let folder;
let server;

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "plant-care-"));
});

afterEach(() => {
  server?.kill();
  rmSync(folder, { recursive: true, force: true });
});

const envOn = (today) => ({
  ...process.env,
  PLANT_CARE_FILE: path.join(folder, "plants.json"),
  PLANT_CARE_PHOTOS: folder,
  PLANT_CARE_TODAY: today,
});

const plantCare = (today, ...args) => spawnSync(process.execPath, [cli, ...args], { env: envOn(today) });

async function serve(today, { writesFail = false } = {}) {
  const command = [process.execPath, cli, "serve", "0"];
  // A file size limit of 0 makes every write of the server fail, also when the tests run as root.
  if (writesFail) command.unshift("sh", "-c", `ulimit -f 0; exec "$@"`, "sh");
  server = spawn(command[0], command.slice(1), { env: envOn(today) });
  const [line] = await once(server.stdout, "data");
  return String(line).trim();
}

test("the web page shows when each plant needs water next", async () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  const address = await serve("2026-05-02");
  assert.match(await (await fetch(address)).text(), /Monstera: 2026-05-08/);
});

test("a name is shown as it was typed", async () => {
  plantCare("2026-05-01", "add", "<b>Fern</b>", "7");
  const address = await serve("2026-05-01");
  assert.match(await (await fetch(address)).text(), /&lt;b&gt;Fern&lt;\/b&gt;/);
});

test("a plant's photo is on the web page", async () => {
  writeFileSync(path.join(folder, "Monstera.jpg"), "a photo");
  const address = await serve("2026-05-01");
  assert.equal(await (await fetch(`${address}/photos/Monstera.jpg`)).text(), "a photo");
  assert.equal((await fetch(`${address}/photos/Fern.jpg`)).status, 404);
});

test("a note that is left on the web page is shown there", async () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const address = await serve("2026-05-01");
  const body = new URLSearchParams({ plant: "Monstera", text: "Look for pests" });
  const answer = await fetch(`${address}/notes`, { method: "POST", body });
  assert.equal(answer.status, 200);
  assert.match(await answer.text(), /<em>Look for pests<\/em>/);
});

test("a note is shown on the web page as it was typed", async () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "note", "Monstera", "<img src=x onerror=alert(1)>");
  const address = await serve("2026-05-01");
  assert.match(await (await fetch(address)).text(), /<em>&lt;img src=x onerror=alert\(1\)&gt;<\/em>/);
  const list = String(plantCare("2026-05-01", "list").stdout);
  assert.equal(list, "2026-05-01  Monstera (<img src=x onerror=alert(1)>)\n");
});

const post = (address, fields, options = {}) =>
  fetch(`${address}/notes`, { method: "POST", body: new URLSearchParams(fields), ...options });

test("a note on an unknown plant or without a text is refused, and the server goes on", async () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const address = await serve("2026-05-01");
  assert.equal((await post(address, { plant: "Ficus", text: "Look for pests" })).status, 400);
  assert.equal((await post(address, { plant: "Monstera" })).status, 400);
  assert.equal((await post(address, { text: "Look for pests" })).status, 400);
  assert.equal((await fetch(address)).status, 200);
});

test("a note that cannot be written gets an error answer, and the server goes on", async () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const address = await serve("2026-05-01", { writesFail: true });
  assert.equal((await post(address, { plant: "Monstera", text: "Look for pests" })).status, 500);
  assert.equal((await fetch(`${address}/nothing`)).status, 404);
});

test("an empty note is refused and the old one stays", async () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "note", "Monstera", "Look for pests");
  const address = await serve("2026-05-01");
  assert.equal((await post(address, { plant: "Monstera", text: "" })).status, 400);
  assert.equal((await post(address, { plant: "Monstera", text: " \t " })).status, 400);
  const page = await (await fetch(address)).text();
  assert.match(page, /<em>Look for pests<\/em>/);
  assert.match(page, /<input name="text"[^>]* required>/);
});

test("a request far longer than the server's memory is cut, and the server goes on", async () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  process.env.NODE_OPTIONS = "--max-old-space-size=32";
  const address = await serve("2026-05-01").finally(() => delete process.env.NODE_OPTIONS);
  const answer = await post(address, { plant: "Monstera", text: "a".repeat(64 * 1024 * 1024) });
  assert.equal(answer.status, 200);
  assert.match(await answer.text(), /<em>a{200}<\/em>/);
});

test("a form from another website is refused and changes nothing", async () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const address = await serve("2026-05-01");
  for (const origin of ["http://example.com", "http://localhost:1", "null", "not an address"]) {
    const answer = await post(address, { plant: "Monstera", text: "Buy this" }, { headers: { origin } });
    assert.equal(answer.status, 403, origin);
  }
  assert.equal(String(plantCare("2026-05-01", "list").stdout), "2026-05-01  Monstera\n");
});

test("the web page's own form is accepted", async () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const address = await serve("2026-05-01");
  const fields = { plant: "Monstera", text: "Look for pests" };
  const answer = await post(address, fields, { headers: { origin: address } });
  assert.equal(answer.status, 200);
  assert.match(await answer.text(), /<em>Look for pests<\/em>/);
});

test("control characters in a note from the web page become spaces", async () => {
  plantCare("2026-05-01", "add", "Fern", "7");
  const address = await serve("2026-05-01");
  await post(address, { plant: "Fern", text: "Pests\u001b[2J\nhere" });
  assert.equal(String(plantCare("2026-05-01", "list").stdout), "2026-05-01  Fern (Pests [2J here)\n");
  assert.equal((await post(address, { plant: "Fern", text: "\u0000\u001b" })).status, 400);
});

test("the case of the host's name makes no difference to the form", async () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const address = await serve("2026-05-01");
  // fetch sets Host itself, so this request is made with node:http.
  const headers = { origin: address, host: new URL(address).host.toUpperCase() };
  const sent = request(`${address}/notes`, { method: "POST", headers });
  sent.end("plant=Monstera&text=Look+for+pests");
  const [answer] = await once(sent, "response");
  assert.equal(answer.statusCode, 303);
});
