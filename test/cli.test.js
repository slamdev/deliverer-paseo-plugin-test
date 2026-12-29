import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

// A file in the temporary folder, as text.
function contents(name) {
  return readFileSync(path.resolve(folder, name), "utf8");
}

// The entries of a written calendar file, each as its lines without the current time.
function entries(name) {
  const text = contents(name);
  return [...text.matchAll(/BEGIN:VEVENT\r\n(.*?)END:VEVENT\r\n/gs)].map(([, lines]) =>
    lines.split("\r\n").filter((line) => line !== "" && !line.startsWith("DTSTAMP:")),
  );
}

function property(entry, name) {
  return entry.find((line) => line.startsWith(`${name}:`) || line.startsWith(`${name};`))?.replace(/^[^:]*:/, "");
}

test("the calendar file holds one repeating entry per plant, in the order of the list", () => {
  plantCare("2026-12-29", "add", "Monstera", "3");
  plantCare("2026-12-29", "add", "Cactus", "30");
  plantCare("2026-12-29", "export", "plants.ics");
  const [monstera, cactus, ...rest] = entries("plants.ics");
  assert.deepEqual(rest, []);
  assert.deepEqual(monstera.filter((line) => !line.startsWith("UID:")), [
    "DTSTART;VALUE=DATE:20261229",
    "RRULE:FREQ=DAILY;INTERVAL=3",
    "SUMMARY:Water Monstera",
    "TRANSP:TRANSPARENT",
  ]);
  assert.equal(property(cactus, "SUMMARY"), "Water Cactus");
  assert.equal(property(cactus, "RRULE"), "FREQ=DAILY;INTERVAL=30");
});

