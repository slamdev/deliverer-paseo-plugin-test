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

function contentOf(name) {
  return readFileSync(path.join(folder, name), "utf8");
}

test("an export writes a calendar file and says so", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const { status, stdout, stderr } = plantCare("2026-05-01", "export", "plants.ics");
  assert.equal(stderr, "");
  assert.equal(stdout, "Wrote plants.ics\n");
  assert.equal(status, 0);
  const calendar = contentOf("plants.ics");
  assert.match(calendar, /^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\nPRODID:-\/\/plant-care\/\/EN\r\n/);
  assert.match(calendar, /\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n$/);
  assert.doesNotMatch(calendar, /(?<!\r)\n|METHOD/);
});

function exported(today) {
  plantCare(today, "export", "plants.ics");
  return contentOf("plants.ics");
}

function entries(calendar) {
  return [...calendar.matchAll(/BEGIN:VEVENT\r\n(.*?)END:VEVENT\r\n/gs)].map(([, body]) =>
    Object.fromEntries(body.trimEnd().split("\r\n").map((line) => line.split(/:(.*)/s, 2))),
  );
}

test("there is one all-day entry per plant, in the order of the list, that repeats with its interval", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "add", "Cactus", "30");
  const found = entries(exported("2026-05-01"));
  assert.deepEqual(
    found.map(({ UID, DTSTAMP, "DTSTART;VALUE=DATE": start, ...rest }) => rest),
    [
      { RRULE: "FREQ=DAILY;INTERVAL=7", SUMMARY: "Water Monstera", TRANSP: "TRANSPARENT" },
      { RRULE: "FREQ=DAILY;INTERVAL=30", SUMMARY: "Water Cactus", TRANSP: "TRANSPARENT" },
    ],
  );
});

test("an entry starts on the next watering, also when that has passed, and today for a plant never watered", () => {
  plantCare("2026-03-01", "add", "Monstera", "7");
  plantCare("2026-03-01", "add", "Cactus", "30");
  plantCare("2026-03-01", "add", "Ficus", "5");
  plantCare("2026-03-10", "water", "Monstera");
  plantCare("2026-03-01", "water", "Cactus");
  const starts = entries(exported("2026-03-12")).map((entry) => entry["DTSTART;VALUE=DATE"]);
  assert.deepEqual(starts, ["20260317", "20260331", "20260312"]);
  assert.equal(entries(exported("2026-04-05"))[1]["DTSTART;VALUE=DATE"], "20260331");
});

test("the identifier is a UUID that depends on the exact name alone", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "add", "monstera", "7");
  const [before, other] = entries(exported("2026-05-01")).map((entry) => entry.UID);
  assert.match(before, /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.notEqual(before, other);
  plantCare("2026-05-03", "water", "Monstera");
  const plants = JSON.parse(contentOf("plants.json"));
  plants[0].interval = 10;
  writeFileSync(path.join(folder, "plants.json"), JSON.stringify(plants));
  assert.equal(entries(exported("2026-06-01"))[0].UID, before);
});

test("each entry carries the real time of the export in UTC, also with a fixed date", () => {
  plantCare("2001-01-01", "add", "Monstera", "7");
  const seconds = () => new Date().toISOString().replace(/[-:]|\.\d+/g, "");
  const earliest = seconds();
  const [{ DTSTAMP }] = entries(exported("2001-01-01"));
  assert.match(DTSTAMP, /^\d{8}T\d{6}Z$/);
  assert.ok(earliest <= DTSTAMP && DTSTAMP <= seconds(), DTSTAMP);
});

test("a file name that does not end in .ics is refused and the plants stay", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const plants = contentOf("plants.json");
  const { status, stdout, stderr } = plantCare("2026-05-01", "export", "plants.json");
  assert.equal(stderr, "The file name must end in .ics\n");
  assert.equal(stdout, "");
  assert.equal(status, 1);
  assert.equal(contentOf("plants.json"), plants);
  assert.equal(plantCare("2026-05-01", "export", "plants.ics.txt").status, 1);
  assert.deepEqual(readdirSync(folder), ["plants.json"]);
});

test("an ending in capital letters is accepted", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  assert.equal(plantCare("2026-05-01", "export", "PLANTS.ICS").stdout, "Wrote PLANTS.ICS\n");
  assert.match(contentOf("PLANTS.ICS"), /BEGIN:VEVENT/);
});

test("without plants no file is made and an older one stays", () => {
  writeFileSync(path.join(folder, "old.ics"), "older\n");
  for (const name of ["old.ics", "new.ics"]) {
    const { status, stdout, stderr } = plantCare("2026-05-01", "export", name);
    assert.equal(stderr, "There are no plants\n");
    assert.equal(stdout, "");
    assert.equal(status, 1);
  }
  assert.equal(contentOf("old.ics"), "older\n");
  assert.deepEqual(readdirSync(folder), ["old.ics"]);
});

test("an export replaces an existing file and leaves the plants unchanged", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const plants = contentOf("plants.json");
  writeFileSync(path.join(folder, "plants.ics"), "older\n");
  assert.equal(plantCare("2026-05-01", "export", "plants.ics").status, 0);
  assert.match(contentOf("plants.ics"), /^BEGIN:VCALENDAR/);
  assert.equal(contentOf("plants.json"), plants);
});

test("a file that cannot be written gives the system's message and no folder is made", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const { status, stdout, stderr } = plantCare("2026-05-01", "export", "missing/plants.ics");
  assert.match(stderr, /^ENOENT: no such file or directory.*missing\/plants\.ics'\n$/);
  assert.equal(stdout, "");
  assert.equal(status, 1);
  assert.deepEqual(readdirSync(folder), ["plants.json"]);
});

test("an export without a path shows the usage text", () => {
  const { status, stdout, stderr } = plantCare("2026-05-01", "export");
  assert.match(stderr, /^plant-care export <file> +write a calendar file with all plants$/m);
  assert.equal(stdout, "");
  assert.equal(status, 1);
});
