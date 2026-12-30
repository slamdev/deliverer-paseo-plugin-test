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

test("the upcoming waterings are shown by date, today included", () => {
  plantCare("2026-05-01", "add", "Monstera", "3");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "water", "Monstera");
  assert.equal(
    plantCare("2026-05-01", "upcoming", "7").stdout,
    "2026-05-01  Cactus\n2026-05-04  Monstera\n2026-05-07  Monstera\n",
  );
});

test("upcoming without a number of days shows the usage text", () => {
  const { status, stderr } = plantCare("2026-05-01", "upcoming");
  assert.equal(status, 1);
  assert.match(stderr, /^plant-care upcoming <days>/m);
});

test("upcoming with a text that is not a number shows the usage text", () => {
  const { status, stdout, stderr } = plantCare("2026-05-01", "upcoming", "abc");
  assert.equal(status, 1);
  assert.equal(stdout, "");
  assert.equal(stderr, plantCare("2026-05-01", "upcoming").stderr);
});

test("upcoming with a blank text shows the usage text", () => {
  const { status, stdout, stderr } = plantCare("2026-05-01", "upcoming", " ");
  assert.equal(status, 1);
  assert.equal(stdout, "");
  assert.equal(stderr, plantCare("2026-05-01", "upcoming").stderr);
});

test("a plant that was due earlier is upcoming today, and from then on after each interval", () => {
  plantCare("2026-04-20", "add", "Monstera", "7");
  plantCare("2026-04-20", "water", "Monstera");
  assert.equal(plantCare("2026-05-01", "upcoming", "10").stdout, "2026-05-01  Monstera\n2026-05-08  Monstera\n");
});

test("upcoming says so when nothing needs water in these days", () => {
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "water", "Cactus");
  assert.equal(plantCare("2026-05-02", "upcoming", "3").stdout, "Nothing needs water in the next 3 days\n");
  assert.equal(plantCare("2026-05-02", "upcoming", "1").stdout, "Nothing needs water in the next 1 day\n");
});
