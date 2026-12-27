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

test("the list shows the room of a plant after its name, in the same order", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Living room");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "add", "Fern", "3", "--room", "Kitchen");
  assert.equal(
    plantCare("2026-05-01", "list").stdout,
    "2026-05-01  Monstera (Living room)\n2026-05-01  Cactus\n2026-05-01  Fern (Kitchen)\n",
  );
});

test("--room may stand before, between or after the other words", () => {
  plantCare("2026-05-01", "add", "--room", "Hall", "Monstera", "7");
  plantCare("2026-05-01", "add", "Cactus", "--room", "Study", "30");
  plantCare("2026-05-01", "add", "Fern", "3", "--room", "Kitchen");
  assert.equal(
    plantCare("2026-05-01", "list").stdout,
    "2026-05-01  Monstera (Hall)\n2026-05-01  Cactus (Study)\n2026-05-01  Fern (Kitchen)\n",
  );
});

const PLANTS_WITHOUT_ROOMS = `[{ "name": "Monstera", "interval": 7, "lastWatered": null }]\n`;

function savePlants(text) {
  writeFileSync(path.join(folder, "plants.json"), text);
}

function savedPlants() {
  return readFileSync(path.join(folder, "plants.json"), "utf8");
}

test("list, due and water work on plants saved without rooms", () => {
  savePlants(PLANTS_WITHOUT_ROOMS);
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera\n");
  assert.equal(plantCare("2026-05-01", "due").stdout, "Monstera\n");
  assert.equal(plantCare("2026-05-01", "water", "Monstera").status, 0);
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-08  Monstera\n");
});

test("a watered plant keeps its room", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "water", "Monstera");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-08  Monstera (Kitchen)\n");
});

const REFUSED = {
  "a missing word": [["add"], ["add", "Fern"], ["add", "Fern", "--room", "Hall"], ["water"], ["move"], ["move", "Monstera"]],
  "a word too many": [
    ["add", "Fern", "3", "Kitchen"],
    ["water", "Monstera", "now"],
    ["water", "Ficus", "now"],
    ["move", "Monstera", "Living", "room"],
    ["list", "Kitchen"],
    ["due", "Kitchen"],
    ["list", "--room", "Hall", "now"],
    ["due", "--room", "Hall", "now"],
  ],
  "--room where it is not taken": [
    ["water", "Monstera", "--room", "Hall"],
    ["water", "--room", "Monstera"],
    ["move", "Monstera", "--room", "Hall"],
    ["move", "Monstera", "Kitchen", "--room", "Hall"],
    ["move", "Monstera", "Kitchen", "--room"],
  ],
  "--room without a word after it": [["add", "Fern", "3", "--room"], ["list", "--room"], ["due", "--room"]],
  "--room more than once": [
    ["add", "Fern", "3", "--room", "Hall", "--room", "Study"],
    ["add", "Fern", "3", "--room", "--room"],
    ["add", "--room", "--room", "Fern", "3"],
    ["list", "--room", "Hall", "--room", "Study"],
    ["list", "--room", "--room"],
    ["due", "--room", "Hall", "--room", "Study"],
    ["due", "--room", "--room"],
  ],
  "a blank room name": [
    ["add", "Fern", "3", "--room", ""],
    ["add", "Fern", "3", "--room", " \t"],
    ["list", "--room", ""],
    ["list", "--room", " \t"],
    ["due", "--room", ""],
    ["due", "--room", " \t"],
    ["move", "Monstera", ""],
    ["move", "Monstera", " \t"],
  ],
  "a word that starts with --room=": [
    ["add", "--room=Kitchen", "3"],
    ["add", "Fern", "--room=Kitchen"],
    ["add", "Fern", "3", "--room=Kitchen"],
    ["add", "Cactus", "5", "--room", "--room=Hall"],
    ["water", "--room=Kitchen"],
    ["water", "Monstera", "--room="],
    ["move", "Monstera", "--room=Kitchen"],
    ["move", "--room=Kitchen", "Hall"],
    ["list", "--room=Kitchen"],
    ["due", "--room=Kitchen"],
    ["list", "--room", "--room=Hall"],
    ["due", "--room", "--room=Hall"],
    ["--room=Kitchen", "list"],
  ],
};

