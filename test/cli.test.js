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

const saved = () => JSON.parse(readFileSync(path.join(folder, "plants.json"), "utf8"));

test("a plant added with a room is saved with it, however --room is written", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Living room");
  plantCare("2026-05-01", "add", "--room= Kitchen ", "Cactus", "30");
  plantCare("2026-05-01", "add", "Fern", "3");
  assert.deepEqual(saved(), [
    { name: "Monstera", interval: 7, lastWatered: null, room: "Living room" },
    { name: "Cactus", interval: 30, lastWatered: null, room: " Kitchen " },
    { name: "Fern", interval: 3, lastWatered: null },
  ]);
});

test("the list shows a room in brackets and due only names, also after watering", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Living room");
  plantCare("2026-05-01", "add", "Cactus", "30");
  assert.equal(plantCare("2026-05-02", "due").stdout, "Monstera\nCactus\n");
  plantCare("2026-05-01", "water", "Monstera");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-08  Monstera (Living room)\n2026-05-02  Cactus\n");
});

test("adding a name that exists is refused and keeps its room, also with --room", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  const { status, stderr } = plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Hall");
  assert.equal(status, 1);
  assert.equal(stderr, "Monstera is there already\n");
  assert.equal(saved()[0].room, "Kitchen");
});

test("add, water, list and due work on plants saved before rooms existed", () => {
  writeFileSync(path.join(folder, "plants.json"), '[{ "name": "Monstera", "interval": 7, "lastWatered": "2026-04-01" }]');
  assert.equal(plantCare("2026-05-01", "due").stdout, "Monstera\n");
  assert.equal(plantCare("2026-05-01", "water", "Monstera").status, 0);
  assert.equal(plantCare("2026-05-01", "add", "Cactus", "30", "--room", "Hall").status, 0);
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-08  Monstera\n2026-05-02  Cactus (Hall)\n");
});

test("list shows only the plants of one room, in both forms of --room and in the saved order", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30", "--room", "Hall");
  plantCare("2026-05-01", "add", "Basil", "2", "--room", "Kitchen");
  const kitchen = "2026-05-02  Monstera (Kitchen)\n2026-05-02  Basil (Kitchen)\n";
  assert.equal(plantCare("2026-05-02", "list", "--room", "Kitchen").stdout, kitchen);
  assert.equal(plantCare("2026-05-02", "list", "--room=Kitchen").stdout, kitchen);
});

test("due shows only the due plants of one room, in both forms of --room", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30", "--room", "Hall");
  plantCare("2026-05-01", "add", "Basil", "2", "--room", "Kitchen");
  plantCare("2026-05-01", "water", "Monstera");
  assert.equal(plantCare("2026-05-02", "due", "--room", "Kitchen").stdout, "Basil\n");
  assert.equal(plantCare("2026-05-02", "due", "--room=Kitchen").stdout, "Basil\n");
});

test("a room is matched exactly, and a room without plants gives no output", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  for (const command of ["list", "due"]) {
    for (const room of ["kitchen", "Kitchen ", "Hall"]) {
      const { status, stdout, stderr } = plantCare("2026-05-01", command, "--room", room);
      assert.deepEqual({ status, stdout, stderr }, { status: 0, stdout: "", stderr: "" });
    }
  }
});

test("plants without a room, also those saved before rooms existed, are left out of one room", () => {
  writeFileSync(path.join(folder, "plants.json"), '[{ "name": "Monstera", "interval": 7, "lastWatered": null }]');
  plantCare("2026-05-01", "add", "Cactus", "30", "--room", "Hall");
  for (const [command, expected] of [["list", "2026-05-01  Cactus (Hall)\n"], ["due", "Cactus\n"]]) {
    const { status, stdout, stderr } = plantCare("2026-05-01", command, "--room", "Hall");
    assert.deepEqual({ status, stdout, stderr }, { status: 0, stdout: expected, stderr: "" });
  }
});

