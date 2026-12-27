import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
  return spawnSync(process.execPath, [cli, ...args], { env, encoding: "utf8" });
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

function inFolder(name) {
  return path.join(folder, name);
}

// The calendar file as an app reads it: folded lines joined again, one list of content lines per entry.
function entries(name) {
  const lines = readFileSync(inFolder(name), "utf8").replaceAll("\r\n ", "").split("\r\n");
  const found = [];
  let entry;
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") entry = [];
    else if (line === "END:VEVENT") found.push(entry);
    else entry?.push(line);
    if (line === "END:VEVENT") entry = undefined;
  }
  return found;
}

function property(entry, name) {
  const line = entry.find((line) => line.startsWith(`${name}:`));
  return line?.slice(name.length + 1);
}

test("a watered plant gives one entry that starts on its next watering and repeats", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  const { status, stdout, stderr } = plantCare("2026-05-03", "export", inFolder("plants.ics"));
  assert.deepEqual([status, stdout, stderr], [0, "", ""]);
  assert.deepEqual(entries("plants.ics").map((entry) => entry.toSorted()), [
    [
      "DTSTAMP:20260503T000000Z",
      "DTSTART;VALUE=DATE:20260508",
      "RRULE:FREQ=DAILY;INTERVAL=7",
      "SUMMARY:Water Monstera",
      "TRANSP:TRANSPARENT",
      // printf %s Monstera | sha256sum
      "UID:de87db879015ab377b5793fb4777b20b1cc2457c7b25d9fa8e98cdebc11091c0@plant-care",
    ],
  ]);
});

test("the calendar file has a header and a footer, and every line ends in CRLF", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "export", inFolder("plants.ics"));
  const bytes = readFileSync(inFolder("plants.ics"));
  const text = bytes.toString("utf8");
  assert.ok(text.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//plant-care//EN\r\nBEGIN:VEVENT\r\n"));
  assert.ok(text.endsWith("END:VEVENT\r\nEND:VCALENDAR\r\n"));
  assert.ok(!text.includes("METHOD"));
  assert.doesNotMatch(text, /(?<!\r)\n|\r(?!\n)/);
});

test("names come back exactly from lines of at most 75 octets", () => {
  const names = ["Basil, sweet; the \\ one", `Fig ${"ü🌿€".repeat(30)}`, "x".repeat(200)];
  for (const name of names) plantCare("2026-05-01", "add", name, "7");
  plantCare("2026-05-01", "export", inFolder("plants.ics"));
  const bytes = readFileSync(inFolder("plants.ics"));
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let start = 0;
  for (let end = bytes.indexOf("\r\n"); end !== -1; end = bytes.indexOf("\r\n", start)) {
    assert.ok(end - start <= 75, `a line of ${end - start} octets`);
    decoder.decode(bytes.subarray(start, end)); // throws if a fold falls inside a character
    start = end + 2;
  }
  const titles = entries("plants.ics").map((entry) => property(entry, "SUMMARY").replace(/\\([\\;,])/g, "$1"));
  assert.deepEqual(titles, names.map((name) => `Water ${name}`));
  assert.match(bytes.toString("utf8"), /SUMMARY:Water Basil\\, sweet\\; the \\\\ one\r\n/);
});

test("a calendar file whose name does not end in .ics is refused", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const stored = readFileSync(inFolder("plants.json"), "utf8");
  for (const name of ["plants.json", "plants.ICS", "plants"]) {
    const { status, stdout, stderr } = plantCare("2026-05-01", "export", inFolder(name));
    assert.deepEqual([status, stdout, stderr], [1, "", "The calendar file's name has to end in .ics\n"]);
  }
  assert.equal(readFileSync(inFolder("plants.json"), "utf8"), stored);
  assert.ok(!existsSync(inFolder("plants.ICS")) && !existsSync(inFolder("plants")));
});

test("with no plants there is an error, and an earlier calendar file stays", () => {
  writeFileSync(inFolder("plants.ics"), "earlier");
  const refused = () => {
    const { status, stdout, stderr } = plantCare("2026-05-01", "export", inFolder("plants.ics"));
    assert.deepEqual([status, stdout, stderr], [1, "", "There are no plants\n"]);
    assert.equal(readFileSync(inFolder("plants.ics"), "utf8"), "earlier");
  };
  refused(); // no stored file
  assert.ok(!existsSync(inFolder("plants.json")));
  writeFileSync(inFolder("plants.json"), "[]\n");
  refused(); // an empty list
});

test("the ending of the name is checked before the plants", () => {
  const { stderr } = plantCare("2026-05-01", "export", inFolder("plants.txt"));
  assert.equal(stderr, "The calendar file's name has to end in .ics\n");
});

test("a missed watering starts on its past date, a plant never watered starts today", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "water", "Monstera");
  plantCare("2026-06-15", "export", inFolder("plants.ics"));
  const starts = entries("plants.ics").map((entry) => [property(entry, "SUMMARY"), property(entry, "DTSTART;VALUE=DATE")]);
  assert.deepEqual(starts, [
    ["Water Monstera", "20260508"],
    ["Water Cactus", "20260615"],
  ]);
});

test("a plant keeps its identifier while its start and repetition change", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "export", inFolder("plants.ics"));
  const before = entries("plants.ics");

  const plants = JSON.parse(readFileSync(inFolder("plants.json"), "utf8"));
  plants[0].interval = 10;
  writeFileSync(inFolder("plants.json"), JSON.stringify(plants));
  plantCare("2026-05-04", "water", "Monstera");
  plantCare("2026-05-04", "export", inFolder("plants.ics"));
  const after = entries("plants.ics");

  assert.notEqual(property(before[0], "UID"), property(before[1], "UID"));
  assert.equal(property(after[0], "UID"), property(before[0], "UID"));
  assert.equal(property(after[0], "DTSTART;VALUE=DATE"), "20260514");
  assert.equal(property(after[0], "RRULE"), "FREQ=DAILY;INTERVAL=10");
});

test("an earlier calendar file is replaced, and the plants are not changed", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const stored = readFileSync(inFolder("plants.json"), "utf8");
  writeFileSync(inFolder("plants.ics"), "earlier");
  const { status, stdout, stderr } = plantCare("2026-05-01", "export", inFolder("plants.ics"));
  assert.deepEqual([status, stdout, stderr], [0, "", ""]);
  assert.equal(entries("plants.ics").length, 1);
  assert.equal(readFileSync(inFolder("plants.json"), "utf8"), stored);
});

test("export without a path shows the usage help, which lists export", () => {
  const { status, stdout, stderr } = plantCare("2026-05-01", "export");
  assert.deepEqual([status, stdout], [1, ""]);
  assert.match(stderr, /^plant-care export <file>      write a calendar file with all plants$/m);
});

test("a calendar file in a missing folder is an error, and the folder is not created", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const { status, stdout, stderr } = plantCare("2026-05-01", "export", inFolder("missing/plants.ics"));
  assert.deepEqual([status, stdout], [1, ""]);
  assert.notEqual(stderr, "");
  assert.ok(!existsSync(inFolder("missing")));
});
