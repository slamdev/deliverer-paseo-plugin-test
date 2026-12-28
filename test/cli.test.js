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

// An object as the last argument holds more environment variables for the command.
function plantCare(today, ...args) {
  const extra = typeof args.at(-1) === "object" ? args.pop() : {};
  const cli = path.resolve(import.meta.dirname, "../src/cli.js");
  const env = { ...process.env, PLANT_CARE_FILE: path.join(folder, "plants.json"), PLANT_CARE_TODAY: today, ...extra };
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
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-02 Sat  Monstera\n2026-05-31 Sun  Cactus\n");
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

test("one plant shows how long it is until its next watering", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  assert.equal(plantCare("2026-05-01", "when", "Monstera").stdout, "2026-05-01 Fri, today\n");
  plantCare("2026-05-01", "water", "Monstera");
  assert.equal(plantCare("2026-05-05", "when", "Monstera").stdout, "2026-05-08 Fri, in 3 days\n");
  assert.equal(plantCare("2026-05-10", "when", "Monstera").stdout, "2026-05-08 Fri, 2 days late\n");
});

test("asking when an unknown plant needs water is refused", () => {
  const { status, stderr } = plantCare("2026-05-01", "when", "Ficus");
  assert.equal(status, 1);
  assert.equal(stderr, "There is no Ficus\n");
});

test("the weekday belongs to the printed date west of UTC", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const { stdout } = plantCare("2026-05-01", "list", { TZ: "America/Los_Angeles" });
  assert.equal(stdout, "2026-05-01 Fri  Monstera\n");
});

test("one day is said in the singular", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  assert.equal(plantCare("2026-05-07", "when", "Monstera").stdout, "2026-05-08 Fri, in 1 day\n");
  assert.equal(plantCare("2026-05-09", "when", "Monstera").stdout, "2026-05-08 Fri, 1 day late\n");
});

test("next is an unknown command, which gets the usage text", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const { status, stdout, stderr } = plantCare("2026-05-01", "next", "Monstera");
  assert.equal(status, 1);
  assert.equal(stdout, "");
  assert.match(stderr, /^plant-care when <name> {9}show when one plant needs water next$/m);
});
