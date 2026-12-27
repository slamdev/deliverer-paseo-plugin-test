import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, test } from "node:test";

let folder;

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "plant-care-"));
});

afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

function plantCare(today, ...args) {
  const cli = path.resolve(import.meta.dirname, "../src/cli.js");
  const env = { ...process.env, PLANT_CARE_FILE: path.join(folder, "plants.json"), PLANT_CARE_TODAY: today };
  return spawnSync(process.execPath, [cli, ...args], { cwd: folder, env, encoding: "utf8" });
}

test("a plant that was never watered is due", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  assert.equal(plantCare("2026-05-01", "due").stdout, "Monstera\n");
});

test("a watered plant is due again after its interval", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  assert.equal(plantCare("2026-05-07", "due").stdout, "");
  assert.equal(plantCare("2026-05-08", "due").stdout, "Monstera\n");
});

test("the list shows when each plant needs water next", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "water", "Cactus");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-02  Monstera\n2026-05-31  Cactus\n");
});

test("a second plant of the same name is refused", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const { status, stderr } = plantCare("2026-05-01", "add", "Monstera", "3");
  assert.equal(status, 1);
  assert.equal(stderr, "Monstera is there already\n");
});

test("watering an unknown plant is refused", () => {
  const { status, stderr } = plantCare("2026-05-01", "water", "Ficus");
  assert.equal(status, 1);
  assert.equal(stderr, "There is no Ficus\n");
});

function read(name) {
  return readFileSync(path.join(folder, name), "utf8");
}

// The calendar file's entries as a calendar app reads them: long lines unfolded, one object per VEVENT.
function entries(name) {
  const text = read(name).replaceAll("\r\n ", "");
  return [...text.matchAll(/BEGIN:VEVENT\r\n(.*?)END:VEVENT\r\n/gs)].map(([, body]) =>
    Object.fromEntries(
      body
        .split("\r\n")
        .filter(Boolean)
        .map((line) => [line.slice(0, line.indexOf(":")), line.slice(line.indexOf(":") + 1)]),
    ),
  );
}

test("export writes a calendar file with an all-day entry for a plant", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const { status, stdout } = plantCare("2026-05-02", "export", "plants.ics");
  assert.equal(status, 0);
  assert.equal(stdout, "Wrote 1 plant to plants.ics\n");
  const [{ UID, ...entry }] = entries("plants.ics");
  assert.ok(UID);
  assert.deepEqual(entry, {
    DTSTAMP: "20260502T000000Z",
    "DTSTART;VALUE=DATE": "20260502",
    RRULE: "FREQ=DAILY;INTERVAL=7",
    SUMMARY: "Water Monstera",
    TRANSP: "TRANSPARENT",
  });
  const lines = read("plants.ics").split("\r\n");
  assert.equal(lines[0], "BEGIN:VCALENDAR");
  assert.ok(lines.includes("VERSION:2.0"));
  assert.ok(lines.some((line) => line.startsWith("PRODID:")));
  assert.ok(!lines.some((line) => line.startsWith("METHOD")));
  assert.deepEqual(lines.slice(-2), ["END:VCALENDAR", ""]);
});

test("each plant's entry starts on the date that list shows, in the order of the plants", () => {
  plantCare("2026-04-01", "add", "Monstera", "7");
  plantCare("2026-04-01", "add", "Cactus", "30");
  plantCare("2026-04-01", "add", "Fern", "3");
  plantCare("2026-04-01", "water", "Monstera");
  plantCare("2026-05-01", "water", "Cactus");
  assert.equal(
    plantCare("2026-05-02", "list").stdout,
    "2026-04-08  Monstera\n2026-05-31  Cactus\n2026-05-02  Fern\n",
  );
  assert.equal(plantCare("2026-05-02", "export", "plants.ics").stdout, "Wrote 3 plants to plants.ics\n");
  assert.deepEqual(
    entries("plants.ics").map((entry) => [entry.SUMMARY, entry["DTSTART;VALUE=DATE"], entry.RRULE]),
    [
      ["Water Monstera", "20260408", "FREQ=DAILY;INTERVAL=7"],
      ["Water Cactus", "20260531", "FREQ=DAILY;INTERVAL=30"],
      ["Water Fern", "20260502", "FREQ=DAILY;INTERVAL=3"],
    ],
  );
});

test("export without a file name shows the usage text", () => {
  const { status, stderr } = plantCare("2026-05-01", "export");
  assert.equal(status, 1);
  assert.match(stderr, /^plant-care export <file> /m);
});

