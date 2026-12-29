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

test("a snoozed plant is due from its new date on, not before", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  const { stdout } = plantCare("2026-05-08", "snooze", "Monstera", "3");
  assert.equal(stdout, "");
  assert.equal(plantCare("2026-05-10", "due").stdout, "");
  assert.equal(plantCare("2026-05-11", "due").stdout, "Monstera\n");
});

test("snoozing an overdue plant counts the days from today", () => {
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
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-11  Monstera\n");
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

test("snoozing an unknown plant is refused", () => {
  const { status, stderr } = plantCare("2026-05-01", "snooze", "Ficus", "3");
  assert.equal(status, 1);
  assert.equal(stderr, "There is no Ficus\n");
});
