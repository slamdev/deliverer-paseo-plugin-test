import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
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

test("a plant added in a room is listed with it", () => {
  plantCare("2026-05-08", "add", "Monstera", "7", "--room", "Kitchen");
  assert.equal(plantCare("2026-05-08", "list").stdout, "2026-05-08  Monstera (Kitchen)\n");
});

test("a missing or empty room name shows the usage text and saves nothing", () => {
  plantCare("2026-05-01", "add", "Cactus", "30");
  for (const args of [
    ["add", "Monstera", "7", "--room"],
    ["add", "Monstera", "7", "--room", ""],
    ["add", "Cactus", "7", "--room"],
    ["add", "Cactus", "0", "--room", ""],
  ]) {
    const { status, stdout, stderr } = plantCare("2026-05-01", ...args);
    assert.equal(status, 1);
    assert.equal(stdout, "");
    assert.match(stderr, /^plant-care add <name> <days> \[--room <room>\]/);
  }
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Cactus\n");
});

test("a room name of several words is kept as typed", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", " Living room");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera ( Living room)\n");
});

test("plants with and without a room stay in the order of adding", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "add", "Aloe", "14", "--room", "Bathroom");
  assert.equal(
    plantCare("2026-05-01", "list").stdout,
    "2026-05-01  Monstera (Kitchen)\n2026-05-01  Cactus\n2026-05-01  Aloe (Bathroom)\n",
  );
});

test("watering a plant keeps its room", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "water", "Monstera");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-08  Monstera (Kitchen)\n");
});

test("due prints plain names, also for plants in a room", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  assert.equal(plantCare("2026-05-01", "due").stdout, "Monstera\n");
});

test("a plants file saved before rooms existed works", () => {
  writeFileSync(path.join(folder, "plants.json"), '[{ "name": "Cactus", "interval": 30, "lastWatered": null }]');
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Cactus\n");
  assert.equal(plantCare("2026-05-01", "due").stdout, "Cactus\n");
  plantCare("2026-05-01", "water", "Cactus");
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-31  Cactus\n2026-05-01  Monstera (Kitchen)\n");
});

test("a refused add keeps the message and the existing plant's room", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  const again = plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Bathroom");
  assert.equal(again.status, 1);
  assert.equal(again.stderr, "Monstera is there already\n");
  const invalid = plantCare("2026-05-01", "add", "Cactus", "0", "--room", "Bathroom");
  assert.equal(invalid.status, 1);
  assert.equal(invalid.stderr, "The interval is a whole number of days, at least 1\n");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Kitchen)\n");
});

test("other extra words are still ignored", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30", "--room=Kitchen");
  plantCare("2026-05-01", "water", "Cactus", "--room");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera\n2026-05-31  Cactus\n");
});

test("list --room shows only the plants of that room, in the order of adding", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "add", "Aloe", "14", "--room", "Bathroom");
  plantCare("2026-05-01", "add", "Fern", "3", "--room", "Kitchen");
  assert.equal(
    plantCare("2026-05-01", "list", "--room", "Kitchen").stdout,
    "2026-05-01  Monstera (Kitchen)\n2026-05-01  Fern (Kitchen)\n",
  );
});

test("due --room shows only the due plants of that room, as plain names", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "add", "Aloe", "14", "--room", "Bathroom");
  plantCare("2026-05-01", "add", "Fern", "3", "--room", "Kitchen");
  plantCare("2026-05-01", "water", "Fern");
  assert.equal(plantCare("2026-05-02", "due", "--room", "Kitchen").stdout, "Monstera\n");
});

test("list and due refuse a missing or empty room name with the usage text", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  for (const args of [
    ["list", "--room"],
    ["list", "--room", ""],
    ["due", "--room"],
    ["due", "--room", ""],
  ]) {
    const { status, stdout, stderr } = plantCare("2026-05-01", ...args);
    assert.equal(status, 1);
    assert.equal(stdout, "");
    assert.match(stderr, /^plant-care add <name> <days> \[--room <room>\]/);
  }
});

