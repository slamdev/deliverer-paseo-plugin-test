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

test("a note stays when the plant is watered", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "note", "Monstera", "Turn it every week");
  plantCare("2026-05-01", "water", "Monstera");
  const [plant] = JSON.parse(readFileSync(path.join(folder, "plants.json"), "utf8"));
  assert.equal(plant.note, "Turn it every week");
});

test("a new note takes the place of the one before", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "note", "Monstera", "Turn it every week");
  plantCare("2026-05-01", "note", "Monstera", "Moved to the kitchen");
  const [plant] = JSON.parse(readFileSync(path.join(folder, "plants.json"), "utf8"));
  assert.equal(plant.note, "Moved to the kitchen");
});

test("a note on an unknown plant is refused", () => {
  const { status, stderr } = plantCare("2026-05-01", "note", "Ficus", "hello");
  assert.equal(status, 1);
  assert.equal(stderr, "There is no Ficus\n");
});

test("a long note is cut to its first 200 characters, without a word", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const { status, stdout, stderr } = plantCare("2026-05-01", "note", "Monstera", `${"a".repeat(200)}bcd`);
  assert.deepEqual([status, stdout, stderr], [0, "", ""]);
  const [plant] = JSON.parse(readFileSync(path.join(folder, "plants.json"), "utf8"));
  assert.equal(plant.note, "a".repeat(200));
});

test("an emoji at the limit of a note is one character and stays whole", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "note", "Monstera", `${"a".repeat(199)}🌱 and more`);
  const [plant] = JSON.parse(readFileSync(path.join(folder, "plants.json"), "utf8"));
  assert.equal(plant.note, `${"a".repeat(199)}🌱`);
});

test("an emoji of several code points at the limit of a note is one character and stays whole", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  for (const emoji of ["🇨🇭", "👨‍👩‍👧"]) {
    plantCare("2026-05-01", "note", "Monstera", `${"a".repeat(199)}${emoji} and more`);
    const [plant] = JSON.parse(readFileSync(path.join(folder, "plants.json"), "utf8"));
    assert.equal(plant.note, `${"a".repeat(199)}${emoji}`);
  }
});

test("a note without quotes is refused with the usage, and the one before stays", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "note", "Monstera", "Moved to the kitchen");
  const { status, stderr } = plantCare("2026-05-01", "note", "Monstera", "Turn", "it", "every", "week");
  assert.equal(status, 1);
  assert.match(stderr, /^plant-care add <name> <days>/);
  const [plant] = JSON.parse(readFileSync(path.join(folder, "plants.json"), "utf8"));
  assert.equal(plant.note, "Moved to the kitchen");
});
