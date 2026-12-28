import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { setTimeout as pause } from "node:timers/promises";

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

async function serve(today) {
  server = spawn(process.execPath, [cli, "serve", "0"], { env: envOn(today) });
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

test("a watering that is noted on the web page is shown there", async () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const address = await serve("2026-05-01");
  const body = new URLSearchParams({ plant: "Monstera", who: "Kim" });
  const answer = await fetch(`${address}/waterings`, { method: "POST", body });
  assert.equal(answer.status, 200);
  assert.match(await answer.text(), /Monstera: 2026-05-08 <em>watered by <span style="white-space: pre-wrap">Kim<\/span><\/em>/);
});

test("who watered is shown as it was typed", async () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera", "<img src=x onerror=alert(1)>");
  const address = await serve("2026-05-01");
  const page = await (await fetch(address)).text();
  assert.match(page, /<em>watered by <span style="white-space: pre-wrap">&lt;img src=x onerror=alert\(1\)&gt;<\/span><\/em>/);
});

const water = (address, fields) =>
  fetch(`${address}/waterings`, { method: "POST", body: new URLSearchParams(fields) });

test("a watering of an unknown or missing plant is refused, and the page goes on working", async () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const address = await serve("2026-05-01");

  const unknown = await water(address, { plant: "Ficus" });
  assert.equal(unknown.status, 404);
  assert.equal(await unknown.text(), "There is no Ficus\n");

  const empty = await water(address, {});
  assert.equal(empty.status, 400);
  assert.equal(await empty.text(), "No plant was named\n");

  assert.equal((await water(address, { plant: "Monstera" })).status, 200);
});

test("a watering that cannot be saved is answered with an error, and the page goes on working", async () => {
  const file = path.join(folder, "plants.json");
  plantCare("2026-05-01", "add", "Monstera", "7");
  const plants = readFileSync(file);
  const address = await serve("2026-05-01");

  writeFileSync(file, "not JSON");
  const failed = await water(address, { plant: "Monstera" });
  assert.equal(failed.status, 500);
  assert.equal(await failed.text(), "The watering could not be saved\n");
  const [logged] = await once(server.stderr, "data");
  assert.match(String(logged), /SyntaxError.*not JSON/);

  writeFileSync(file, plants);
  assert.equal((await water(address, { plant: "Monstera" })).status, 200);
});

test("a form that is too large is refused and saves nothing, and the page goes on working", async () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const plants = readFileSync(path.join(folder, "plants.json"), "utf8");
  const address = await serve("2026-05-01");

  const large = await water(address, { plant: "Monstera", who: "x".repeat(20_000) });
  assert.equal(large.status, 413);
  assert.equal(readFileSync(path.join(folder, "plants.json"), "utf8"), plants);

  const long = await water(address, { plant: "Monstera", who: "x".repeat(9_000) });
  assert.equal(long.status, 200);
  assert.match(await long.text(), /<em>watered by <span style="white-space: pre-wrap">x{30}<\/span><\/em>/);
});

// `fetch` sets `Host` itself and gives no say over how the body is split.
async function post(address, headers, ...chunks) {
  const sent = request(`${address}/waterings`, { method: "POST", headers });
  for (const chunk of chunks.slice(0, -1)) {
    sent.write(chunk);
    await pause(100); // or the server can get both chunks as one
  }
  sent.end(chunks.at(-1));
  const [answer] = await once(sent, "response");
  answer.resume();
  return answer.statusCode;
}

test("a watering from another website is refused and saves nothing", async () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const plants = readFileSync(path.join(folder, "plants.json"), "utf8");
  const address = await serve("2026-05-01");
  const { host, port } = new URL(address);

  for (const origin of [
    "http://evil.example",
    `http://evil.example:${port}`,
    "http://localhost:1",
    "null",
    "not an origin",
    `http://evil.example@${host}`,
    `${address}/path`,
    "",
  ]) {
    assert.equal(await post(address, { origin }, "plant=Monstera"), 403, origin);
  }
  assert.equal(readFileSync(path.join(folder, "plants.json"), "utf8"), plants);
});