const refused = [
  [],
  ["Kitchen"],
  ["add"],
  ["add", "Cactus"],
  ["add", "", "7"],
  ["add", "Cactus", ""],
  ["add", "Cactus", "7", "now"],
  ["add", "Cactus", "-3"],
  ["add", "Cactus", "7", "--loud"],
  ["add", "Cactus", "7", "--room"],
  ["add", "Cactus", "7", "--room", "-x"],
  ["add", "Cactus", "7", "--room", "Hall", "--room", "Hall"],
  ["add", "Cactus", "7", "--room", ""],
  ["add", "Cactus", "7", "--room="],
  ["add", "Cactus", "7", "--room", " \t"],
  ["water"],
  ["water", "Monstera", "now"],
  ["water", "Monstera", "--loud"],
  ["water", "Monstera", "--room", "Hall"],
  ["list", "Kitchen"],
  ["list", "--loud"],
  ["due", "Kitchen"],
  ["due", "--loud"],
  ["list", "Hall", "--room", "Hall"],
  ["list", "--room"],
  ["list", "--room", "Hall", "--room", "Hall"],
  ["list", "--room", ""],
  ["list", "--room="],
  ["list", "--room", " \t"],
  ["due", "Hall", "--room", "Hall"],
  ["due", "--room"],
  ["due", "--room", "Hall", "--room", "Hall"],
  ["due", "--room", ""],
  ["due", "--room="],
  ["due", "--room", " \t"],
  ["move"],
  ["move", "Monstera"],
  ["move", "Monstera", "Living", "room"],
  ["move", "Monstera", "Hall", "--loud"],
  ["move", "Monstera", "Hall", "--room", "Hall"],
  ["move", "Monstera", "--room=Hall"],
  ["move", "", "Hall"],
  ["move", "Monstera", ""],
  ["move", "Monstera", " \t"],
  ["move", "Ficus", ""],
  ["move", "Ficus", " "],
];

for (const args of refused) {
  test(`refused with the usage text: ${JSON.stringify(args)}`, () => {
    plantCare("2026-05-01", "add", "Monstera", "7");
    const before = saved();
    const { status, stdout, stderr } = plantCare("2026-05-02", ...args);
    assert.equal(status, 1);
    assert.equal(stdout, "");
    assert.match(stderr, /^plant-care add <name> <days> \[--room <room>\] .*\n(plant-care .*\n){4}$/);
    assert.deepEqual(saved(), before);
  });
}

test("arguments are checked before the plants are read", () => {
  writeFileSync(path.join(folder, "plants.json"), "not JSON");
  assert.match(plantCare("2026-05-01", "list", "Kitchen").stderr, /^plant-care add /);
});

test("names that start with - can be typed", () => {
  plantCare("2026-05-01", "add", "--room=-x", "--", "-Fern", "7");
  assert.equal(plantCare("2026-05-01", "water", "--", "-Fern").status, 0);
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-08  -Fern (-x)\n");
});

test("an interval of 0 keeps its message", () => {
  const { status, stderr } = plantCare("2026-05-01", "add", "Monstera", "0");
  assert.equal(status, 1);
  assert.equal(stderr, "The interval is a whole number of days, at least 1\n");
});

test("move puts a plant in another room, silently, and changes nothing else", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Hall");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "water", "Monstera");
  const { status, stdout, stderr } = plantCare("2026-05-02", "move", "Monstera", "Kitchen");
  assert.deepEqual([status, stdout, stderr], [0, "", ""]);
  assert.deepEqual(saved(), [
    { name: "Monstera", interval: 7, lastWatered: "2026-05-01", room: "Kitchen" },
    { name: "Cactus", interval: 30, lastWatered: null },
  ]);
});

test("move gives a first room, also to a plant saved before rooms existed, and accepts the same room again", () => {
  writeFileSync(path.join(folder, "plants.json"), '[{ "name": "Monstera", "interval": 7, "lastWatered": "2026-04-01" }]');
  assert.equal(plantCare("2026-05-01", "move", "Monstera", " Kitchen ").status, 0);
  assert.equal(plantCare("2026-05-01", "move", "Monstera", " Kitchen ").status, 0);
  assert.deepEqual(saved(), [{ name: "Monstera", interval: 7, lastWatered: "2026-04-01", room: " Kitchen " }]);
});

test("moving an unknown plant is refused", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const before = saved();
  const { status, stdout, stderr } = plantCare("2026-05-01", "move", "Ficus", "Hall");
  assert.deepEqual([status, stdout, stderr], [1, "", "There is no Ficus\n"]);
  assert.deepEqual(saved(), before);
});

test("a plant whose name starts with - can be moved", () => {
  plantCare("2026-05-01", "add", "--", "-Fern", "7");
  assert.equal(plantCare("2026-05-01", "move", "--", "-Fern", "Kitchen").status, 0);
  assert.equal(saved()[0].room, "Kitchen");
});

test("a plant can be moved to a room whose name starts with -", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  assert.equal(plantCare("2026-05-01", "move", "--", "Monstera", "-x").status, 0);
  assert.equal(saved()[0].room, "-x");
});
