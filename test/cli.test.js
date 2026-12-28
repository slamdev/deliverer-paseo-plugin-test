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
  return plantCareWith({}, today, ...args);
}

// A today of undefined leaves PLANT_CARE_TODAY unset, so the tool reads the clock.
function plantCareWith(extraEnv, today, ...args) {
  const cli = path.resolve(import.meta.dirname, "../src/cli.js");
  const env = { ...process.env, PLANT_CARE_FILE: path.join(folder, "plants.json"), PLANT_CARE_TODAY: today, ...extraEnv };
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

test("without PLANT_CARE_TODAY, today is the date in the user's time zone", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  // 26 hours apart, so the two are never on the same date.
  const east = plantCareWith({ TZ: "Pacific/Kiritimati" }, undefined, "list").stdout;
  const west = plantCareWith({ TZ: "Etc/GMT+12" }, undefined, "list").stdout;
  assert.match(east, /^\d{4}-\d{2}-\d{2}  Monstera\n$/);
  assert.match(west, /^\d{4}-\d{2}-\d{2}  Monstera\n$/);
  assert.notEqual(east, west);
});

// Each entry of a calendar file, as its properties by name.
function entries(file) {
  const text = readFileSync(path.join(folder, file), "utf8");
  return [...text.matchAll(/BEGIN:VEVENT\r\n(.*?)END:VEVENT\r\n/gs)].map(([, lines]) =>
    Object.fromEntries(
      lines
        .split("\r\n")
        .filter(Boolean)
        .map((line) => [line.slice(0, line.search(/[;:]/)), line.slice(line.search(/[;:]/))]),
    ),
  );
}

test("the calendar file has one entry per plant, with its title, start and repetition", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "water", "Cactus");
  plantCare("2026-05-02", "export", "plants.ics");
  assert.deepEqual(
    entries("plants.ics").map((entry) => [entry.SUMMARY, entry.DTSTART, entry.RRULE]),
    [
      [":Water Monstera", ";VALUE=DATE:20260502", ":FREQ=DAILY;INTERVAL=7"],
      [":Water Cactus", ";VALUE=DATE:20260531", ":FREQ=DAILY;INTERVAL=30"],
    ],
  );
});

test("a plant that was never watered starts today, one whose next watering has passed on that earlier day", () => {
  plantCare("2026-12-28", "add", "Monstera", "7");
  plantCare("2026-12-28", "water", "Monstera");
  plantCare("2027-01-06", "add", "Cactus", "30");
  plantCare("2027-01-06", "export", "plants.ics");
  assert.deepEqual(
    entries("plants.ics").map((entry) => entry.DTSTART),
    [";VALUE=DATE:20270104", ";VALUE=DATE:20270106"],
  );
});

test("an entry has no end, description or reminder, and doesn't mark the user as busy", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "export", "plants.ics");
  const [entry] = entries("plants.ics");
  assert.deepEqual(Object.keys(entry), ["UID", "DTSTAMP", "DTSTART", "RRULE", "SUMMARY", "TRANSP"]);
  assert.doesNotMatch(entry.RRULE, /COUNT|UNTIL/);
  assert.equal(entry.TRANSP, ":TRANSPARENT");
});

test("the calendar file is one calendar object of plant-care", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "export", "plants.ics");
  const text = readFileSync(path.join(folder, "plants.ics"), "utf8");
  assert.match(text, /^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\nPRODID:[^\r]*plant-care[^\r]*\r\nBEGIN:VEVENT\r\n/);
  assert.match(text, /END:VEVENT\r\nEND:VCALENDAR\r\n$/);
  assert.equal(text.match(/BEGIN:VCALENDAR/g).length, 1);
  assert.doesNotMatch(text, /^METHOD/m);
});

test("an entry's identifier is the same in every file and depends on the exact name", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "add", "monstera", "7");
  plantCare("2026-05-01", "export", "first.ics");
  plantCare("2026-06-01", "export", "second.ics");
  const [first, second] = ["first.ics", "second.ics"].map((file) => entries(file).map((entry) => entry.UID));
  assert.deepEqual(first, second);
  assert.equal(first[0], ":de87db879015ab377b5793fb4777b20b1cc2457c7b25d9fa8e98cdebc11091c0");
  assert.notEqual(first[0], first[1]);
});