test("the page's own form works by whatever address the page was opened", async () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const address = await serve("2026-05-01");
  const { port } = new URL(address);

  for (const host of [`localhost:${port}`, `192.168.1.20:${port}`, `Plants.local:${port}`, "plants.local"]) {
    const origin = `http://${host.toLowerCase()}`;
    assert.equal(await post(address, { host, origin }, "plant=Monstera"), 303, host);
  }
});

test("a character that is split between two chunks arrives whole", async () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const address = await serve("2026-05-01");
  const body = Buffer.from("plant=Monstera&who=Zoë");
  const middle = body.length - 1; // between the two bytes of "ë"
  assert.equal(await post(address, {}, body.subarray(0, middle), body.subarray(middle)), 303);
  assert.match(await (await fetch(address)).text(), /<em>watered by <span style="white-space: pre-wrap">Zoë<\/span><\/em>/);
});

test("every space in the name of who watered is shown", async () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera", "a   b");
  const address = await serve("2026-05-01");
  const page = await (await fetch(address)).text();
  // The style is on the name alone, so that nothing else on the page keeps its spaces.
  assert.match(page, /<em>watered by <span style="white-space: pre-wrap">a {3}b<\/span><\/em>/);
});

test("no other website can show the page in a frame", async () => {
  const address = await serve("2026-05-01");
  assert.equal((await fetch(address)).headers.get("content-security-policy"), "frame-ancestors 'none'");
});

test("a plant with a line break in its name can be watered, the exact name going first", async () => {
  for (const name of ["Big\nFern", "Old\rIvy", "Tall\nPalm", "Tall\r\nPalm"]) plantCare("2026-05-01", "add", name, "7");
  const address = await serve("2026-05-01");

  // A browser sends every line break in a form field as CR LF.
  for (const plant of ["Big\r\nFern", "Old\r\nIvy", "Tall\r\nPalm"]) {
    assert.equal((await water(address, { plant, who: "Kim" })).status, 200, plant);
  }
  const plants = JSON.parse(readFileSync(path.join(folder, "plants.json"), "utf8"));
  const watered = plants.filter((plant) => plant.lastWatered).map((plant) => plant.name);
  assert.deepEqual(watered, ["Big\nFern", "Old\rIvy", "Tall\r\nPalm"]);
});

// What a browser sends when the button of each form is pressed: it reads every line break in the page as LF and sends
// it as CR LF.
async function forms(address) {
  const page = (await (await fetch(address)).text()).replace(/\r\n?/g, "\n");
  return [...page.matchAll(/<form [^>]*>(.*?)<\/form>/gs)].map(([, form]) =>
    [...form.matchAll(/<input type="hidden" name="([^"]*)" value="([^"]*)">/g)].map(([, field, value]) => [
      field,
      value.replaceAll("\n", "\r\n"),
    ]),
  );
}

test("the button beside a plant waters that one, however alike the line breaks in the names are", async () => {
  const names = ["a\nb", "a\r\nb", "a\rb"];
  for (const name of names) plantCare("2026-05-01", "add", name, "7");
  const address = await serve("2026-05-01");
  const watered = () =>
    JSON.parse(readFileSync(path.join(folder, "plants.json"), "utf8")).map((plant) => plant.wateredBy);

  for (const [index, fields] of (await forms(address)).entries()) {
    assert.equal((await water(address, [...fields, ["who", `Kim ${index}`]])).status, 200);
  }
  assert.deepEqual(watered(), ["Kim 0", "Kim 1", "Kim 2"]);
});

test("the text answers to a watering say that they are UTF-8", async () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const address = await serve("2026-05-01");
  const type = async (answer, status) => {
    assert.equal(answer.status, status);
    assert.equal(answer.headers.get("content-type"), "text/plain; charset=utf-8", String(status));
  };
  const send = (body, headers) => fetch(`${address}/waterings`, { method: "POST", body, headers });

  await type(await send(new URLSearchParams()), 400);
  await type(await send(new URLSearchParams({ plant: "Monstera" }), { origin: "http://evil.example" }), 403);
  await type(await water(address, { plant: "Zoë" }), 404);
  await type(await water(address, { plant: "x".repeat(20_000) }), 413);
  writeFileSync(path.join(folder, "plants.json"), "not JSON");
  await type(await water(address, { plant: "Monstera" }), 500);
});
