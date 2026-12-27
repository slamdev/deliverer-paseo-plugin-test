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

function readText(name) {
  return readFileSync(path.join(folder, name), "utf8");
}

// The lines of each calendar entry, as a map from property to value.
function entries(name = "plants.ics") {
  return readText(name)
    .split("BEGIN:VEVENT\r\n")
    .slice(1)
    .map((block) => {
      const lines = block.split("END:VEVENT")[0].split("\r\n").filter(Boolean);
      return Object.fromEntries(lines.map((line) => [line.slice(0, line.indexOf(":")), line.slice(line.indexOf(":") + 1)]));
    });
}

test("export writes a calendar file with an all-day repeating entry for the plant", () => {
  plantCare("2026-12-28", "add", "Monstera", "7");
  plantCare("2026-12-28", "water", "Monstera");
  const { status, stdout } = plantCare("2026-12-29", "export", "plants.ics");
  assert.equal(status, 0);
  assert.equal(stdout, "Wrote 1 plant to plants.ics\n");
  const variable = /^(UID|DTSTAMP):.*$/gm;
  assert.equal(
    readText("plants.ics").replace(variable, "$1:*"),
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//plant-care//plant-care//EN",
      "BEGIN:VEVENT",
      "UID:*",
      "DTSTAMP:*",
      "DTSTART;VALUE=DATE:20270104",
      "DTEND;VALUE=DATE:20270105",
      "RRULE:FREQ=DAILY;INTERVAL=7",
      "SUMMARY:Water Monstera",
      "DESCRIPTION:Interval: every 7 days",
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
      "END:VCALENDAR",
      "",
    ].join("\r\n"),
  );
});

function ids() {
  return JSON.parse(readText("plants.json")).map((plant) => plant.id);
}

function editPlants(change) {
  const plants = JSON.parse(readText("plants.json"));
  writeFileSync(path.join(folder, "plants.json"), JSON.stringify(change(plants)));
}

function uids() {
  return entries().map((entry) => entry.UID);
}

test("export gives each plant a random UUID, kept in plants.json", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "add", "Cactus", "30");
  assert.deepEqual(ids(), [undefined, undefined]);
  plantCare("2026-05-01", "export", "plants.ics");
  assert.deepEqual(uids(), ids());
  assert.equal(new Set(ids()).size, 2);
  for (const id of ids()) assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test("a plant keeps its identifier when watered or edited by hand", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "export", "plants.ics");
  const [id] = uids();
  plantCare("2026-05-02", "water", "Monstera");
  plantCare("2026-05-02", "export", "plants.ics");
  assert.deepEqual(uids(), [id]);
  editPlants(([plant]) => [{ ...plant, name: "Ficus", interval: 3, lastWatered: "2026-04-01" }]);
  plantCare("2026-05-02", "export", "plants.ics");
  assert.deepEqual(uids(), [id]);
});

test("of plants that share an identifier only the first keeps it", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "export", "plants.ics");
  const [id] = uids();
  editPlants(([plant]) => [plant, { ...plant, name: "Monstera 2" }, { ...plant, name: "Monstera 3" }]);
  plantCare("2026-05-01", "export", "plants.ics");
  assert.equal(uids()[0], id);
  assert.equal(new Set(uids()).size, 3);
  assert.deepEqual(uids(), ids());
});

test("an entry starts on the date that the list shows, also for a late plant and one never watered", () => {
  plantCare("2026-05-01", "add", "Late", "7");
  plantCare("2026-05-01", "water", "Late");
  plantCare("2026-05-01", "add", "New", "30");
  plantCare("2026-05-20", "add", "Daily", "1");
  plantCare("2026-05-31", "water", "Daily");
  plantCare("2026-05-31", "export", "plants.ics");
  assert.equal(plantCare("2026-05-31", "list").stdout, "2026-05-08  Late\n2026-05-31  New\n2026-06-01  Daily\n");
  assert.deepEqual(
    entries().map((e) => [e.SUMMARY, e["DTSTART;VALUE=DATE"], e["DTEND;VALUE=DATE"], e.RRULE, e.DESCRIPTION]),
    [
      ["Water Late", "20260508", "20260509", "FREQ=DAILY;INTERVAL=7", "Interval: every 7 days"],
      ["Water New", "20260531", "20260601", "FREQ=DAILY;INTERVAL=30", "Interval: every 30 days"],
      ["Water Daily", "20260601", "20260602", "FREQ=DAILY;INTERVAL=1", "Interval: every day"],
    ],
  );
});

test("a name is escaped in the title, and umlauts and emoji arrive unchanged", () => {
  plantCare("2026-05-01", "add", "a\\b;c,d: Gänseblümchen 🌵", "7");
  plantCare("2026-05-01", "add", "one\ntwo\r\nthree\rfour", "7");
  plantCare("2026-05-01", "export", "plants.ics");
  assert.deepEqual(
    entries().map((entry) => entry.SUMMARY),
    ["Water a\\\\b\\;c\\,d: Gänseblümchen 🌵", "Water one\\ntwo\\nthree\\nfour"],
  );
  assert.doesNotMatch(readText("plants.ics"), /\r(?!\n)|(?<!\r)\n/);
});

test("an export is refused without a file, for a name not ending in .ics and without plants", () => {
  writeFileSync(path.join(folder, "old.ics"), "old");
  const refused = (message, ...args) => {
    const { status, stderr } = plantCare("2026-05-01", "export", ...args);
    assert.equal(status, 1);
    assert.match(stderr, message);
  };
  const usage = /^plant-care add [^]*plant-care export <file> /;
  refused(usage);
  refused(/^The file name must end in \.ics\n$/, "plants.ICS");
  refused(/^There are no plants\n$/, "old.ics");
  assert.equal(existsSync(path.join(folder, "plants.json")), false);
  plantCare("2026-05-01", "add", "Monstera", "7");
  const before = readText("plants.json");
  refused(usage);
  refused(/^The file name must end in \.ics\n$/, "plants.json");
  assert.equal(readText("plants.json"), before);
  assert.equal(readText("old.ics"), "old");
});

test("a second export replaces the file completely", () => {
  writeFileSync(path.join(folder, "plants.ics"), "old\n".repeat(1000));
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "add", "Cactus", "30");
  assert.equal(plantCare("2026-05-01", "export", "plants.ics").stdout, "Wrote 2 plants to plants.ics\n");
  assert.ok(readText("plants.ics").startsWith("BEGIN:VCALENDAR\r\n"));
  editPlants(([first]) => [first]);
  plantCare("2026-05-01", "export", "plants.ics");
  assert.equal(entries().length, 1);
  assert.ok(readText("plants.ics").endsWith("END:VEVENT\r\nEND:VCALENDAR\r\n"));
});

test("a file that cannot be written gives the system's error, and the identifiers stay", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const { status, stderr } = plantCare("2026-05-01", "export", "missing/plants.ics");
  assert.equal(status, 1);
  assert.match(stderr, /^ENOENT: .*missing\/plants\.ics.*\n$/);
  assert.equal(existsSync(path.join(folder, "missing")), false);
  const saved = ids();
  plantCare("2026-05-01", "export", "plants.ics");
  assert.deepEqual(uids(), saved);
});

test("the time of the export is the real time in UTC", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const before = Math.floor(Date.now() / 1000) * 1000;
  plantCare("2026-05-01", "export", "plants.ics");
  const after = Date.now();
  const [, y, mo, d, h, mi, s] = entries()[0].DTSTAMP.match(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/);
  const stamp = Date.UTC(y, mo - 1, d, h, mi, s);
  assert.ok(before <= stamp && stamp <= after);
});
