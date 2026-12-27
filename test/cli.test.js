import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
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

test("the plan of a trip has every watering of a plant between the two days, at its interval", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  const { stdout } = plantCare("2026-05-02", "away", "2026-05-07", "2026-05-23");
  assert.equal(stdout, "2026-05-08  Monstera\n2026-05-15  Monstera\n2026-05-22  Monstera\n");
});

test("the plan leaves the days of departure and return to the owner", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  const { stdout } = plantCare("2026-05-02", "away", "2026-05-03", "2026-05-15");
  assert.equal(stdout, "2026-05-08  Monstera\n");
});

test("the plan is in the order of the dates, and of the list on the same day", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "add", "Basil", "3");
  const { stdout } = plantCare("2026-05-01", "away", "2026-05-01", "2026-05-10");
  assert.equal(
    stdout,
    "2026-05-02  Monstera\n2026-05-02  Basil\n2026-05-05  Basil\n2026-05-08  Basil\n2026-05-09  Monstera\n",
  );
});

test("a plant whose next watering is before the departure is watered on the first day after it", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  const { stdout } = plantCare("2026-05-02", "away", "2026-05-09", "2026-05-18");
  assert.equal(stdout, "2026-05-10  Monstera\n2026-05-17  Monstera\n");
});

test("a plant that was never watered is watered on the first day after the departure", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const { stdout } = plantCare("2026-05-01", "away", "2026-05-09", "2026-05-18");
  assert.equal(stdout, "2026-05-10  Monstera\n2026-05-17  Monstera\n");
});

test("a plant due on the day of departure is the owner's to water, and counts from that day", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  const { stdout } = plantCare("2026-05-02", "away", "2026-05-08", "2026-05-23");
  assert.equal(stdout, "2026-05-15  Monstera\n2026-05-22  Monstera\n");
});

test("a trip without waterings has nothing to water", () => {
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "water", "Cactus");
  assert.equal(plantCare("2026-05-02", "away", "2026-05-03", "2026-05-10").stdout, "Nothing to water\n");
});

test("a trip with no day in between has nothing to water, and records nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const before = readFileSync(path.join(folder, "plants.json"), "utf8");
  for (const dates of [["2026-05-10", "2026-05-10"], ["2026-05-10", "2026-05-11"]]) {
    const away = plantCare("2026-05-23", "away", ...dates);
    assert.equal(away.status, 0);
    assert.equal(away.stdout, "Nothing to water\n");
    const back = plantCare("2026-05-23", "back", ...dates);
    assert.equal(back.status, 0);
    assert.equal(back.stdout, "");
  }
  assert.equal(readFileSync(path.join(folder, "plants.json"), "utf8"), before);
});

test("a return date before the departure date is refused by both commands", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const before = readFileSync(path.join(folder, "plants.json"), "utf8");
  for (const command of ["away", "back"]) {
    const { status, stdout, stderr } = plantCare("2026-05-23", command, "2026-05-10", "2026-05-09");
    assert.equal(status, 1);
    assert.equal(stdout, "");
    assert.equal(stderr, "The return date is before the departure date\n");
  }
  assert.equal(readFileSync(path.join(folder, "plants.json"), "utf8"), before);
});

test("printing the plan leaves the plants unchanged", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const before = readFileSync(path.join(folder, "plants.json"), "utf8");
  plantCare("2026-05-01", "away", "2026-05-02", "2026-05-20");
  assert.equal(readFileSync(path.join(folder, "plants.json"), "utf8"), before);
});

test("a plan without both dates shows the usage text", () => {
  for (const dates of [[], ["2026-05-02"]]) {
    const { status, stderr } = plantCare("2026-05-01", "away", ...dates);
    assert.equal(status, 1);
    assert.match(stderr, /^plant-care away <from> <to> /m);
  }
});

test("a date that can't be read is named, by both commands, and nothing is saved", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const before = readFileSync(path.join(folder, "plants.json"), "utf8");
  const trips = [
    [["June", "2026-05-20"], "June"],
    [["2.5.2026", "2026-05-20"], "2.5.2026"],
    [["2026-05-02", "2026-13-01"], "2026-13-01"],
    [["2026-02-30", "2026-03-10"], "2026-02-30"],
    [["2026-04-01", "2026-04-31"], "2026-04-31"],
  ];
  for (const command of ["away", "back"]) {
    for (const [dates, wrong] of trips) {
      const { status, stdout, stderr } = plantCare("2026-05-23", command, ...dates);
      assert.equal(status, 1);
      assert.equal(stdout, "");
      assert.equal(stderr, `${wrong} is not a date in the form YYYY-MM-DD\n`);
    }
  }
  assert.equal(readFileSync(path.join(folder, "plants.json"), "utf8"), before);
});

test("after a trip, each plant's last watering is the last one of the plan", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "add", "Basil", "3");
  plantCare("2026-05-01", "water", "Monstera");
  plantCare("2026-05-01", "water", "Basil");
  const { status, stdout } = plantCare("2026-05-23", "back", "2026-05-07", "2026-05-23");
  assert.equal(status, 0);
  assert.equal(stdout, "");
  assert.equal(plantCare("2026-05-23", "list").stdout, "2026-05-29  Monstera\n2026-05-23  Basil\n");
  assert.equal(plantCare("2026-05-23", "due").stdout, "Basil\n");
});

test("back records no watering on the days of departure and return", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  plantCare("2026-05-23", "back", "2026-05-08", "2026-05-22");
  assert.equal(plantCare("2026-05-23", "list").stdout, "2026-05-22  Monstera\n");
});

test("back comes to the same plan as away for a plant that was never watered", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-23", "back", "2026-05-09", "2026-05-18");
  assert.equal(plantCare("2026-05-23", "list").stdout, "2026-05-24  Monstera\n");
});

test("back before the return date records the waterings up to yesterday, and none of today", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  plantCare("2026-05-15", "back", "2026-05-07", "2026-05-23");
  assert.equal(plantCare("2026-05-15", "list").stdout, "2026-05-15  Monstera\n");
});

test("back for a trip that has not started yet records nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const before = readFileSync(path.join(folder, "plants.json"), "utf8");
  const { status, stderr } = plantCare("2026-05-01", "back", "2026-05-09", "2026-05-18");
  assert.equal(status, 0);
  assert.equal(stderr, "");
  assert.equal(readFileSync(path.join(folder, "plants.json"), "utf8"), before);
});

test("back keeps a later watering that was recorded by hand", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "water", "Cactus");
  plantCare("2026-05-23", "water", "Monstera");
  plantCare("2026-05-23", "back", "2026-05-08", "2026-05-22");
  assert.equal(plantCare("2026-05-23", "list").stdout, "2026-05-30  Monstera\n2026-05-31  Cactus\n");
});

test("recording a trip without both dates shows the usage text", () => {
  for (const dates of [[], ["2026-05-02"]]) {
    const { status, stderr } = plantCare("2026-05-01", "back", ...dates);
    assert.equal(status, 1);
    assert.match(stderr, /^plant-care back <from> <to> /m);
  }
});
