import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

test("a snoozed plant is left out of due until its snooze is over", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const { status, stdout } = plantCare("2026-05-01", "snooze", "Monstera", "3");
  assert.equal(status, 0);
  assert.equal(stdout, "");
  assert.equal(plantCare("2026-05-03", "due").stdout, "");
  assert.equal(plantCare("2026-05-04", "due").stdout, "Monstera\n");
  assert.equal(plantCare("2026-05-05", "due").stdout, "Monstera\n");
});

test("a snooze puts off a watering that is still to come, and the list shows the new date", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "water", "Monstera");
  plantCare("2026-05-02", "snooze", "Monstera", "3");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-11  Monstera\n2026-05-02  Cactus\n");
});

test("a snooze of a plant that is already due counts from today", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  plantCare("2026-05-20", "snooze", "Monstera", "3");
  assert.equal(plantCare("2026-05-20", "list").stdout, "2026-05-23  Monstera\n");
  assert.equal(plantCare("2026-05-20", "due").stdout, "");
});

test("watering a snoozed plant ends the snooze", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "snooze", "Monstera", "30");
  plantCare("2026-05-02", "water", "Monstera");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-09  Monstera\n");
  assert.equal(plantCare("2026-05-09", "due").stdout, "Monstera\n");
});

test("a second snooze replaces the first one", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  plantCare("2026-05-02", "snooze", "Monstera", "10");
  plantCare("2026-05-03", "snooze", "Monstera", "2");
  assert.equal(plantCare("2026-05-03", "list").stdout, "2026-05-10  Monstera\n");
});

test("a snooze of days that are not a whole number of at least 1 is refused", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  for (const days of ["0", "-2", "1.5", "soon", ""]) {
    const { status, stderr } = plantCare("2026-05-01", "snooze", "Monstera", days);
    assert.equal(status, 1, days);
    assert.equal(stderr, "The days are a whole number, at least 1\n", days);
  }
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera\n");
});

test("a snooze that would pass the year 9999 is refused", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  for (const days of ["2912323", "3000000", "1000000000", "1e300"]) {
    const { status, stderr } = plantCare("2026-05-01", "snooze", "Monstera", days);
    assert.equal(status, 1, days);
    assert.equal(stderr, "A snooze can't go past 9999-12-31\n", days);
  }
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera\n");
  assert.equal(plantCare("2026-05-01", "snooze", "Monstera", "2912322").status, 0);
  assert.equal(plantCare("2026-05-01", "list").stdout, "9999-12-31  Monstera\n");
  assert.equal(plantCare("2026-05-01", "due").stdout, "");
});

test("snoozing an unknown plant is refused", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const { status, stderr } = plantCare("2026-05-01", "snooze", "Ficus", "3");
  assert.equal(status, 1);
  assert.equal(stderr, "There is no Ficus\n");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera\n");
});

test("plants saved before snoozing existed work with every command", () => {
  const saved = [{ name: "Monstera", interval: 7, lastWatered: "2026-05-01" }];
  writeFileSync(path.join(folder, "plants.json"), JSON.stringify(saved));
  assert.equal(plantCare("2026-05-08", "due").stdout, "Monstera\n");
  assert.equal(plantCare("2026-05-08", "add", "Cactus", "30").status, 0);
  assert.equal(plantCare("2026-05-08", "snooze", "Monstera", "2").status, 0);
  assert.equal(plantCare("2026-05-08", "wake", "Monstera").status, 0);
  assert.equal(plantCare("2026-05-08", "list").stdout, "2026-05-08  Monstera\n2026-05-08  Cactus\n");
  assert.equal(plantCare("2026-05-08", "snooze", "Monstera", "2").status, 0);
  assert.equal(plantCare("2026-05-08", "water", "Monstera").status, 0);
  assert.equal(plantCare("2026-05-08", "list").stdout, "2026-05-15  Monstera\n2026-05-08  Cactus\n");
  const [monstera] = JSON.parse(readFileSync(path.join(folder, "plants.json"), "utf8"));
  assert.equal("snoozedUntil" in monstera, false);
});

test("waking a snoozed plant takes the snooze back", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  plantCare("2026-05-02", "snooze", "Monstera", "3");
  const { status, stdout } = plantCare("2026-05-02", "wake", "Monstera");
  assert.equal(status, 0);
  assert.equal(stdout, "");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-08  Monstera\n");
  assert.equal(plantCare("2026-05-08", "due").stdout, "Monstera\n");
});

test("waking a plant that isn't snoozed changes nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  const { status, stdout } = plantCare("2026-05-02", "wake", "Monstera");
  assert.equal(status, 0);
  assert.equal(stdout, "");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-08  Monstera\n");
});

test("waking an unknown plant is refused", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const { status, stderr } = plantCare("2026-05-01", "wake", "Ficus");
  assert.equal(status, 1);
  assert.equal(stderr, "There is no Ficus\n");
});
