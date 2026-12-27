import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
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

const cli = path.resolve(import.meta.dirname, "../src/cli.js");

function run(today, command, args) {
  const env = { ...process.env, PLANT_CARE_FILE: path.join(folder, "plants.json"), PLANT_CARE_TODAY: today };
  return spawnSync(command, args, { cwd: folder, env, encoding: "utf8" });
}

function plantCare(today, ...args) {
  return run(today, process.execPath, [cli, ...args]);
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

function write(name, contents) {
  writeFileSync(path.join(folder, name), contents);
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
  write("plants.ics.txt", "old\n");
  const before = read("plants.json");
  for (const name of ["plants.json", "plants.ics.txt", "ics"]) {
    const { status, stderr, stdout } = plantCare("2026-05-01", "export", name);
    assert.equal(status, 1);
    assert.equal(stderr, "The calendar file's name has to end in .ics\n");
    assert.equal(stdout, "");
  }
  assert.equal(read("plants.json"), before);
  assert.equal(read("plants.ics.txt"), "old\n");
  assert.deepEqual(readdirSync(folder).sort(), ["plants.ics.txt", "plants.json"]);
});

test("a calendar file's name may end in .ICS, and an existing file is replaced", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  write("Plants.ICS", "old\n");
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
  write("plants.json", JSON.stringify(plants));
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
  write("plants.json", JSON.stringify(changed));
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

test("export with no plants, or no plants.json, is refused", () => {
  for (const setUp of [() => {}, () => write("plants.json", "[]\n")]) {
    setUp();
    write("plants.ics", "old\n");
    const { status, stderr, stdout } = plantCare("2026-05-01", "export", "plants.ics");
    assert.equal(status, 1);
    assert.equal(stderr, "There are no plants\n");
    assert.equal(stdout, "");
    assert.equal(read("plants.ics"), "old\n");
  }
});

test("a wrong interval is refused with the name of the first such plant, and nothing is written", () => {
  for (const interval of [0, -1, 2.5, "7", null, undefined]) {
    const plants = JSON.stringify([
      { name: "Cactus", interval: 30, lastWatered: null },
      { name: "Monstera", interval, lastWatered: null },
      { name: "Fern", interval: 0, lastWatered: null },
    ]);
    write("plants.json", plants);
    write("plants.ics", "old\n");
    const { status, stderr, stdout } = plantCare("2026-05-01", "export", "plants.ics");
    assert.equal(status, 1);
    assert.equal(stderr, "Monstera: The interval is a whole number of days, at least 1\n");
    assert.equal(stdout, "");
    assert.equal(read("plants.ics"), "old\n");
    assert.equal(read("plants.json"), plants);
  }
});

test("add refuses a wrong interval without a plant's name", () => {
  const { status, stderr } = plantCare("2026-05-01", "add", "Monstera", "2.5");
  assert.equal(status, 1);
  assert.equal(stderr, "The interval is a whole number of days, at least 1\n");
});

test("a calendar file that cannot be written is refused with the reason, and no folder is created", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  mkdirSync(path.join(folder, "taken.ics"));
  for (const name of ["calendars/plants.ics", "./taken.ics"]) {
    const { status, stderr, stdout } = plantCare("2026-05-01", "export", name);
    assert.equal(status, 1);
    assert.ok(stderr.startsWith(`Cannot write ${name}: `), stderr);
    assert.match(stderr, /: [^\n]*directory[^\n]*\n$/);
    assert.equal(stdout, "");
  }
  assert.deepEqual(readdirSync(folder).sort(), ["plants.json", "taken.ics"]);
});

test("a write that fails part of the way leaves the existing calendar file as it was", () => {
  for (let number = 0; number < 10; number += 1) plantCare("2026-05-01", "add", `Plant ${number}`, "7");
  write("plants.ics", "old\n");
  // A limit on the size of files stands in for a full disk.
  const limited = 'ulimit -f 1; exec "$0" "$@"';
  const { status, stderr } = run("2026-05-01", "sh", ["-c", limited, process.execPath, cli, "export", "plants.ics"]);
  assert.equal(status, 1);
  assert.match(stderr, /^Cannot write plants\.ics: [^\n]+\n$/);
  assert.equal(read("plants.ics"), "old\n");
  assert.deepEqual(readdirSync(folder).sort(), ["plants.ics", "plants.json"]);
});

test("a lastWatered that is not a date fails as list does, and the calendar file stays", () => {
  const plants = JSON.stringify([{ name: "Monstera", interval: 7, lastWatered: "yesterday" }]);
  write("plants.json", plants);
  write("plants.ics", "old\n");
  const list = plantCare("2026-05-01", "list");
  const { status, stderr } = plantCare("2026-05-01", "export", "plants.ics");
  assert.equal(status, 1);
  assert.equal(stderr, list.stderr);
  assert.equal(read("plants.ics"), "old\n");
  assert.deepEqual(readdirSync(folder).sort(), ["plants.ics", "plants.json"]);
});

test("a replaced calendar file keeps its permissions", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  write("plants.ics", "old\n");
  chmodSync(path.join(folder, "plants.ics"), 0o600);
  assert.equal(plantCare("2026-05-01", "export", "plants.ics").status, 0);
  assert.equal(statSync(path.join(folder, "plants.ics")).mode & 0o777, 0o600);
  assert.ok(read("plants.ics").startsWith("BEGIN:VCALENDAR\r\n"));
});

const skip = process.getuid?.() === 0 && "root may replace a read-only file";

test("a read-only calendar file is refused and stays as it was", { skip }, () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  write("plants.ics", "old\n");
  chmodSync(path.join(folder, "plants.ics"), 0o400);
  const { status, stderr, stdout } = plantCare("2026-05-01", "export", "plants.ics");
  assert.equal(status, 1);
  assert.equal(stderr, "Cannot write plants.ics: permission denied\n");
  assert.equal(stdout, "");
  assert.equal(read("plants.ics"), "old\n");
  assert.deepEqual(readdirSync(folder).sort(), ["plants.ics", "plants.json"]);
});

test("export to a link to plants.json replaces the link and leaves the plants unchanged", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const before = read("plants.json");
  symlinkSync("plants.json", path.join(folder, "plants.ics"));
  assert.equal(plantCare("2026-05-01", "export", "plants.ics").status, 0);
  assert.equal(read("plants.json"), before);
  assert.ok(lstatSync(path.join(folder, "plants.ics")).isFile());
  assert.ok(read("plants.ics").startsWith("BEGIN:VCALENDAR\r\n"));
});

test("a huge interval is written in plain digits", () => {
  plantCare("2026-05-01", "add", "Monstera", "1e21");
  plantCare("2026-05-01", "add", "Cactus", "1e23");
  assert.equal(plantCare("2026-05-01", "export", "plants.ics").status, 0);
  assert.deepEqual(
    entries("plants.ics").map((entry) => entry.RRULE),
    ["FREQ=DAILY;INTERVAL=1000000000000000000000", "FREQ=DAILY;INTERVAL=100000000000000000000000"],
  );
});
