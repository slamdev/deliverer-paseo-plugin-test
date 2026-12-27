import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { request } from "node:http";
import { createServer as createNetServer } from "node:net";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

async function serve(today, limits = "") {
  const command = `${limits}exec "$0" "$1" serve 0`;
  server = spawn("sh", ["-c", command, process.execPath, cli], { env: envOn(today) });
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
  plantCare("2026-05-01", "note", "Monstera", "<script>alert(1)</script>");
  const address = await serve("2026-05-01");
  assert.match(await (await fetch(address)).text(), /<em>&lt;script&gt;alert\(1\)&lt;\/script&gt;<\/em>/);
  assert.match(String(plantCare("2026-05-01", "list").stdout), /\(<script>alert\(1\)<\/script>\)/);
});

const plantsFile = () => readFileSync(path.join(folder, "plants.json"), "utf8");

const post = (address, fields, headers) =>
  fetch(`${address}/notes`, { method: "POST", body: new URLSearchParams(fields), headers, redirect: "manual" });

test("a note request that can't be done is refused, and the server goes on", async () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const before = plantsFile();
  const address = await serve("2026-05-01");
  const requests = {
    "no body": {},
    "no text": { body: new URLSearchParams({ plant: "Monstera" }) },
    "no plant": { body: new URLSearchParams({ text: "Look for pests" }) },
    "an unknown plant": { body: new URLSearchParams({ plant: "Ficus", text: "Look for pests" }) },
  };
  for (const [what, request] of Object.entries(requests)) {
    const answer = await fetch(`${address}/notes`, { method: "POST", ...request });
    assert.equal(answer.status, 400, what);
    assert.match(await answer.text(), /^.{1,80}\n$/, what);
  }
  assert.equal(plantsFile(), before);
  assert.equal((await fetch(address)).status, 200);
});

test("a note request is answered with 500 when the plants can't be read", async () => {
  writeFileSync(path.join(folder, "plants.json"), "not JSON");
  const address = await serve("2026-05-01");
  assert.equal((await post(address, { plant: "Monstera", text: "Look for pests" })).status, 500);
  assert.equal((await post(address, { plant: "Monstera", text: "Look for pests" })).status, 500);
  assert.equal(plantsFile(), "not JSON");
});

test("a note request is answered with 500 when the plants can't be written, and the server goes on", async () => {
  for (let number = 1; number <= 20; number++) plantCare("2026-05-01", "add", `Plant ${number}`, "7");
  const before = plantsFile();
  // No file may grow beyond a block or two, which is less than these plants need.
  const address = await serve("2026-05-01", "ulimit -f 1; ");
  assert.equal((await post(address, { plant: "Plant 1", text: "Look for pests" })).status, 500);
  // The failed write may have damaged the file.
  writeFileSync(path.join(folder, "plants.json"), before);
  assert.equal((await fetch(address)).status, 200);
});

test("an unexpected error is answered without details and goes to the server's stderr", async (t) => {
  // A socket can't be opened as a file, and the error of node:fs names its full path.
  const file = path.join(folder, "plants.json");
  const socket = createNetServer().listen(file);
  t.after(() => socket.close());
  await once(socket, "listening");
  const address = await serve("2026-05-01");
  let stderr = "";
  server.stderr.on("data", (chunk) => (stderr += chunk));
  const answer = await post(address, { plant: "Monstera", text: "Look for pests" });
  assert.equal(answer.status, 500);
  assert.equal(await answer.text(), "Something went wrong\n");
  server.kill();
  await once(server, "close");
  assert.equal(stderr.split(`open '${file}'`).length - 1, 1, stderr);
});

test("a note request that is too large is refused with 413", async () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const before = plantsFile();
  const address = await serve("2026-05-01");
  assert.equal((await post(address, { plant: "Monstera", text: "a".repeat(20_000) })).status, 413);
  assert.equal((await post(address, { plant: "Monstera", text: "a".repeat(5_000_000) })).status, 413);
  assert.equal(plantsFile(), before);
});

test("a long name and a text that is somewhat too long fit into a note request", async () => {
  const name = "Große Glücksfeder 🌿 ".repeat(5).trim();
  plantCare("2026-05-01", "add", name, "7");
  const address = await serve("2026-05-01");
  assert.equal((await post(address, { plant: name, text: "🌵".repeat(400) })).status, 303);
});

test("a note from another website's page is refused", async () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const before = plantsFile();
  const address = await serve("2026-05-01");
  const { hostname, port } = new URL(address);
  const note = { plant: "Monstera", text: "Look for pests" };
  const foreign = ["http://evil.example", `http://evil.example:${port}`, `http://${hostname}:1`, "null"];
  for (const origin of foreign) {
    assert.equal((await post(address, note, { origin })).status, 403, origin);
  }
  assert.equal(plantsFile(), before);
  assert.equal((await post(address, note, { origin: address })).status, 303);
  assert.equal((await post(address, note)).status, 303);
});

test("a note is taken when the host is written in capitals", async () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const address = await serve("2026-05-01");
  const { host, port } = new URL(address);
  const headers = { host: host.toUpperCase(), origin: address };
  const sent = request({ port, path: "/notes", method: "POST", headers });
  sent.end("plant=Monstera&text=Hello");
  const [answer] = await once(sent, "response");
  answer.resume();
  assert.equal(answer.statusCode, 303);
});

test("an empty note is refused on the web page, and the old one stays", async () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "note", "Monstera", "Look for pests");
  const address = await serve("2026-05-01");
  assert.equal((await post(address, { plant: "Monstera", text: "  " })).status, 400);
  const page = await (await fetch(address)).text();
  assert.match(page, /<em>Look for pests<\/em>/);
  assert.match(page, /<input name="text"[^>]* required>/);
});
