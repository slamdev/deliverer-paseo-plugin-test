import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

// The entries of a calendar file, each as its lines in a fixed order.
function entries(file) {
  const text = readFileSync(file, "utf8");
  return [...text.matchAll(/BEGIN:VEVENT\r\n(.*?)END:VEVENT\r\n/gs)].map((match) => match[1].split("\r\n").slice(0, -1).sort());
}

test("the calendar file has one all-day entry per plant, repeating without end", () => {
  plantCare("2026-12-18", "add", "Basil", "7");
  plantCare("2026-12-18", "add", "Aloe vera", "7");
  plantCare("2026-12-18", "water", "Basil");
  plantCare("2026-12-18", "water", "Aloe vera");
  const file = path.join(folder, "plants.ics");
  const { status, stdout, stderr } = plantCare("2026-12-28", "export", file);
  assert.deepEqual({ status, stdout, stderr }, { status: 0, stdout: "", stderr: "" });

  const text = readFileSync(file, "utf8");
  assert.ok(text.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//plant-care//plant-care//EN\r\nBEGIN:VEVENT\r\n"));
  assert.ok(text.endsWith("END:VEVENT\r\nEND:VCALENDAR\r\n"));
  assert.doesNotMatch(text, /METHOD|SEQUENCE|STATUS|VALARM|DESCRIPTION/);
  const entry = (name, uid) =>
    [
      "DTEND;VALUE=DATE:20261226",
      "DTSTART;VALUE=DATE:20261225",
      "RRULE:FREQ=DAILY;INTERVAL=7",
      `SUMMARY:Water ${name}`,
      "TRANSP:TRANSPARENT",
      `UID:${uid}@plant-care.example`,
    ].sort();
  assert.deepEqual(
    entries(file).map((lines) => lines.filter((line) => !line.startsWith("DTSTAMP:"))),
    [entry("Basil", "Basil"), entry("Aloe vera", "Aloe%20vera")],
  );
});

test("an entry's revision time is the moment of the export from the real clock", () => {
  plantCare("2000-01-01", "add", "Basil", "7");
  const file = path.join(folder, "plants.ics");
  const now = () => new Date().toISOString().replace(/[-:]|\.\d{3}/g, "");
  const before = now();
  plantCare("2000-01-01", "export", file);
  const after = now();
  const stamp = entries(file)[0].find((line) => line.startsWith("DTSTAMP:")).slice("DTSTAMP:".length);
  assert.match(stamp, /^\d{8}T\d{6}Z$/);
  assert.ok(before <= stamp && stamp <= after, stamp);
});

test("a plant's name with special characters is unchanged in the entry's title", () => {
  const names = ["Basil, big; old\\new", "Grünlilie 🌿", "Two\nlines"];
  for (const name of names) plantCare("2026-05-01", "add", name, "7");
  const file = path.join(folder, "plants.ics");
  plantCare("2026-05-01", "export", file);
  assert.doesNotMatch(readFileSync(file, "utf8"), /(?<!\r)\n/);
  const titles = entries(file).map((lines) =>
    lines
      .find((line) => line.startsWith("SUMMARY:"))
      .slice("SUMMARY:".length)
      .replace(/\\([\\;,n])/g, (_, char) => (char === "n" ? "\n" : char)),
  );
  assert.deepEqual(titles, names.map((name) => `Water ${name}`));
});

test("a file name that doesn't end in .ics is refused", () => {
  const file = path.join(folder, "plants.ICS");
  const { status, stdout, stderr } = plantCare("2026-05-01", "export", file);
  assert.deepEqual({ status, stdout, stderr }, { status: 1, stdout: "", stderr: "The name of the calendar file has to end in .ics\n" });
  assert.ok(!existsSync(file));
});

test("an export without plants is refused and leaves an earlier calendar file unchanged", () => {
  const file = path.join(folder, "plants.ics");
  writeFileSync(file, "earlier");
  const { status, stdout, stderr } = plantCare("2026-05-01", "export", file);
  assert.deepEqual({ status, stdout, stderr }, { status: 1, stdout: "", stderr: "There are no plants yet\n" });
  assert.equal(readFileSync(file, "utf8"), "earlier");
});

test("an export without a file is refused with the usage text", () => {
  const { status, stdout, stderr } = plantCare("2026-05-01", "export");
  assert.equal(status, 1);
  assert.equal(stdout, "");
  assert.match(stderr, /^plant-care add .*^plant-care export <file> /ms);
});

test("an export to a folder that doesn't exist is refused and doesn't create it", () => {
  plantCare("2026-05-01", "add", "Basil", "7");
  const missing = path.join(folder, "missing");
  const { status, stdout, stderr } = plantCare("2026-05-01", "export", path.join(missing, "plants.ics"));
  assert.equal(status, 1);
  assert.equal(stdout, "");
  assert.notEqual(stderr, "");
  assert.ok(!existsSync(missing));
});

test("an export to a path that can't be written is refused", () => {
  plantCare("2026-05-01", "add", "Basil", "7");
  const file = path.join(folder, "plants.ics");
  mkdirSync(file);
  const { status, stdout, stderr } = plantCare("2026-05-01", "export", file);
  assert.equal(status, 1);
  assert.equal(stdout, "");
  assert.notEqual(stderr, "");
});

test("an entry starts on the date the list shows, for a plant due later, due today, overdue and never watered", () => {
  for (const [name, watered] of [["Later", "2026-05-08"], ["Today", "2026-05-03"], ["Overdue", "2026-04-01"]]) {
    plantCare(watered, "add", name, "7");
    plantCare(watered, "water", name);
  }
  plantCare("2026-05-10", "add", "Never", "7");
  const file = path.join(folder, "plants.ics");
  plantCare("2026-05-10", "export", file);
  const starts = entries(file).map((lines) => lines.find((line) => line.startsWith("DTSTART;")).slice(-8));
  assert.deepEqual(starts, ["20260515", "20260510", "20260408", "20260510"]);
  assert.equal(plantCare("2026-05-10", "list").stdout, "2026-05-15  Later\n2026-05-10  Today\n2026-04-08  Overdue\n2026-05-10  Never\n");
});

test("after a late watering a new calendar file has new dates and the same identifier", () => {
  plantCare("2026-05-01", "add", "Basil", "7");
  plantCare("2026-05-01", "water", "Basil");
  const file = path.join(folder, "plants.ics");
  const dates = () => entries(file)[0].filter((line) => /^(DTSTART|DTEND|UID)/.test(line));
  plantCare("2026-05-01", "export", file);
  assert.deepEqual(dates(), ["DTEND;VALUE=DATE:20260509", "DTSTART;VALUE=DATE:20260508", "UID:Basil@plant-care.example"]);
  plantCare("2026-05-10", "water", "Basil");
  plantCare("2026-05-10", "export", file);
  assert.deepEqual(dates(), ["DTEND;VALUE=DATE:20260518", "DTSTART;VALUE=DATE:20260517", "UID:Basil@plant-care.example"]);
});

test("an export leaves the stored plants unchanged", () => {
  plantCare("2026-05-01", "add", "Basil", "7");
  const stored = () => readFileSync(path.join(folder, "plants.json"), "utf8");
  const earlier = stored();
  plantCare("2026-05-01", "export", path.join(folder, "plants.ics"));
  assert.equal(stored(), earlier);
});
