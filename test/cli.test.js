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

test("the list shows the room of each plant that has one, in the order of adding", () => {
  const added = plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Living room");
  plantCare("2026-05-01", "add", "Cactus", "30");
  assert.equal(added.status, 0);
  assert.equal(added.stdout, "");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-02  Monstera (Living room)\n2026-05-02  Cactus\n");
});

test("watering a plant keeps its room", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Living room");
  plantCare("2026-05-01", "water", "Monstera");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-08  Monstera (Living room)\n");
});

test("--room with nothing after it is refused and changes nothing", () => {
  const { status, stderr } = plantCare("2026-05-01", "add", "Monstera", "7", "--room");
  assert.equal(status, 1);
  assert.match(stderr, /^Option '--room <value>' argument missing\n$/);
  assert.equal(plantCare("2026-05-01", "list").stdout, "");
});

test("an empty name after --room stores no room", () => {
  const { status } = plantCare("2026-05-01", "add", "Monstera", "7", "--room", "");
  assert.equal(status, 0);
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera\n");
});

test("list and due accept --room", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Living room");
  assert.equal(plantCare("2026-05-01", "list", "--room", "Living room").stdout, "2026-05-01  Monstera (Living room)\n");
  assert.equal(plantCare("2026-05-01", "due", "--room", "Living room").stdout, "Monstera\n");
});

test("due prints names only", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Living room");
  assert.equal(plantCare("2026-05-01", "due").stdout, "Monstera\n");
});

test("the usage text shows --room on add", () => {
  const { status, stderr } = plantCare("2026-05-01");
  assert.equal(status, 1);
  assert.match(stderr, /plant-care add <name> <days> \[--room <room>\]/);
});

test("move puts a plant in another room", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Living room");
  const { status, stdout } = plantCare("2026-05-01", "move", "Monstera", "Kitchen");
  assert.equal(status, 0);
  assert.equal(stdout, "");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Kitchen)\n");
});

test("moving an unknown plant is refused", () => {
  const { status, stderr } = plantCare("2026-05-01", "move", "Ficus", "Kitchen");
  assert.equal(status, 1);
  assert.equal(stderr, "There is no Ficus\n");
});

test("move without a room, or with an empty one, is refused with the usage text and changes nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Living room");
  for (const rest of [[], [""], ["--room", "Kitchen"]]) {
    const { status, stdout, stderr } = plantCare("2026-05-01", "move", "Monstera", ...rest);
    assert.equal(status, 1);
    assert.equal(stdout, "");
    assert.match(stderr, /plant-care move <name> <room>/);
  }
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Living room)\n");
});

test("a move keeps the plant's interval, last watering and place in the list", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "water", "Monstera");
  plantCare("2026-05-02", "move", "Monstera", "Kitchen");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-08  Monstera (Kitchen)\n2026-05-02  Cactus\n");
});

test("moving a plant to the room it is in succeeds", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  const { status, stdout } = plantCare("2026-05-01", "move", "Monstera", "Kitchen");
  assert.equal(status, 0);
  assert.equal(stdout, "");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Kitchen)\n");
});
