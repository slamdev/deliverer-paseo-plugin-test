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

function plantsFile() {
  return readFileSync(path.join(folder, "plants.json"), "utf8");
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
  const added = plantCare("2026-05-08", "add", "Monstera", "7", "--room", "Living room");
  assert.equal(added.status, 0);
  assert.equal(added.stdout + added.stderr, "");
  plantCare("2026-05-08", "add", "Cactus", "30");
  plantCare("2026-05-08", "add", "Fern", "3", "--room", "-1st floor");
  assert.equal(
    plantCare("2026-05-08", "list").stdout,
    "2026-05-08  Monstera (Living room)\n2026-05-08  Cactus\n2026-05-08  Fern (-1st floor)\n",
  );
});

test("a missing, blank or unquoted room name is refused with the usage text", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const before = plantsFile();
  const refused = [
    ["add", "Ficus", "7", "--room"],
    ["add", "Ficus", "7", "--room", ""],
    ["add", "Ficus", "7", "--room", "  "],
    ["add", "Ficus", "7", "--room", "Living", "room"],
    // The arguments are checked before a taken name and a wrong interval.
    ["add", "Monstera", "7", "--room"],
    ["add", "Ficus", "-3", "--room", ""],
  ];
  for (const args of refused) {
    const { status, stdout, stderr } = plantCare("2026-05-01", ...args);
    assert.equal(status, 1, args.join(" "));
    assert.equal(stdout, "");
    assert.match(stderr, /^plant-care add <name> <days> \[--room <room>\] /, args.join(" "));
    assert.equal(plantsFile(), before);
  }
});

test("a watered plant keeps its room, and due prints names only", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  assert.equal(plantCare("2026-05-01", "due").stdout, "Monstera\n");
  plantCare("2026-05-01", "water", "Monstera");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-08  Monstera (Kitchen)\n");
  assert.equal(plantCare("2026-05-08", "due").stdout, "Monstera\n");
});

test("with a valid room, a taken name and a wrong interval are refused as before", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const before = plantsFile();
  const refused = [
    [["add", "Monstera", "3", "--room", "Kitchen"], "Monstera is there already\n"],
    [["add", "Ficus", "-3", "--room", "Kitchen"], "The interval is a whole number of days, at least 1\n"],
    [["add", "Ficus", "-3"], "The interval is a whole number of days, at least 1\n"],
  ];
  for (const [args, message] of refused) {
    const { status, stderr } = plantCare("2026-05-01", ...args);
    assert.equal(status, 1, args.join(" "));
    assert.equal(stderr, message);
    assert.equal(plantsFile(), before);
  }
});

test("extra words are ignored on add and water, and so is --room out of its place", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "please", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30", "--room=Kitchen");
  plantCare("2026-05-01", "water", "Monstera", "--room", "Kitchen");
  plantCare("2026-05-01", "water", "Cactus", "now");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-08  Monstera\n2026-05-31  Cactus\n");
});

test("a plant whose name starts with - can be added and watered", () => {
  plantCare("2026-05-01", "add", "--room", "7");
  plantCare("2026-05-01", "water", "--room");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-08  --room\n");
});

test("a watered plant is moved from room to room and keeps its next watering date", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  // A first room, another room, and the room it is already in.
  for (const room of ["Kitchen", "Living room", "Living room"]) {
    const moved = plantCare("2026-05-02", "move", "Monstera", room);
    assert.equal(moved.status, 0, room);
    assert.equal(moved.stdout + moved.stderr, "");
    assert.equal(plantCare("2026-05-02", "list").stdout, `2026-05-08  Monstera (${room})\n`);
  }
});

test("a refused move says why and changes nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const before = plantsFile();
  const usage = /^plant-care add <name> <days> \[--room <room>\] /;
  const refused = [
    [["move"], usage],
    [["move", "Monstera"], usage],
    [["move", "Monstera", ""], usage],
    [["move", "Monstera", "  "], usage],
    [["move", "Monstera", "Living", "room"], usage],
    [["move", "Monstera", "--room", "Kitchen"], usage],
    // The arguments are checked before the plant.
    [["move", "Ficus"], usage],
    [["move", "Ficus", "Kitchen"], /^There is no Ficus\n$/],
  ];
  for (const [args, message] of refused) {
    const { status, stdout, stderr } = plantCare("2026-05-01", ...args);
    assert.equal(status, 1, args.join(" "));
    assert.equal(stdout, "");
    assert.match(stderr, message, args.join(" "));
    assert.equal(plantsFile(), before);
  }
});

test("a plant whose name starts with - can be moved, also to a room whose name does", () => {
  plantCare("2026-05-01", "add", "--room", "7");
  plantCare("2026-05-01", "move", "--room", "--room");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  --room (--room)\n");
});