test("an entry is stamped with the real time of writing in UTC, also when today is set", () => {
  const stamp = () => new Date().toISOString().replace(/[-:]|\.\d+/g, "");
  plantCare("2026-05-01", "add", "Monstera", "7");
  const before = stamp();
  plantCare("2026-05-01", "export", "plants.ics");
  const after = stamp();
  const written = entries("plants.ics")[0].DTSTAMP.slice(1);
  assert.match(written, /^\d{8}T\d{6}Z$/);
  assert.ok(before <= written && written <= after, written);
});

test("the calendar file has CRLF line ends, and names come back unchanged after unescaping", () => {
  const names = ["Basil, sweet; the green one", "Back\\slash \\n", "Zimmerlinde 🌿 é", "Two\nlines", "Long ".repeat(30)];
  for (const name of names) plantCare("2026-05-01", "add", name, "7");
  plantCare("2026-05-01", "export", "plants.ics");
  const text = readFileSync(path.join(folder, "plants.ics"), "utf8");
  assert.doesNotMatch(text.replaceAll("\r\n", ""), /[\r\n]/);
  assert.ok(text.endsWith("\r\n"));
  const titles = entries("plants.ics").map((entry) => entry.SUMMARY.slice(1));
  for (const title of titles) assert.doesNotMatch(title.replace(/\\[\\;,n]/g, ""), /[\\;,]/);
  assert.deepEqual(
    titles.map((title) => title.replace(/\\([\\;,n])/g, (_, c) => (c === "n" ? "\n" : c))),
    names.map((name) => `Water ${name}`),
  );
});

const read = (file) => readFileSync(path.join(folder, file), "utf8");

for (const [refusal, args, message] of [
  ["without a path", [], /^plant-care add .*plant-care export <file>/s],
  ["to a path that doesn't end in .ics", ["plants.json"], /^The calendar file's name must end in \.ics\n$/],
  ["to a missing folder", ["missing/plants.ics"], /ENOENT/],
]) {
  test(`export ${refusal} is refused and changes nothing`, () => {
    plantCare("2026-05-01", "add", "Monstera", "7");
    writeFileSync(path.join(folder, "plants.ics"), "older\n");
    const data = read("plants.json");
    const { status, stdout, stderr } = plantCare("2026-05-01", "export", ...args);
    assert.equal(status, 1);
    assert.equal(stdout, "");
    assert.match(stderr, message);
    assert.equal(read("plants.ics"), "older\n");
    assert.equal(read("plants.json"), data);
    assert.equal(existsSync(path.join(folder, "missing")), false);
  });
}

for (const [plantFile, data] of [
  ["is missing", null],
  ["has an empty list", "[]\n"],
]) {
  test(`export is refused when the plant file ${plantFile}`, () => {
    if (data !== null) writeFileSync(path.join(folder, "plants.json"), data);
    writeFileSync(path.join(folder, "plants.ics"), "older\n");
    const { status, stderr } = plantCare("2026-05-01", "export", "plants.ics");
    assert.equal(status, 1);
    assert.equal(stderr, "There are no plants\n");
    assert.equal(read("plants.ics"), "older\n");
    if (data === null) assert.equal(existsSync(path.join(folder, "plants.json")), false);
    else assert.equal(read("plants.json"), data);
  });
}

test("export judges the path before the plants", () => {
  assert.match(plantCare("2026-05-01", "export").stderr, /^plant-care add /);
  assert.match(plantCare("2026-05-01", "export", "plants.txt").stderr, /must end in \.ics/);
});

test("export prints nothing, replaces an older file, takes .ICS and leaves the plant data alone", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  writeFileSync(path.join(folder, "PLANTS.ICS"), "older\n");
  const data = read("plants.json");
  const { status, stdout, stderr } = plantCare("2026-05-01", "export", "PLANTS.ICS");
  assert.deepEqual([status, stdout, stderr], [0, "", ""]);
  assert.match(read("PLANTS.ICS"), /^BEGIN:VCALENDAR\r\n/);
  assert.equal(read("plants.json"), data);
});