test("list and due filter by the exact room name, also of several words", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Living room");
  plantCare("2026-05-01", "add", "Fern", "3", "--room", "Living");
  assert.equal(plantCare("2026-05-01", "list", "--room", "Living room").stdout, "2026-05-01  Monstera (Living room)\n");
  assert.equal(plantCare("2026-05-01", "due", "--room", "Living room").stdout, "Monstera\n");
  for (const args of [
    ["list", "--room", "living room"],
    ["due", "--room", "living room"],
    ["list", "--room", "Bathroom"],
    ["due", "--room", "Bathroom"],
  ]) {
    const { status, stdout, stderr } = plantCare("2026-05-01", ...args);
    assert.equal(status, 0);
    assert.equal(stdout, "");
    assert.equal(stderr, "");
  }
});

test("list and due ignore other extra words around --room", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30");
  const all = "2026-05-01  Monstera (Kitchen)\n2026-05-01  Cactus\n";
  assert.equal(plantCare("2026-05-01", "list", "foo").stdout, all);
  assert.equal(plantCare("2026-05-01", "list", "--room=Kitchen").stdout, all);
  assert.equal(plantCare("2026-05-01", "list", "foo", "--room", "Kitchen").stdout, "2026-05-01  Monstera (Kitchen)\n");
  assert.equal(plantCare("2026-05-01", "due", "foo", "--room", "Kitchen").stdout, "Monstera\n");
});

test("move puts a plant in another room and prints nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  const { status, stdout, stderr } = plantCare("2026-05-01", "move", "Monstera", "Bedroom");
  assert.equal(status, 0);
  assert.equal(stdout, "");
  assert.equal(stderr, "");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Bedroom)\n");
});

test("moving an unknown plant is refused and saves nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  const { status, stdout, stderr } = plantCare("2026-05-01", "move", "Ficus", "Bedroom");
  assert.equal(status, 1);
  assert.equal(stdout, "");
  assert.equal(stderr, "There is no Ficus\n");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Kitchen)\n");
});

test("move gives a room to a plant saved before rooms existed, and keeps everything else", () => {
  writeFileSync(
    path.join(folder, "plants.json"),
    '[{ "name": "Cactus", "interval": 30, "lastWatered": "2026-05-01" }, { "name": "Aloe", "interval": 14, "lastWatered": null }]',
  );
  assert.equal(plantCare("2026-05-02", "move", "Cactus", "Bedroom").status, 0);
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-31  Cactus (Bedroom)\n2026-05-02  Aloe\n");
});

test("a move to the room the plant is already in is accepted", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  const { status, stdout, stderr } = plantCare("2026-05-01", "move", "Monstera", "Kitchen");
  assert.equal(status, 0);
  assert.equal(stdout, "");
  assert.equal(stderr, "");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Kitchen)\n");
});

test("move keeps a quoted room name as typed and ignores extra words after it", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "add", "Fern", "3");
  plantCare("2026-05-01", "move", "Monstera", "Living room");
  plantCare("2026-05-01", "move", "Fern", "Living", "room");
  assert.equal(
    plantCare("2026-05-01", "list").stdout,
    "2026-05-01  Monstera (Living room)\n2026-05-01  Fern (Living)\n",
  );
});

test("a room is empty for list and due after its last plant has moved away", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "move", "Monstera", "Bedroom");
  for (const command of ["list", "due"]) {
    const { status, stdout, stderr } = plantCare("2026-05-01", command, "--room", "Kitchen");
    assert.equal(status, 0);
    assert.equal(stdout, "");
    assert.equal(stderr, "");
  }
});

test("move without a room name shows the usage text and saves nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  for (const args of [
    ["move", "Monstera"],
    ["move", "Monstera", ""],
    ["move", "Ficus", ""],
  ]) {
    const { status, stdout, stderr } = plantCare("2026-05-01", ...args);
    assert.equal(status, 1);
    assert.equal(stdout, "");
    assert.match(stderr, /^plant-care add <name> <days>[^]*plant-care move <name> <room>/);
  }
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Kitchen)\n");
});

test("when --room is repeated, the first one counts for add, list and due", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen", "--room", "Bathroom");
  plantCare("2026-05-01", "add", "Aloe", "14", "--room", "Bathroom");
  assert.equal(
    plantCare("2026-05-01", "list").stdout,
    "2026-05-01  Monstera (Kitchen)\n2026-05-01  Aloe (Bathroom)\n",
  );
  assert.equal(
    plantCare("2026-05-01", "list", "--room", "Kitchen", "--room", "Bathroom").stdout,
    "2026-05-01  Monstera (Kitchen)\n",
  );
  assert.equal(plantCare("2026-05-01", "due", "--room", "Kitchen", "--room", "Bathroom").stdout, "Monstera\n");
});
