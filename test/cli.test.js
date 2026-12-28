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

const inFolder = (name) => path.join(folder, name);

function unescapeText(value) {
  return value.replace(/\\([\\;,nN])/g, (_, char) => (char === "n" || char === "N" ? "\n" : char));
}

// The properties of each component of one kind, by name, with their parameters and their unescaped value.
function components(file, kind) {
  const found = [];
  let current;
  for (const line of readFileSync(inFolder(file), "utf8").split("\r\n")) {
    if (line === `BEGIN:${kind}`) current = {};
    else if (line === `END:${kind}`) {
      found.push(current);
      current = undefined;
    } else if (current) {
      const [, name, params, value] = line.match(/^([A-Z-]+)((?:;[^:]*)?):(.*)$/s);
      current[name] = { params, value: unescapeText(value) };
    }
  }
  return found;
}

const entries = (file) => components(file, "VEVENT");

test("the calendar file holds one repeating all-day entry per plant, without a reminder", () => {
  plantCare("2026-05-01", "add", "Basil", "2");
  plantCare("2026-05-01", "water", "Basil");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "water", "Cactus");
  plantCare("2026-05-02", "export", "waterings.ics");
  const [basil, cactus, ...rest] = entries("waterings.ics");
  assert.deepEqual(rest, []);
  assert.equal(basil.SUMMARY.value, "Water Basil");
  assert.deepEqual(basil.DTSTART, { params: ";VALUE=DATE", value: "20260503" });
  assert.deepEqual(basil.DTEND, { params: ";VALUE=DATE", value: "20260504" });
  assert.equal(basil.RRULE.value, "FREQ=DAILY;INTERVAL=2");
  assert.equal(basil.TRANSP.value, "TRANSPARENT");
  assert.equal(cactus.SUMMARY.value, "Water Cactus");
  assert.equal(cactus.DTSTART.value, "20260531");
  assert.equal(cactus.RRULE.value, "FREQ=DAILY;INTERVAL=30");
  for (const entry of [basil, cactus]) {
    assert.equal(entry.DESCRIPTION, undefined);
    assert.equal(entry.SEQUENCE, undefined);
    assert.equal(entry.STATUS, undefined);
  }
  assert.deepEqual(components("waterings.ics", "VALARM"), []);
  const [calendar] = components("waterings.ics", "VCALENDAR");
  assert.equal(calendar.VERSION.value, "2.0");
  assert.ok(calendar.PRODID.value);
});

const plantsFile = () => readFileSync(inFolder("plants.json"), "utf8");
const storePlants = (plants) => writeFileSync(inFolder("plants.json"), JSON.stringify(plants));

test("a never watered plant starts today, and a due plant keeps its missed date", () => {
  storePlants([
    { name: "New", interval: 1, lastWatered: null },
    { name: "Basil", interval: 2, lastWatered: "2025-12-31" },
  ]);
  plantCare("2026-01-05", "export", "waterings.ics");
  const [fresh, basil] = entries("waterings.ics");
  assert.equal(fresh.DTSTART.value, "20260105");
  assert.equal(fresh.RRULE.value, "FREQ=DAILY;INTERVAL=1");
  assert.equal(basil.DTSTART.value, "20260102");
});

test("a newer file has the edited interval, counted from the last watering, under the same UID", () => {
  storePlants([{ name: "Basil", interval: 2, lastWatered: "2026-05-01" }]);
  plantCare("2026-05-02", "export", "old.ics");
  storePlants([{ name: "Basil", interval: 5, lastWatered: "2026-05-01" }]);
  plantCare("2026-05-03", "export", "new.ics");
  const [before] = entries("old.ics");
  const [after] = entries("new.ics");
  assert.equal(after.DTSTART.value, "20260506");
  assert.equal(after.RRULE.value, "FREQ=DAILY;INTERVAL=5");
  assert.equal(after.UID.value, before.UID.value);
});

test("different plants have different UIDs, short however long the name is", () => {
  const long = "Fern ".repeat(200);
  for (const name of ["Basil", "basil", `${long}a`, `${long}b`]) plantCare("2026-05-01", "add", name, "3");
  plantCare("2026-05-01", "export", "waterings.ics");
  const uids = entries("waterings.ics").map((entry) => entry.UID.value);
  assert.equal(new Set(uids).size, 4);
  for (const uid of uids) assert.ok(uid.length < 100, uid);
});

