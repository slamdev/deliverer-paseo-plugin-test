import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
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

test("a snoozed plant is due from its new date on, not before", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  const { stdout } = plantCare("2026-05-08", "snooze", "Monstera", "3");
  assert.equal(stdout, "");
  assert.equal(plantCare("2026-05-10", "due").stdout, "");
  assert.equal(plantCare("2026-05-11", "due").stdout, "Monstera\n");
});

test("snoozing a due plant counts the days from today", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  plantCare("2026-05-20", "snooze", "Monstera", "2");
  assert.equal(plantCare("2026-05-21", "due").stdout, "");
  assert.equal(plantCare("2026-05-22", "due").stdout, "Monstera\n");
});

test("the list shows the new date of a snoozed plant", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  plantCare("2026-05-02", "snooze", "Monstera", "3");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-05  Monstera\n");
});

test("snoozing a snoozed plant counts the days from today", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  plantCare("2026-05-08", "snooze", "Monstera", "10"); // snoozed to 05-18
  plantCare("2026-05-09", "snooze", "Monstera", "2");
  assert.equal(plantCare("2026-05-09", "list").stdout, "2026-05-11  Monstera\n");
});

test("watering ends the snooze", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "snooze", "Monstera", "30");
  plantCare("2026-05-03", "water", "Monstera");
  assert.equal(plantCare("2026-05-03", "list").stdout, "2026-05-10  Monstera\n");
});

test("a snooze of no whole number of at least 1 day is refused", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  for (const days of ["0", "-1", "1.5", "soon"]) {
    const { status, stderr } = plantCare("2026-05-01", "snooze", "Monstera", days);
    assert.equal(status, 1);
    assert.equal(stderr, "The snooze is a whole number of days, at least 1\n");
  }
  assert.equal(plantCare("2026-05-01", "due").stdout, "Monstera\n");
});

test("a snooze past the year 9999 is refused", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  for (const days of ["2912323", "100000000000"]) {
    const { status, stderr } = plantCare("2026-05-01", "snooze", "Monstera", days);
    assert.equal(status, 1);
    assert.equal(stderr, "The snooze can't go past the year 9999\n");
  }
  assert.equal(plantCare("2026-05-01", "due").stdout, "Monstera\n");
  assert.equal(plantCare("2026-05-01", "snooze", "Monstera", "2912322").status, 0);
  assert.equal(plantCare("2026-05-01", "list").stdout, "9999-12-31  Monstera\n");
});

test("snoozing an unknown plant is refused", () => {
  const { status, stderr } = plantCare("2026-05-01", "snooze", "Ficus", "3");
  assert.equal(status, 1);
  assert.equal(stderr, "There is no Ficus\n");
});

test("the history shows every watering, the newest first", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  plantCare("2026-05-08", "water", "Monstera");
  plantCare("2026-05-12", "water", "Monstera");
  assert.equal(plantCare("2026-05-12", "history", "Monstera").stdout, "2026-05-12\n2026-05-08\n2026-05-01\n");
});

test("the history says by how many days a watering was late", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  plantCare("2026-05-09", "water", "Monstera"); // due on 05-08
  plantCare("2026-05-19", "water", "Monstera"); // due on 05-16
  plantCare("2026-05-20", "water", "Monstera"); // early
  assert.equal(
    plantCare("2026-05-20", "history", "Monstera").stdout,
    "2026-05-20\n2026-05-19  3 days late\n2026-05-09  1 day late\n2026-05-01\n",
  );
});

test("a plants file from before the history has its last watering as the first entry", () => {
  const before = [{ name: "Monstera", interval: 7, lastWatered: "2026-05-01" }];
  writeFileSync(path.join(folder, "plants.json"), `${JSON.stringify(before, null, 2)}\n`);
  assert.equal(plantCare("2026-05-02", "history", "Monstera").stdout, "2026-05-01\n");
  plantCare("2026-05-10", "water", "Monstera"); // due on 05-08
  assert.equal(plantCare("2026-05-10", "history", "Monstera").stdout, "2026-05-10  2 days late\n2026-05-01\n");
});

test("a plant without waterings has an empty history", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const { status, stdout } = plantCare("2026-05-01", "history", "Monstera");
  assert.equal(status, 0);
  assert.equal(stdout, "");
});

test("the history of an unknown plant is refused", () => {
  const { status, stderr } = plantCare("2026-05-01", "history", "Ficus");
  assert.equal(status, 1);
  assert.equal(stderr, "There is no Ficus\n");
});

test("a snoozed plant watered on its new date is not late in the history", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  plantCare("2026-05-08", "snooze", "Monstera", "3");
  plantCare("2026-05-11", "water", "Monstera"); // due on 05-08, snoozed to 05-11
  assert.equal(plantCare("2026-05-11", "history", "Monstera").stdout, "2026-05-11\n2026-05-01\n");
});

test("a snoozed plant watered after its new date is late from that date on", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  plantCare("2026-05-08", "snooze", "Monstera", "3");
  plantCare("2026-05-13", "water", "Monstera"); // snoozed to 05-11
  assert.equal(plantCare("2026-05-13", "history", "Monstera").stdout, "2026-05-13  2 days late\n2026-05-01\n");
  assert.equal(plantCare("2026-05-13", "list").stdout, "2026-05-20  Monstera\n");
});

test("the days a plant was late when it was snoozed stay late, the snoozed days don't", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  plantCare("2026-05-20", "snooze", "Monstera", "2"); // due on 05-08, snoozed to 05-22
  plantCare("2026-05-22", "water", "Monstera");
  assert.equal(plantCare("2026-05-22", "history", "Monstera").stdout, "2026-05-22  12 days late\n2026-05-01\n");
});

test("days late from before a snooze are added to those after the new date", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  plantCare("2026-05-20", "snooze", "Monstera", "2"); // due on 05-08, snoozed to 05-22
  plantCare("2026-05-25", "water", "Monstera");
  assert.equal(plantCare("2026-05-25", "history", "Monstera").stdout, "2026-05-25  15 days late\n2026-05-01\n");
});

test("days late from before a snooze stay late when the plant is watered before the new date", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  plantCare("2026-05-20", "snooze", "Monstera", "2"); // due on 05-08, snoozed to 05-22
  plantCare("2026-05-21", "water", "Monstera");
  assert.equal(plantCare("2026-05-21", "history", "Monstera").stdout, "2026-05-21  12 days late\n2026-05-01\n");
});

test("every snooze of a late plant keeps its days late until the next watering", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  plantCare("2026-05-10", "snooze", "Monstera", "2"); // due on 05-08, snoozed to 05-12
  plantCare("2026-05-15", "snooze", "Monstera", "1"); // snoozed to 05-16
  plantCare("2026-05-16", "water", "Monstera");
  plantCare("2026-05-23", "water", "Monstera"); // due on 05-23
  assert.equal(
    plantCare("2026-05-23", "history", "Monstera").stdout,
    "2026-05-23\n2026-05-16  5 days late\n2026-05-01\n",
  );
});
