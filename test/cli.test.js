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

test("the list shows a note, until it is too old", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "note", "Monstera", "Look for pests");
  assert.equal(plantCare("2026-05-10", "list").stdout, "2026-05-10  Monstera (Look for pests)\n");
  assert.equal(plantCare("2026-05-30", "list").stdout, "2026-05-30  Monstera\n");
});

test("a note on an unknown plant is refused", () => {
  const { status, stderr } = plantCare("2026-05-01", "note", "Ficus", "Look for pests");
  assert.equal(status, 1);
  assert.equal(stderr, "There is no Ficus\n");
});

test("an empty note is refused and the old one stays", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "note", "Monstera", "Look for pests");
  assert.equal(plantCare("2026-05-01", "note", "Monstera", "").status, 1);
  const { status, stderr } = plantCare("2026-05-01", "note", "Monstera", "   ");
  assert.equal(status, 1);
  assert.equal(stderr, "A note needs a text\n");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Look for pests)\n");
});

test("the words of a note need no quotes", () => {
  plantCare("2026-05-01", "add", "Fern", "7");
  plantCare("2026-05-01", "note", "Fern", "Do", "not", "water");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Fern (Do not water)\n");
});

test("control characters in a note become spaces", () => {
  plantCare("2026-05-01", "add", "Fern", "7");
  plantCare("2026-05-01", "note", "Fern", "Pests\u001b[2J\nhere\u009b");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Fern (Pests [2J here )\n");
});

test("a note is shown for 14 days, and the day it was written is the first", () => {
  plantCare("2026-05-01", "add", "Fern", "30");
  plantCare("2026-05-01", "note", "Fern", "Look for pests");
  assert.equal(plantCare("2026-05-14", "list").stdout, "2026-05-14  Fern (Look for pests)\n");
  assert.equal(plantCare("2026-05-15", "list").stdout, "2026-05-15  Fern\n");
});

test("a long note is not cut inside an emoji", () => {
  plantCare("2026-05-01", "add", "Fern", "7");
  plantCare("2026-05-01", "note", "Fern", `${"a".repeat(199)}🌵b`);
  assert.equal(plantCare("2026-05-01", "list").stdout, `2026-05-01  Fern (${"a".repeat(199)}🌵)\n`);
});

test("watering a plant removes its note", () => {
  plantCare("2026-05-01", "add", "Fern", "7");
  plantCare("2026-05-01", "note", "Fern", "Look for pests");
  plantCare("2026-05-01", "water", "Fern");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-08  Fern\n");
});

test("a longer note is cut at 200 characters without a message", () => {
  plantCare("2026-05-01", "add", "Fern", "7");
  const { status, stdout, stderr } = plantCare("2026-05-01", "note", "Fern", `${"a".repeat(200)}bcd`);
  assert.deepEqual({ status, stdout, stderr }, { status: 0, stdout: "", stderr: "" });
  assert.equal(plantCare("2026-05-01", "list").stdout, `2026-05-01  Fern (${"a".repeat(200)})\n`);
});

test("characters in a note that change the direction of text become spaces", () => {
  plantCare("2026-05-01", "add", "Fern", "7");
  plantCare("2026-05-01", "note", "Fern", "\u202ea\u202ab\u202bc\u202cd\u202de\u2066f\u2067g\u2068h\u2069i");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Fern ( a b c d e f g h i)\n");
});

test("a note of nothing but invisible characters is refused and the old one stays", () => {
  plantCare("2026-05-01", "add", "Fern", "7");
  plantCare("2026-05-01", "note", "Fern", "Look for pests");
  const { status, stderr } = plantCare("2026-05-01", "note", "Fern", "\u200b \u200d\u2060");
  assert.equal(status, 1);
  assert.equal(stderr, "A note needs a text\n");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Fern (Look for pests)\n");
});

test("an emoji that is joined with an invisible character is kept whole", () => {
  plantCare("2026-05-01", "add", "Fern", "7");
  plantCare("2026-05-01", "note", "Fern", "Ask 👩\u200d🌾");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Fern (Ask 👩\u200d🌾)\n");
});
