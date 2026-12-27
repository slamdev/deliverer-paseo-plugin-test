import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

// The properties of each calendar entry, as they stand after unfolding, sorted because their order is free.
function entries(text) {
  const unfolded = text.replaceAll("\r\n ", "");
  return [...unfolded.matchAll(/BEGIN:VEVENT\r\n(.*?)END:VEVENT\r\n/gs)].map(([, body]) =>
    body.split("\r\n").slice(0, -1).sort(),
  );
}

function property(entry, name) {
  return entry.find((line) => line.startsWith(`${name}:`) || line.startsWith(`${name};`)).replace(/^[^:]*:/, "");
}

test("export writes the plant to a calendar file and says so", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const { status, stdout, stderr } = plantCare("2026-05-01", "export", "plants.ics");
  assert.equal(stderr, "");
  assert.equal(status, 0);
  assert.equal(stdout, "Wrote 1 plant to plants.ics\n");
  const [entry] = entries(read("plants.ics"));
  assert.deepEqual(entry.filter((line) => !line.startsWith("UID:")), [
    "DTSTAMP:20260501T000000Z",
    "DTSTART;VALUE=DATE:20260501",
    "RRULE:FREQ=DAILY;INTERVAL=7",
    "SUMMARY:Water Monstera",
    "TRANSP:TRANSPARENT",
  ]);
});

test("each plant has an entry that starts on the date the list shows, in the order of the list", () => {
  plantCare("2026-04-01", "add", "Monstera", "7");
  plantCare("2026-04-01", "add", "Cactus", "30");
  plantCare("2026-04-01", "add", "Fern", "3");
  plantCare("2026-05-01", "water", "Cactus");
  plantCare("2026-04-01", "water", "Fern");
  assert.equal(
    plantCare("2026-05-02", "list").stdout,
    "2026-05-02  Monstera\n2026-05-31  Cactus\n2026-04-04  Fern\n",
  );
  assert.equal(plantCare("2026-05-02", "export", "plants.ics").stdout, "Wrote 3 plants to plants.ics\n");
  assert.deepEqual(
    entries(read("plants.ics")).map((entry) =>
      ["SUMMARY", "DTSTART", "RRULE"].map((name) => property(entry, name)),
    ),
    [
      ["Water Monstera", "20260502", "FREQ=DAILY;INTERVAL=7"],
      ["Water Cactus", "20260531", "FREQ=DAILY;INTERVAL=30"],
      ["Water Fern", "20260404", "FREQ=DAILY;INTERVAL=3"],
    ],
  );
});

test("the calendar file names plant-care, has no method and ends every line in CRLF", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "export", "plants.ics");
  const text = read("plants.ics");
  assert.match(text, /^BEGIN:VCALENDAR\r\n/);
  assert.match(text, /\r\nVERSION:2\.0\r\n/);
  assert.match(text, /\r\nPRODID:.*plant-care.*\r\n/);
  assert.doesNotMatch(text, /METHOD/);
  assert.match(text, /\r\nEND:VCALENDAR\r\n$/);
  assert.doesNotMatch(text.replaceAll("\r\n", ""), /[\r\n]/);
});

test("the UID is a plant's own and stays after a watering and a changed interval", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "add", "Cactus", "30");
  const uids = () => {
    plantCare("2026-05-03", "export", "plants.ics");
    return entries(read("plants.ics")).map((entry) => property(entry, "UID"));
  };
  const [monstera, cactus] = uids();
  assert.match(monstera, /^[A-Za-z0-9-]+$/);
  assert.notEqual(monstera, cactus);
  plantCare("2026-05-02", "water", "Monstera");
  // No command changes an interval, so the plants file is edited as a user would.
  writeFileSync(path.join(folder, "plants.json"), read("plants.json").replace('"interval": 7', '"interval": 9'));
  assert.deepEqual(uids(), [monstera, cactus]);
});

test("export takes a path with a folder, overwrites a file and leaves the plants as they are", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const plants = read("plants.json");
  mkdirSync(path.join(folder, "calendars"));
  writeFileSync(path.join(folder, "calendars", "plants.ics"), "old");
  const { stdout, stderr } = plantCare("2026-05-01", "export", "calendars/plants.ics");
  assert.equal(stdout, "Wrote 1 plant to calendars/plants.ics\n");
  assert.equal(stderr, "");
  const first = read("calendars/plants.ics");
  assert.match(first, /^BEGIN:VCALENDAR\r\n/);
  plantCare("2026-05-01", "export", "calendars/plants.ics");
  assert.equal(read("calendars/plants.ics"), first);
  assert.equal(read("plants.json"), plants);
});

