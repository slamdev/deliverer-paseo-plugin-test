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

test("the list shows the room of a plant, saved as typed, and nothing for a plant without one", () => {
  const added = plantCare("2026-05-08", "add", "Monstera", "7", "--room", " Living  room ");
  assert.deepEqual([added.status, added.stdout, added.stderr], [0, "", ""]);
  plantCare("2026-05-08", "add", "Cactus", "30");
  assert.equal(plantCare("2026-05-08", "list").stdout, "2026-05-08  Monstera ( Living  room )\n2026-05-08  Cactus\n");
});

function plantsFile() {
  return readFileSync(path.join(folder, "plants.json"), "utf8");
}

const refused = [
  ["an extra word", "add", "Ficus", "7", "Kitchen"],
  ["a missing interval", "add", "Ficus"],
  ["no words", "add"],
  ["an empty plant name", "add", "", "7"],
  ["an unknown option", "add", "Ficus", "7", "--rom", "Kitchen"],
  ["an empty room", "add", "Ficus", "7", "--room", ""],
  ["--room without a value", "add", "Ficus", "7", "--room"],
  ["a negative interval", "add", "Ficus", "-3"],
];

for (const [what, ...args] of refused) {
  test(`add refuses ${what} with the usage text`, () => {
    plantCare("2026-05-01", "add", "Monstera", "7");
    const before = plantsFile();
    const { status, stdout, stderr } = plantCare("2026-05-01", ...args);
    assert.equal(status, 1);
    assert.equal(stdout, "");
    assert.match(stderr, /^plant-care add <name> <days> \[--room <room>\] /);
    assert.equal(plantsFile(), before);
  });
}

test("an interval of 0 is refused with its own message", () => {
  const { status, stderr } = plantCare("2026-05-01", "add", "Monstera", "0");
  assert.equal(status, 1);
  assert.equal(stderr, "The interval is a whole number of days, at least 1\n");
});

test("due still prints only names", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  assert.equal(plantCare("2026-05-01", "due").stdout, "Monstera\n");
});

test("watering keeps the room and still ignores extra words", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  const { status } = plantCare("2026-05-01", "water", "Monstera", "--rom", "extra");
  assert.equal(status, 0);
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-08  Monstera (Kitchen)\n");
});

test("list, due and water work on a file saved without rooms", () => {
  const saved = [{ name: "Monstera", interval: 7, lastWatered: "2026-05-01" }];
  writeFileSync(path.join(folder, "plants.json"), JSON.stringify(saved));
  assert.equal(plantCare("2026-05-08", "list").stdout, "2026-05-08  Monstera\n");
  assert.equal(plantCare("2026-05-08", "due").stdout, "Monstera\n");
  assert.equal(plantCare("2026-05-08", "water", "Monstera").status, 0);
  assert.equal(plantCare("2026-05-08", "list").stdout, "2026-05-15  Monstera\n");
});

test("list shows only the plants of one room, spelled exactly the same, in the usual order", () => {
  plantCare("2026-05-08", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-08", "add", "Cactus", "30", "--room", "kitchen");
  plantCare("2026-05-08", "add", "Ivy", "5");
  plantCare("2026-05-08", "add", "Basil", "2", "--room", "Kitchen");
  const { status, stdout } = plantCare("2026-05-08", "list", "--room", "Kitchen");
  assert.equal(status, 0);
  assert.equal(stdout, "2026-05-08  Monstera (Kitchen)\n2026-05-08  Basil (Kitchen)\n");
});

test("due shows only the names of the due plants of one room", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Ivy", "5", "--room", "kitchen");
  plantCare("2026-05-01", "add", "Basil", "2");
  plantCare("2026-05-01", "water", "Cactus");
  const { status, stdout } = plantCare("2026-05-02", "due", "--room", "Kitchen");
  assert.equal(status, 0);
  assert.equal(stdout, "Monstera\n");
});

test("a room that no plant is in gives no output, also with a file saved without rooms", () => {
  const saved = [{ name: "Monstera", interval: 7, lastWatered: null }];
  writeFileSync(path.join(folder, "plants.json"), JSON.stringify(saved));
  for (const command of ["list", "due"]) {
    const { status, stdout, stderr } = plantCare("2026-05-08", command, "--room", "Kitchen");
    assert.deepEqual([status, stdout, stderr], [0, "", ""]);
  }
});

const refusedFilter = [
  ["an extra word", "list", "Kitchen"],
  ["an extra word", "due", "Kitchen"],
  ["an unknown option", "list", "--rom", "Kitchen"],
  ["an empty room", "due", "--room", ""],
  ["--room without a value", "list", "--room"],
];

for (const [what, command, ...args] of refusedFilter) {
  test(`${command} refuses ${what} with the usage text`, () => {
    plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
    const before = plantsFile();
    const { status, stdout, stderr } = plantCare("2026-05-01", command, ...args);
    assert.equal(status, 1);
    assert.equal(stdout, "");
    assert.match(stderr, /^plant-care add <name> <days> \[--room <room>\] /);
    assert.match(stderr, /plant-care list \[--room <room>\] .*\nplant-care due \[--room <room>\] /);
    assert.equal(plantsFile(), before);
  });
}

test("move puts a plant in another room and prints nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  const moved = plantCare("2026-05-01", "move", "Monstera", "Living room");
  assert.deepEqual([moved.status, moved.stdout, moved.stderr], [0, "", ""]);
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Living room)\n");
});

test("move on an unknown plant is refused", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const before = plantsFile();
  const { status, stdout, stderr } = plantCare("2026-05-01", "move", "Ficus", "Kitchen");
  assert.deepEqual([status, stdout, stderr], [1, "", "There is no Ficus\n"]);
  assert.equal(plantsFile(), before);
});

test("move gives a plant of a file saved without rooms its first one, and keeps its next watering", () => {
  const saved = [{ name: "Monstera", interval: 7, lastWatered: "2026-05-01" }];
  writeFileSync(path.join(folder, "plants.json"), JSON.stringify(saved));
  assert.equal(plantCare("2026-05-02", "move", "Monstera", "Kitchen").status, 0);
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-08  Monstera (Kitchen)\n");
});

test("move to the room a plant is already in changes nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  const { status, stdout, stderr } = plantCare("2026-05-02", "move", "Monstera", "Kitchen");
  assert.deepEqual([status, stdout, stderr], [0, "", ""]);
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-02  Monstera (Kitchen)\n");
});

const refusedMoves = [
  ["an unquoted room of two words", "move", "Monstera", "Living", "room"],
  ["a missing room", "move", "Monstera"],
  ["--room", "move", "Monstera", "--room", "Kitchen"],
  ["an empty room for an unknown plant", "move", "Ficus", ""],
];

for (const [what, ...args] of refusedMoves) {
  test(`move refuses ${what} with the usage text`, () => {
    plantCare("2026-05-01", "add", "Monstera", "7");
    const before = plantsFile();
    const { status, stdout, stderr } = plantCare("2026-05-01", ...args);
    assert.equal(status, 1);
    assert.equal(stdout, "");
    assert.match(stderr, /^plant-care move <name> <room> /m);
    assert.equal(plantsFile(), before);
  });
}
