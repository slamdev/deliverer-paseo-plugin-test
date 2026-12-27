import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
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

test("the plan of a trip shows each watering, repeated at the interval", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  const { status, stdout } = plantCare("2026-05-02", "away", "2026-05-06", "2026-05-24");
  assert.equal(status, 0);
  assert.equal(stdout, "2026-05-08  Monstera\n2026-05-15  Monstera\n2026-05-22  Monstera\n");
});

test("a plant that is due before the trip is watered first on the day after leaving", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  const { stdout } = plantCare("2026-05-02", "away", "2026-05-10", "2026-05-20");
  assert.equal(stdout, "2026-05-11  Monstera\n2026-05-18  Monstera\n");
});

test("a plant that is due on the day of leaving is watered first on the day after", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  const { stdout } = plantCare("2026-05-07", "away", "2026-05-08", "2026-05-20");
  assert.equal(stdout, "2026-05-09  Monstera\n2026-05-16  Monstera\n");
});

test("a plant that was never watered is watered first on the day after leaving", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const { stdout } = plantCare("2026-05-01", "away", "2026-05-08", "2026-05-20");
  assert.equal(stdout, "2026-05-09  Monstera\n2026-05-16  Monstera\n");
});

test("the plan has no watering on the day of return", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  assert.equal(plantCare("2026-05-01", "away", "2026-05-02", "2026-05-15").stdout, "2026-05-08  Monstera\n");
});

test("the plan is in the order of the dates, and of the list on the same day", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "add", "Basil", "2");
  plantCare("2026-05-01", "add", "Aloe", "14");
  const { stdout } = plantCare("2026-05-01", "away", "2026-05-02", "2026-05-11");
  assert.equal(
    stdout,
    "2026-05-03  Monstera\n2026-05-03  Basil\n2026-05-03  Aloe\n2026-05-05  Basil\n2026-05-07  Basil\n" +
      "2026-05-09  Basil\n2026-05-10  Monstera\n",
  );
});

test("a trip without waterings says that there is nothing to water", () => {
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "water", "Cactus");
  assert.equal(plantCare("2026-05-01", "away", "2026-05-02", "2026-05-09").stdout, "Nothing to water\n");
});

test("a trip with no day in between has nothing to water, and coming back changes nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const before = plantCare("2026-05-01", "list").stdout;
  for (const to of ["2026-05-08", "2026-05-09"]) {
    assert.equal(plantCare("2026-05-01", "away", "2026-05-08", to).stdout, "Nothing to water\n");
    const { status, stdout } = plantCare("2026-05-01", "back", "2026-05-08", to);
    assert.equal(status, 0);
    assert.equal(stdout, "");
    assert.equal(plantCare("2026-05-01", "list").stdout, before);
  }
});

test("the plan leaves the plants as they were", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const before = plantCare("2026-05-01", "list").stdout;
  plantCare("2026-05-01", "away", "2026-05-01", "2026-05-20");
  assert.equal(plantCare("2026-05-01", "list").stdout, before);
});

test("away and back without both dates show the usage text", () => {
  for (const command of ["away", "back"]) {
    for (const dates of [[], ["2026-05-02"]]) {
      const { status, stdout, stderr } = plantCare("2026-05-01", command, ...dates);
      assert.equal(status, 1);
      assert.equal(stdout, "");
      assert.match(stderr, new RegExp(`plant-care ${command} <from> <to>`));
    }
  }
});

test("coming back records the last watering of each plant of the trip", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "add", "Basil", "2");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "water", "Monstera");
  plantCare("2026-05-01", "water", "Cactus");
  const { status, stdout } = plantCare("2026-05-20", "back", "2026-05-06", "2026-05-20");
  assert.equal(status, 0);
  assert.equal(stdout, "");
  // Monstera was last watered on 05-15, Basil on 05-19, and Cactus not during the trip.
  assert.equal(plantCare("2026-05-20", "list").stdout, "2026-05-22  Monstera\n2026-05-21  Basil\n2026-05-31  Cactus\n");
  assert.equal(plantCare("2026-05-20", "due").stdout, "");
  assert.equal(plantCare("2026-05-21", "due").stdout, "Basil\n");
  assert.equal(plantCare("2026-05-22", "due").stdout, "Monstera\nBasil\n");
});

test("coming back records nothing on the days of leaving and return", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  // Monstera would be due on 05-08 and again on 05-15, the two days of the trip that are the owner's.
  plantCare("2026-05-15", "back", "2026-05-01", "2026-05-08");
  assert.equal(plantCare("2026-05-15", "list").stdout, "2026-05-08  Monstera\n");
  plantCare("2026-05-15", "back", "2026-05-02", "2026-05-15");
  assert.equal(plantCare("2026-05-15", "list").stdout, "2026-05-15  Monstera\n");
  assert.equal(plantCare("2026-05-15", "due").stdout, "Monstera\n");
});

test("coming back keeps a watering that was recorded after the neighbour's", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-20", "water", "Monstera");
  plantCare("2026-05-21", "back", "2026-05-06", "2026-05-20");
  assert.equal(plantCare("2026-05-21", "list").stdout, "2026-05-27  Monstera\n");
});

test("a date that is not a calendar day is refused and records nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const before = plantCare("2026-05-01", "list").stdout;
  for (const command of ["away", "back"]) {
    for (const wrong of ["2026-5-20", "2026-02-30", "2027-02-29", "2026-13-01", "2026-05", "2026-05-20T00:00", "soon"]) {
      for (const dates of [[wrong, "2026-05-20"], ["2026-05-10", wrong]]) {
        const { status, stdout, stderr } = plantCare("2026-05-01", command, ...dates);
        assert.equal(status, 1, `${command} ${dates.join(" ")}`);
        assert.equal(stdout, "");
        assert.equal(stderr, `${wrong} is not a date in the form YYYY-MM-DD\n`);
      }
    }
  }
  assert.equal(plantCare("2026-05-01", "list").stdout, before);
});

test("the last day of February in a leap year is a date", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  assert.equal(plantCare("2026-05-01", "away", "2028-02-28", "2028-03-01").stdout, "2028-02-29  Monstera\n");
});
