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

test("the list shows a plant's room after its name", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Living room");
  plantCare("2026-05-01", "add", "Cactus", "30");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Living room)\n2026-05-01  Cactus\n");
});

// A refusal shows the usage text on standard error only, and changes no plant.
function assertRefused(...args) {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Office");
  const { status, stdout, stderr } = plantCare("2026-05-01", ...args);
  assert.equal(status, 1);
  assert.equal(stdout, "");
  assert.match(stderr, /^plant-care add <name> <days> \[--room <room>\] /);
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Office)\n");
}

test("extra words are refused", () => {
  assertRefused("list", "Kitchen");
});

test("missing words are refused", () => {
  assertRefused("add", "Ficus");
});

test("an unknown option is refused", () => {
  assertRefused("due", "--all");
});

test("--room without a value is refused", () => {
  assertRefused("add", "Ficus", "7", "--room");
});

test("an empty room name is refused", () => {
  assertRefused("add", "Ficus", "7", "--room=");
});

test("a word that starts with - counts as an option", () => {
  assertRefused("add", "Ficus", "-3");
});

test("--room=Kitchen gives the room, and --room may stand before the words", () => {
  plantCare("2026-05-01", "add", "--room=Kitchen", "Basil", "2");
  plantCare("2026-05-01", "add", "--room", "Office", "Cactus", "30");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Basil (Kitchen)\n2026-05-01  Cactus (Office)\n");
});

test("names that start with - are given after -- and with --room=", () => {
  plantCare("2026-05-01", "add", "--room=-Name", "--", "-Fern", "7");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  -Fern (-Name)\n");
});

test("water reads its input as before", () => {
  plantCare("2026-05-01", "add", "--", "-Fern", "7");
  assert.equal(plantCare("2026-05-01", "water", "-Fern", "now").status, 0);
  assert.equal(plantCare("2026-05-01", "due").stdout, "");
});

test("watering a plant keeps its room", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Living room");
  plantCare("2026-05-01", "water", "Monstera");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-08  Monstera (Living room)\n");
});

test("adding an existing plant again leaves its room as it is", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Office");
  const { status, stderr } = plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  assert.equal(status, 1);
  assert.equal(stderr, "Monstera is there already\n");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Office)\n");
});

test("an empty plant name is refused", () => {
  assertRefused("add", "", "7");
});

test("an interval that is not a whole number of at least 1 has its own message", () => {
  for (const days of ["0", "abc"]) {
    const { status, stderr } = plantCare("2026-05-01", "add", "Monstera", days);
    assert.equal(status, 1);
    assert.equal(stderr, "The interval is a whole number of days, at least 1\n");
  }
});

test("list --room shows only the plants in that room, in the order of the list", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30", "--room", "Office");
  plantCare("2026-05-01", "add", "Fern", "3");
  plantCare("2026-05-01", "add", "Basil", "2", "--room", "Kitchen");
  const { status, stdout } = plantCare("2026-05-01", "list", "--room", "Kitchen");
  assert.equal(status, 0);
  assert.equal(stdout, "2026-05-01  Monstera (Kitchen)\n2026-05-01  Basil (Kitchen)\n");
});

test("due --room shows only the names of the due plants in that room", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Basil", "2", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30", "--room", "Office");
  plantCare("2026-05-01", "add", "Fern", "3");
  plantCare("2026-05-01", "water", "Basil");
  const { status, stdout } = plantCare("2026-05-02", "due", "--room", "Kitchen");
  assert.equal(status, 0);
  assert.equal(stdout, "Monstera\n");
});

test("--room=Kitchen works on list and due", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30", "--room", "Office");
  assert.equal(plantCare("2026-05-01", "list", "--room=Kitchen").stdout, "2026-05-01  Monstera (Kitchen)\n");
  assert.equal(plantCare("2026-05-01", "due", "--room=Kitchen").stdout, "Monstera\n");
});

test("room names are matched exactly", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Basil", "2", "--room", "kitchen");
  assert.equal(plantCare("2026-05-01", "list", "--room", "kitchen").stdout, "2026-05-01  Basil (kitchen)\n");
  assert.equal(plantCare("2026-05-01", "due", "--room", "Kitchen").stdout, "Monstera\n");
});

test("a room that no plant is in prints nothing and succeeds", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  for (const command of ["list", "due"]) {
    const { status, stdout, stderr } = plantCare("2026-05-01", command, "--room", "Attic");
    assert.deepEqual({ status, stdout, stderr }, { status: 0, stdout: "", stderr: "" });
  }
});

test("list and due refuse --room without a value and an empty room name", () => {
  assertRefused("list", "--room");
  assertRefused("list", "--room=");
  assertRefused("due", "--room");
  assertRefused("due", "--room=");
});

test("move gives a plant its first room and prints nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const { status, stdout, stderr } = plantCare("2026-05-01", "move", "Monstera", "Kitchen");
  assert.equal(status, 0);
  assert.equal(stdout, "");
  assert.equal(stderr, "");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Kitchen)\n");
});

test("moving an unknown plant is refused", () => {
  const { status, stdout, stderr } = plantCare("2026-05-01", "move", "Ficus", "Kitchen");
  assert.equal(status, 1);
  assert.equal(stdout, "");
  assert.equal(stderr, "There is no Ficus\n");
});

test("a move changes only the room, not the watering date or the order", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Office");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "water", "Monstera");
  plantCare("2026-05-02", "move", "Monstera", "Living room");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-08  Monstera (Living room)\n2026-05-02  Cactus\n");
});

test("moving a plant to the room it is in succeeds", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Office");
  const { status, stdout, stderr } = plantCare("2026-05-01", "move", "Monstera", "Office");
  assert.equal(status, 0);
  assert.equal(stdout, "");
  assert.equal(stderr, "");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Office)\n");
});

test("move refuses extra words", () => {
  assertRefused("move", "Monstera", "Living", "room");
});

test("move refuses a missing room name", () => {
  assertRefused("move", "Monstera");
});

test("move refuses an empty room name", () => {
  assertRefused("move", "Monstera", "");
});

test("move refuses --room", () => {
  assertRefused("move", "Monstera", "--room", "Kitchen");
});

test("move refuses an unknown option", () => {
  assertRefused("move", "Monstera", "Kitchen", "--force");
});

test("the form of a move is checked before the plants", () => {
  assertRefused("move", "Ficus");
});

test("move takes names that start with - after --", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  assert.equal(plantCare("2026-05-01", "move", "Monstera", "--", "-Name").status, 0);
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (-Name)\n");
});

test("the usage text shows move", () => {
  assert.match(plantCare("2026-05-01").stderr, /^plant-care move <name> <room> /m);
});