for (const [mistake, commands] of Object.entries(REFUSED)) {
  test(`${mistake} is refused with the usage text, and nothing changes`, () => {
    savePlants(PLANTS_WITHOUT_ROOMS);
    for (const words of commands) {
      const { status, stdout, stderr } = plantCare("2026-05-01", ...words);
      const line = JSON.stringify(words);
      assert.match(stderr, /^plant-care add <name> <days> \[--room <room>\]/, line);
      assert.equal(stdout, "", line);
      assert.equal(status, 1, line);
      assert.equal(savedPlants(), PLANTS_WITHOUT_ROOMS, line);
    }
  });
}

function addPlantsInRooms() {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "add", "Fern", "3", "--room", "Hall");
  plantCare("2026-05-01", "add", "Basil", "2", "--room", "Kitchen");
}

test("list --room shows only the plants of that room, in the usual order and with the room", () => {
  addPlantsInRooms();
  assert.equal(
    plantCare("2026-05-01", "list", "--room", "Kitchen").stdout,
    "2026-05-01  Monstera (Kitchen)\n2026-05-01  Basil (Kitchen)\n",
  );
});

test("due --room prints only the names of the due plants of that room", () => {
  addPlantsInRooms();
  plantCare("2026-05-01", "water", "Monstera");
  assert.equal(plantCare("2026-05-02", "due", "--room", "Kitchen").stdout, "Basil\n");
});

test("a room name with different capitals does not match, and no match prints nothing", () => {
  addPlantsInRooms();
  for (const command of ["list", "due"]) {
    const { status, stdout, stderr } = plantCare("2026-05-01", command, "--room", "kitchen");
    assert.deepEqual({ status, stdout, stderr }, { status: 0, stdout: "", stderr: "" }, command);
  }
});

test("list and due without --room cover plants with and without a room", () => {
  addPlantsInRooms();
  assert.equal(
    plantCare("2026-05-01", "list").stdout,
    "2026-05-01  Monstera (Kitchen)\n2026-05-01  Cactus\n2026-05-01  Fern (Hall)\n2026-05-01  Basil (Kitchen)\n",
  );
  assert.equal(plantCare("2026-05-01", "due").stdout, "Monstera\nCactus\nFern\nBasil\n");
});

test("a moved plant is in its new room, and the move prints nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  const { status, stdout, stderr } = plantCare("2026-05-01", "move", "Monstera", "Living room");
  assert.deepEqual({ status, stdout, stderr }, { status: 0, stdout: "", stderr: "" });
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Living room)\n");
});

test("moving an unknown plant is refused, and nothing changes", () => {
  savePlants(PLANTS_WITHOUT_ROOMS);
  const { status, stdout, stderr } = plantCare("2026-05-01", "move", "Ficus", "Kitchen");
  assert.deepEqual({ status, stdout, stderr }, { status: 1, stdout: "", stderr: "There is no Ficus\n" });
  assert.equal(savedPlants(), PLANTS_WITHOUT_ROOMS);
});

test("a move gives a plant saved without rooms its first room", () => {
  savePlants(PLANTS_WITHOUT_ROOMS);
  assert.equal(plantCare("2026-05-01", "move", "Monstera", "Kitchen").status, 0);
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Kitchen)\n");
});

test("moving a plant to the room it is in changes nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  const before = savedPlants();
  assert.equal(plantCare("2026-05-01", "move", "Monstera", "Kitchen").status, 0);
  assert.equal(savedPlants(), before);
});

test("a moved plant is due on the same day as before", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  plantCare("2026-05-03", "move", "Monstera", "Kitchen");
  assert.equal(plantCare("2026-05-07", "due").stdout, "");
  assert.equal(plantCare("2026-05-08", "due").stdout, "Monstera\n");
});
