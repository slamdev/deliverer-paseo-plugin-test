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

test("the list shows the room of a plant after its name", () => {
  const { status, stdout } = plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  assert.equal(status, 0);
  assert.equal(stdout, "");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "water", "Cactus");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-02  Monstera (Kitchen)\n2026-05-31  Cactus\n");
});

test("a room of several words may stand before the plant", () => {
  plantCare("2026-05-01", "add", "--room", "Living Room", "Monstera", "7");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Living Room)\n");
});

test("a room name is kept as typed, even if it begins with a dash", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "- attic ");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (- attic )\n");
});

test("--room may also stand before the command", () => {
  const { status, stdout } = plantCare("2026-05-01", "--room", "Kitchen", "add", "Monstera", "7");
  assert.equal(status, 0);
  assert.equal(stdout, "");
  plantCare("2026-05-01", "add", "Cactus", "30");
  assert.equal(plantCare("2026-05-01", "--room", "Kitchen", "list").stdout, "2026-05-01  Monstera (Kitchen)\n");
  assert.equal(plantCare("2026-05-01", "--room", "Kitchen", "due").stdout, "Monstera\n");
});

test("an interval below 1 is refused, also one that begins with a dash", () => {
  const { status, stderr } = plantCare("2026-05-01", "add", "M", "-3");
  assert.equal(status, 1);
  assert.equal(stderr, "The interval is a whole number of days, at least 1\n");
});

test("--room without a name or with an empty one is refused, whatever the command", () => {
  const commands = [["add", "Monstera", "7"], ["list"], ["water", "Monstera"], ["prune"], []];
  for (const command of commands) {
    for (const room of [["--room"], ["--room", ""]]) {
      const { status, stderr } = plantCare("2026-05-01", ...command, ...room);
      assert.equal(status, 1);
      assert.equal(stderr, "--room needs the name of a room\n");
    }
  }
  assert.equal(plantCare("2026-05-01", "list").stdout, "");
});

test("a moved plant is listed in its new room, and the move prints nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  const { status, stdout, stderr } = plantCare("2026-05-01", "move", "Monstera", "Bath");
  assert.equal(status, 0);
  assert.equal(stdout, "");
  assert.equal(stderr, "");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Bath)\n");
});

test("moving an unknown plant is refused", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const { status, stderr } = plantCare("2026-05-01", "move", "Ficus", "Bath");
  assert.equal(status, 1);
  assert.equal(stderr, "There is no Ficus\n");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera\n");
});

test("a move changes only the room, not the next watering or the order of the list", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "water", "Monstera");
  plantCare("2026-05-02", "move", "Monstera", "Bath");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-08  Monstera (Bath)\n2026-05-02  Cactus\n");
});

test("moving a plant to the room it is in leaves the list as it was", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  const { status, stdout } = plantCare("2026-05-01", "move", "Monstera", "Kitchen");
  assert.equal(status, 0);
  assert.equal(stdout, "");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Kitchen)\n");
});

test("move without a name or a room, or with an empty one, prints the help text", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  const help = plantCare("2026-05-01").stderr;
  assert.match(help, /^plant-care move <name> <room>/m);
  const commands = [["move"], ["move", "Monstera"], ["move", "", "Bath"], ["move", "Monstera", ""], ["move", "Monstera", "--room", "Bath"]];
  for (const command of commands) {
    const { status, stderr } = plantCare("2026-05-01", ...command);
    assert.equal(status, 1);
    assert.equal(stderr, help);
    assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Kitchen)\n");
  }
});

// Two plants in the kitchen, of which Basil was watered, one in the bath and one without a room.
function addPlantsInRooms() {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "add", "Fern", "3", "--room", "Bath");
  plantCare("2026-05-01", "add", "Basil", "2", "--room", "Kitchen");
  plantCare("2026-05-01", "water", "Basil");
}

test("the list of one room shows only its plants, with the same lines and in the same order", () => {
  addPlantsInRooms();
  const { status, stdout } = plantCare("2026-05-02", "list", "--room", "Kitchen");
  assert.equal(status, 0);
  assert.equal(stdout, "2026-05-02  Monstera (Kitchen)\n2026-05-03  Basil (Kitchen)\n");
});

test("the due plants of one room are only those of that room that are due, by name", () => {
  addPlantsInRooms();
  const { status, stdout } = plantCare("2026-05-02", "due", "--room", "Kitchen");
  assert.equal(status, 0);
  assert.equal(stdout, "Monstera\n");
});

test("rooms are compared exactly, and a room with no plants in it shows nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  for (const command of ["list", "due"]) {
    for (const room of ["kitchen", "Attic"]) {
      const { status, stdout, stderr } = plantCare("2026-05-01", command, "--room", room);
      assert.equal(status, 0);
      assert.equal(stdout, "");
      assert.equal(stderr, "");
    }
  }
});

test("without --room, list and due show all plants, and surplus words are ignored", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30");
  assert.equal(plantCare("2026-05-01", "due").stdout, "Monstera\nCactus\n");
  assert.equal(plantCare("2026-05-01", "list", "Kitchen").stdout, "2026-05-01  Monstera (Kitchen)\n2026-05-01  Cactus\n");
});