test("DTSTAMP is the time of writing in UTC, not the day set for today", () => {
  plantCare("2020-01-01", "add", "Basil", "2");
  const before = Math.floor(Date.now() / 1000) * 1000;
  plantCare("2020-01-01", "export", "waterings.ics");
  const after = Date.now();
  const { value } = entries("waterings.ics")[0].DTSTAMP;
  assert.match(value, /^\d{8}T\d{6}Z$/);
  const written = Date.parse(value.replace(/(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)/, "$1-$2-$3T$4:$5:"));
  assert.ok(written >= before && written <= after, value);
});

test("names arrive unchanged after undoing the escaping, in a file with CRLF line endings", () => {
  const names = ["Basil, sweet; green", "C:\\new\\Aloe", "Two\nlines", "Küchenkräuter 🌿", "Long ".repeat(30).trim()];
  for (const name of names) plantCare("2026-05-01", "add", name, "3");
  plantCare("2026-05-01", "export", "waterings.ics");
  assert.deepEqual(
    entries("waterings.ics").map((entry) => entry.SUMMARY.value),
    names.map((name) => `Water ${name}`),
  );
  const raw = readFileSync(inFolder("waterings.ics"), "utf8");
  assert.ok(raw.endsWith("\r\n"));
  assert.doesNotMatch(raw.replaceAll("\r\n", ""), /[\r\n]/);
  assert.ok(raw.includes("SUMMARY:Water Basil\\, sweet\\; green\r\n"));
  assert.ok(raw.includes("SUMMARY:Water C:\\\\new\\\\Aloe\r\n"));
  assert.ok(raw.includes("SUMMARY:Water Two\\nlines\r\n"));
});

test("a Windows line break stays one line break, and other carriage returns and control characters are left out", () => {
  storePlants([{ name: "a\r\nb\rc\u0007d\u007fe\tf\r", interval: 3, lastWatered: null }]);
  plantCare("2026-05-01", "export", "waterings.ics");
  assert.equal(entries("waterings.ics")[0].SUMMARY.value, "Water a\nbcde\tf");
});

test("export says what it wrote and reminds to delete the old calendar", () => {
  plantCare("2026-05-01", "add", "Basil", "2");
  const reminder = "Before you import it, delete the old calendar and create it again (see the README)\n";
  const one = plantCare("2026-05-01", "export", "waterings.ics");
  assert.equal(one.stdout, `Wrote waterings.ics with 1 plant\n${reminder}`);
  assert.equal(one.status, 0);
  plantCare("2026-05-01", "add", "Cactus", "30");
  const plants = plantsFile();
  mkdirSync(inFolder("sub"));
  writeFileSync(inFolder("sub/OLD.ICS"), "old");
  const two = plantCare("2026-05-01", "export", "./sub/OLD.ICS", "ignored");
  assert.equal(two.stdout, `Wrote ./sub/OLD.ICS with 2 plants\n${reminder}`);
  assert.equal(entries("sub/OLD.ICS").length, 2);
  assert.equal(plantCare("2026-05-01", "export", inFolder("full.ics")).status, 0);
  assert.equal(entries("full.ics").length, 2);
  assert.equal(plantsFile(), plants);
});

function assertRefused(args, message) {
  const { status, stdout, stderr } = plantCare("2026-05-01", "export", ...args);
  assert.equal(status, 1);
  assert.equal(stdout, "");
  assert.match(stderr, message);
}

test("export without a file shows the usage text, which names export", () => {
  assertRefused([], /^plant-care add [^]*\nplant-care export <file> [^\n]*\n$/);
});

test("export refuses a file whose name doesn't end in .ics, before looking for plants", () => {
  const message = /^The calendar file's name has to end in \.ics\n$/;
  assertRefused(["waterings.txt"], message);
  assert.equal(existsSync(inFolder("waterings.txt")), false);
  plantCare("2026-05-01", "add", "Basil", "2");
  const plants = plantsFile();
  assertRefused(["plants.json"], message);
  assert.equal(plantsFile(), plants);
});

test("export refuses when there are no plants, before looking for the folder", () => {
  const message = /^There are no plants\n$/;
  writeFileSync(inFolder("waterings.ics"), "old");
  assertRefused(["waterings.ics"], message);
  assertRefused(["missing/waterings.ics"], message);
  storePlants([]);
  assertRefused(["waterings.ics"], message);
  assert.equal(readFileSync(inFolder("waterings.ics"), "utf8"), "old");
});

test("export refuses a folder that doesn't exist, and doesn't create it", () => {
  plantCare("2026-05-01", "add", "Basil", "2");
  assertRefused(["missing/waterings.ics"], /^ENOENT: [^\n]*missing\/waterings\.ics'\n$/);
  assert.equal(existsSync(inFolder("missing")), false);
});