test("a calendar file's name that does not end in .ics is refused and nothing is written", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const before = read("plants.json");
  for (const name of ["plants.json", "plants.ics.txt", "ics"]) {
    const { status, stderr, stdout } = plantCare("2026-05-01", "export", name);
    assert.equal(status, 1);
    assert.equal(stderr, "The calendar file's name has to end in .ics\n");
    assert.equal(stdout, "");
  }
  assert.equal(read("plants.json"), before);
  assert.deepEqual(readdirSync(folder), ["plants.json"]);
});

test("a calendar file's name may end in .ICS, and an existing file is replaced", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  writeFileSync(path.join(folder, "Plants.ICS"), "old\n");
  const before = read("plants.json");
  const { status, stdout } = plantCare("2026-05-01", "export", "./Plants.ICS");
  assert.equal(status, 0);
  assert.equal(stdout, "Wrote 1 plant to ./Plants.ICS\n");
  assert.ok(read("Plants.ICS").startsWith("BEGIN:VCALENDAR\r\n"));
  assert.equal(read("plants.json"), before);
});

test("an entry's identifier stays through a watering and a new interval, and does not show the name", () => {
  const names = ["Monstera", "monstera", "Zimmerpflanze 🌿 ".repeat(20)];
  for (const name of names) plantCare("2026-05-01", "add", name, "7");
  plantCare("2026-05-01", "export", "plants.ics");
  const uids = entries("plants.ics").map((entry) => entry.UID);
  assert.equal(new Set(uids).size, names.length);
  for (const uid of uids) {
    assert.match(uid, /^[A-Za-z0-9-]{1,254}$/);
    assert.doesNotMatch(uid, /monstera|zimmerpflanze/i);
  }

  plantCare("2026-05-03", "water", "Monstera");
  const plants = JSON.parse(read("plants.json"));
  plants[1].interval = 12;
  writeFileSync(path.join(folder, "plants.json"), JSON.stringify(plants));
  plantCare("2026-05-04", "export", "plants.ics");
  assert.deepEqual(entries("plants.ics").map((entry) => entry.UID), uids);
});

test("after a change by hand, the next file holds only what plants.json says", () => {
  for (const name of ["Monstera", "Cactus", "Fern"]) plantCare("2026-05-01", "add", name, "7");
  plantCare("2026-05-01", "export", "plants.ics");
  const [monstera, cactus] = JSON.parse(read("plants.json"));
  const changed = [
    { ...monstera, interval: 4 },
    { ...cactus, name: "Aloe" },
  ];
  writeFileSync(path.join(folder, "plants.json"), JSON.stringify(changed));
  plantCare("2026-05-02", "export", "plants.ics");
  assert.deepEqual(
    entries("plants.ics").map((entry) => [entry.SUMMARY, entry.RRULE]),
    [
      ["Water Monstera", "FREQ=DAILY;INTERVAL=4"],
      ["Water Aloe", "FREQ=DAILY;INTERVAL=7"],
    ],
  );
  assert.doesNotMatch(read("plants.ics"), /Cactus|Fern/);
});

test("special characters in a plant's name are escaped in the title", () => {
  plantCare("2026-05-01", "add", "Back\\slash; semi, comma: colon\ttab", "7");
  plantCare("2026-05-01", "add", "two\nlines\r\nand\rmore\u0001\u007f", "7");
  plantCare("2026-05-01", "export", "plants.ics");
  assert.deepEqual(
    entries("plants.ics").map((entry) => entry.SUMMARY),
    ["Water Back\\\\slash\\; semi\\, comma: colon\ttab", "Water two\\nlines\\nand\\nmore"],
  );
});

test("long lines are folded at 75 octets without splitting a character", () => {
  const names = ["Ünïcödé 🌵 Kaktus ".repeat(12), "a".repeat(200), "🌿".repeat(60), "é".repeat(100)];
  for (const name of names) plantCare("2026-05-01", "add", name, "7");
  plantCare("2026-05-01", "export", "plants.ics");
  const bytes = readFileSync(path.join(folder, "plants.ics"));
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const lines = bytes.toString("latin1").split("\r\n");
  assert.equal(lines.pop(), "");
  for (const line of lines) {
    assert.ok(line.length <= 75, `${line.length} octets`);
    assert.doesNotMatch(line, /[\r\n]/);
    decoder.decode(Buffer.from(line, "latin1"));
  }
  assert.deepEqual(
    entries("plants.ics").map((entry) => entry.SUMMARY),
    names.map((name) => `Water ${name}`),
  );
});
