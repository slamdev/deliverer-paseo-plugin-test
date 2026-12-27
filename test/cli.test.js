import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, lstatSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync } from "node:fs";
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
  // The day it was written is the first of the 14.
  assert.equal(plantCare("2026-05-14", "list").stdout, "2026-05-14  Monstera (Look for pests)\n");
  assert.equal(plantCare("2026-05-15", "list").stdout, "2026-05-15  Monstera\n");
});

test("watering a plant removes its note, and no other", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "note", "Monstera", "Look for pests");
  plantCare("2026-05-01", "note", "Cactus", "Pot is too small");
  plantCare("2026-05-01", "water", "Monstera");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-08  Monstera\n2026-05-01  Cactus (Pot is too small)\n");
});

test("a note on an unknown plant is refused", () => {
  const { status, stderr } = plantCare("2026-05-01", "note", "Ficus", "Look for pests");
  assert.equal(status, 1);
  assert.equal(stderr, "There is no Ficus\n");
});

test("a note can't add lines or escape sequences to the list", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "note", "Monstera", "a\nb\rc\td\x1b[2Je\x7ff\x9bg\u2028h\u2029i");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (a b c d [2Je f g h i)\n");
});

test("an empty note is refused, and the old one stays", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "note", "Monstera", "Look for pests");
  for (const text of ["", "   ", "\n\t", `${" ".repeat(200)}late`]) {
    const { status, stderr } = plantCare("2026-05-01", "note", "Monstera", text);
    assert.equal(status, 1);
    assert.equal(stderr, "A note needs a text\n");
  }
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Look for pests)\n");
});

test("a long note is cut to 200 characters, without cutting one in half", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const { status, stderr } = plantCare("2026-05-01", "note", "Monstera", `${"a".repeat(199)}🌵b`);
  assert.equal(status, 0);
  assert.equal(stderr, "");
  assert.equal(plantCare("2026-05-01", "list").stdout, `2026-05-01  Monstera (${"a".repeat(199)}🌵)\n`);
});

test("a note's text needs no quotes", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "note", "Monstera", "Do", "not", "water");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Do not water)\n");
});

const plantsFile = () => path.join(folder, "plants.json");

test("a changed plants file keeps its permissions", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  chmodSync(plantsFile(), 0o600);
  plantCare("2026-05-01", "water", "Monstera");
  assert.equal(statSync(plantsFile()).mode & 0o777, 0o600);
});

test("a changed plants file is still the same file", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const before = statSync(plantsFile()).ino;
  plantCare("2026-05-01", "water", "Monstera");
  assert.equal(statSync(plantsFile()).ino, before);
});

const asRoot = process.getuid?.() === 0 && "root may write a read-only file";

test("a read-only plants file is not changed", { skip: asRoot }, () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  chmodSync(plantsFile(), 0o400);
  assert.equal(plantCare("2026-05-01", "water", "Monstera").status, 1);
  assert.equal(plantCare("2026-05-01", "due").stdout, "Monstera\n");
});

test("a plants file that is a link stays one, also before there are plants", () => {
  symlinkSync(path.join(folder, "shared.json"), plantsFile());
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "add", "Cactus", "30");
  assert.equal(lstatSync(plantsFile()).isSymbolicLink(), true);
  assert.match(readFileSync(path.join(folder, "shared.json"), "utf8"), /Cactus/);
});