test("the calendar file is an iCalendar file with nothing but its entries", () => {
  plantCare("2026-12-29", "add", "Monstera", "3");
  const before = Math.floor(Date.now() / 1000) * 1000;
  plantCare("2026-12-29", "export", "plants.ics");
  const after = Date.now();
  const text = contents("plants.ics");
  const outside = text.replace(/BEGIN:VEVENT\r\n.*?END:VEVENT\r\n/gs, "");
  assert.equal(outside, "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//plant-care//plant-care//EN\r\nEND:VCALENDAR\r\n");
  const [, ...parts] = text.match(/^DTSTAMP:(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z\r$/m);
  const [year, month, day, hour, minute, second] = parts.map(Number);
  const stamp = Date.UTC(year, month - 1, day, hour, minute, second);
  assert.ok(stamp >= before && stamp <= after);
});

test("names with special characters arrive unharmed, on lines that all end in CRLF", () => {
  const names = ["A\\B; C, D", "Gänseblümchen 🌵", "Two\nlines", "Windows\r\nbreak"];
  for (const name of names) plantCare("2026-12-29", "add", name, "3");
  plantCare("2026-12-29", "export", "plants.ics");
  assert.deepEqual(
    entries("plants.ics").map((entry) => property(entry, "SUMMARY")),
    ["Water A\\\\B\\; C\\, D", "Water Gänseblümchen 🌵", "Water Two\\nlines", "Water Windows\\nbreak"],
  );
  const text = contents("plants.ics");
  assert.ok(text.endsWith("\r\n"));
  assert.doesNotMatch(text.replaceAll("\r\n", ""), /[\r\n]/);
});

test("an entry starts on the date the list shows", () => {
  plantCare("2026-12-17", "add", "Passed", "7");
  plantCare("2026-12-17", "water", "Passed");
  plantCare("2026-12-22", "add", "Today", "7");
  plantCare("2026-12-22", "water", "Today");
  plantCare("2026-12-27", "add", "Later", "7");
  plantCare("2026-12-27", "water", "Later");
  plantCare("2026-12-29", "add", "Never", "3");
  plantCare("2026-12-29", "export", "plants.ics");
  const starts = entries("plants.ics").map((entry) => property(entry, "DTSTART"));
  assert.deepEqual(starts, ["20261224", "20261229", "20270103", "20261229"]);
  assert.equal(
    plantCare("2026-12-29", "list").stdout,
    "2026-12-24  Passed\n2026-12-29  Today\n2027-01-03  Later\n2026-12-29  Never\n",
  );
});

// Edits the plants file, as the user does by hand.
function editPlants(edit) {
  const file = path.join(folder, "plants.json");
  writeFileSync(file, JSON.stringify(edit(JSON.parse(contents("plants.json")))));
}

test("an early or late watering moves the start in the next file", () => {
  plantCare("2026-12-20", "add", "Monstera", "7");
  plantCare("2026-12-20", "water", "Monstera");
  const start = (today) => {
    plantCare(today, "export", "plants.ics");
    return property(entries("plants.ics")[0], "DTSTART");
  };
  assert.equal(start("2026-12-21"), "20261227");
  plantCare("2026-12-24", "water", "Monstera");
  assert.equal(start("2026-12-24"), "20261231");
  plantCare("2027-01-02", "water", "Monstera");
  assert.equal(start("2027-01-02"), "20270109");
});

test("a changed interval and a removed or renamed plant show in the next file", () => {
  plantCare("2026-12-29", "add", "Monstera", "7");
  plantCare("2026-12-29", "add", "Cactus", "30");
  plantCare("2026-12-29", "add", "Ficus", "5");
  plantCare("2026-12-29", "export", "plants.ics");
  const [, , ficus] = entries("plants.ics");
  editPlants(([monstera, , old]) => [{ ...monstera, interval: 4 }, { ...old, name: "Fig" }]);
  plantCare("2026-12-29", "export", "plants.ics");
  const next = entries("plants.ics");
  assert.deepEqual(next.map((entry) => property(entry, "SUMMARY")), ["Water Monstera", "Water Fig"]);
  assert.equal(property(next[0], "RRULE"), "FREQ=DAILY;INTERVAL=4");
  assert.notEqual(property(next[1], "UID"), property(ficus, "UID"));
});

test("a plant keeps a UID of its own that doesn't show its name", () => {
  plantCare("2026-12-29", "add", "Monstera", "7");
  plantCare("2026-12-29", "add", "Cactus", "30");
  plantCare("2026-12-29", "export", "first.ics");
  plantCare("2026-12-30", "water", "Monstera");
  plantCare("2026-12-30", "export", "second.ics");
  const uids = (name) => entries(name).map((entry) => property(entry, "UID"));
  const [monstera, cactus] = uids("first.ics");
  assert.deepEqual(uids("second.ics"), [monstera, cactus]);
  assert.notEqual(monstera, cactus);
  // SHA-256 of "Monstera", from sha256sum
  assert.equal(monstera, "de87db879015ab377b5793fb4777b20b1cc2457c7b25d9fa8e98cdebc11091c0");
  assert.match(cactus, /^[0-9a-f]{64}$/);
});

test("export says which file it wrote and overwrites an existing one", () => {
  plantCare("2026-12-29", "add", "Monstera", "7");
  mkdirSync(path.join(folder, "calendars"));
  writeFileSync(path.join(folder, "plants.ics"), "old");
  const plain = plantCare("2026-12-29", "export", "plants.ics");
  assert.deepEqual([plain.status, plain.stdout, plain.stderr], [0, "Wrote plants.ics\n", ""]);
  assert.equal(entries("plants.ics").length, 1);
  const nested = plantCare("2026-12-29", "export", "./calendars/mine.ics");
  assert.equal(nested.stdout, "Wrote ./calendars/mine.ics\n");
  assert.equal(entries("calendars/mine.ics").length, 1);
});

test("export leaves the plants file unchanged", () => {
  plantCare("2026-12-29", "add", "Monstera", "7");
  const before = contents("plants.json");
  plantCare("2026-12-29", "export", "plants.ics");
  assert.equal(contents("plants.json"), before);
});

function assertRefused({ status, stdout, stderr }, message) {
  assert.deepEqual([status, stdout, stderr], [1, "", message]);
}

test("export without a file name shows the usage text, which shows export", () => {
  const { status, stderr } = plantCare("2026-12-29", "export");
  assert.equal(status, 1);
  assert.match(stderr, /^plant-care export <file> +write a calendar file/m);
});

test("a name that doesn't end in .ics is refused before the plants are looked at", () => {
  const message = "The name of the calendar file has to end in .ics\n";
  assertRefused(plantCare("2026-12-29", "export", "plants.ICS"), message);
  plantCare("2026-12-29", "add", "Monstera", "7");
  const before = contents("plants.json");
  assertRefused(plantCare("2026-12-29", "export", "plants.json"), message);
  assertRefused(plantCare("2026-12-29", "export", "plants"), message);
  assert.equal(contents("plants.json"), before);
  assert.equal(existsSync(path.join(folder, "plants")), false);
  // By the listing, as a case-insensitive file system takes plants.ics for plants.ICS.
  assert.ok(!readdirSync(folder).includes("plants.ICS"));
});

test("without plants nothing is written and an older calendar file stays", () => {
  assertRefused(plantCare("2026-12-29", "export", "new.ics"), "There are no plants\n");
  assertRefused(plantCare("2026-12-29", "export", "missing/new.ics"), "There are no plants\n");
  assert.equal(existsSync(path.join(folder, "new.ics")), false);
  writeFileSync(path.join(folder, "old.ics"), "old");
  writeFileSync(path.join(folder, "plants.json"), "[]");
  assertRefused(plantCare("2026-12-29", "export", "old.ics"), "There are no plants\n");
  assert.equal(contents("old.ics"), "old");
});

test("a file that can't be written is refused with the error's message", () => {
  plantCare("2026-12-29", "add", "Monstera", "7");
  const { status, stdout, stderr } = plantCare("2026-12-29", "export", "missing/plants.ics");
  assert.deepEqual([status, stdout], [1, ""]);
  assert.match(stderr, /^ENOENT: no such file or directory.*missing\/plants\.ics'\n$/);
  assert.equal(existsSync(path.join(folder, "missing")), false);
});