test("export without a file or with more than one word shows all commands and writes nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  for (const words of [[], ["one.ics", "two.ics"], ["one.ics", ""]]) {
    const { status, stdout, stderr } = plantCare("2026-05-01", "export", ...words);
    assert.equal(status, 1);
    assert.equal(stdout, "");
    assert.match(stderr, /^plant-care add [\s\S]*\nplant-care export <file> /);
  }
  assert.deepEqual(readdirSync(folder), ["plants.json"]);
});

function addAndExportSummaries(...names) {
  for (const name of names) plantCare("2026-05-01", "add", name, "7");
  plantCare("2026-05-01", "export", "plants.ics");
  return entries(read("plants.ics")).map((entry) => property(entry, "SUMMARY"));
}

test("a title escapes backslash, semicolon, comma and line break, but no colon", () => {
  assert.deepEqual(addAndExportSummaries("a,b;c\\d: e", "one\ntwo", "three\r\nfour", "five\rsix"), [
    "Water a\\,b\\;c\\\\d: e",
    "Water one\\ntwo",
    "Water three\\nfour",
    "Water five\\nsix",
  ]);
});

test("a title keeps a tab and leaves out other control characters", () => {
  // A NUL cannot be typed as an argument, so these are the other ends of the forbidden ranges.
  assert.deepEqual(addAndExportSummaries("a\tb\u0001c\u000bd\u001fe\u007ff"), ["Water a\tbcdef"]);
});

test("long lines are folded at 75 octets without splitting a character", () => {
  const name = `Zimmerpflanze Äöü ${"é".repeat(60)} ${"🌿".repeat(40)}`;
  assert.deepEqual(addAndExportSummaries(name), [`Water ${name}`]);
  const bytes = readFileSync(path.join(folder, "plants.ics"));
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let start = 0;
  for (let end = bytes.indexOf("\r\n"); end !== -1; end = bytes.indexOf("\r\n", start)) {
    assert.ok(end - start <= 75, `a line of ${end - start} octets`);
    decoder.decode(bytes.subarray(start, end)); // throws on a line that holds only part of a character
    start = end + 2;
  }
  assert.equal(start, bytes.length);
});

// Runs an export that has to fail: nothing on standard output, exit code 1.
function refused(...args) {
  const { status, stdout, stderr } = plantCare("2026-05-01", "export", ...args);
  assert.equal(status, 1);
  assert.equal(stdout, "");
  return stderr;
}

test("a file name that does not end in .ics is refused and an earlier file stays", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  writeFileSync(path.join(folder, "plants.txt"), "old");
  for (const name of ["plants.txt", "plants", "plants.ics.bak", "plantsics"]) {
    assert.equal(refused(name), "The file name must end in .ics\n");
  }
  assert.equal(read("plants.txt"), "old");
  assert.deepEqual(readdirSync(folder).sort(), ["plants.json", "plants.txt"]);
});

test(".ics in capitals is accepted", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  assert.equal(plantCare("2026-05-01", "export", "plants.ICS").stdout, "Wrote 1 plant to plants.ICS\n");
  assert.match(read("plants.ICS"), /^BEGIN:VCALENDAR\r\n/);
});

test("an export without plants is refused and an earlier calendar file stays", () => {
  writeFileSync(path.join(folder, "plants.ics"), "old");
  assert.equal(refused("plants.ics"), "There are no plants\n"); // no plants file
  writeFileSync(path.join(folder, "plants.json"), "[]\n");
  assert.equal(refused("plants.ics"), "There are no plants\n");
  assert.equal(read("plants.ics"), "old");
  assert.deepEqual(readdirSync(folder).sort(), ["plants.ics", "plants.json"]);
});

test("a folder that does not exist is named and not created", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  assert.equal(refused("calendars/plants.ics"), "Cannot write calendars/plants.ics: the folder does not exist\n");
  assert.deepEqual(readdirSync(folder), ["plants.json"]);
});

test("any other reason the file cannot be written is given", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  mkdirSync(path.join(folder, "plants.ics"));
  assert.match(refused("plants.ics"), /^Cannot write plants\.ics: /);
  assert.deepEqual(readdirSync(path.join(folder, "plants.ics")), []);
});

test("where two errors apply, the command is checked first, then the plants, then the writing", () => {
  assert.match(refused("plants.txt", "more"), /^plant-care add /); // too many words and a wrong ending
  assert.equal(refused("plants.txt"), "The file name must end in .ics\n"); // wrong ending and no plants
  assert.equal(refused("calendars/plants.ics"), "There are no plants\n"); // no plants and no folder
  assert.deepEqual(readdirSync(folder), []);
});
