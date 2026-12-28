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

test("the list shows the room of a plant that is in one", () => {
  const added = plantCare("2026-05-02", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-02", "add", "Cactus", "30");
  assert.equal(added.status, 0);
  assert.equal(added.stdout, "");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-02  Monstera (Kitchen)\n2026-05-02  Cactus\n");
});

test("an empty room name is refused with the usage text", () => {
  plantCare("2026-05-02", "add", "Cactus", "30");
  const { status, stdout, stderr } = plantCare("2026-05-02", "add", "Monstera", "7", "--room", "");
  assert.equal(status, 1);
  assert.equal(stdout, "");
  assert.match(stderr, /^plant-care add <name> <days> \[--room <room>\]/);
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-02  Cactus\n");
});

test("the room of a plant may be named anywhere after the command, in several words", () => {
  plantCare("2026-05-02", "add", "--room", "Living room", "Monstera", "7");
  plantCare("2026-05-02", "add", "Cactus", "--room=Kitchen", "30");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-02  Monstera (Living room)\n2026-05-02  Cactus (Kitchen)\n");
});

test("due shows no room", () => {
  plantCare("2026-05-02", "add", "Monstera", "7", "--room", "Kitchen");
  assert.equal(plantCare("2026-05-02", "due").stdout, "Monstera\n");
});

for (const [what, args] of [
  ["--room with nothing after it", ["add", "Monstera", "7", "--room"]],
  ["an unknown option", ["add", "Monstera", "7", "--pot", "clay"]],
  ["an interval with a minus sign", ["add", "Monstera", "-3"]],
]) {
  test(`${what} is refused`, () => {
    plantCare("2026-05-02", "add", "Cactus", "30");
    const { status, stdout, stderr } = plantCare("2026-05-02", ...args);
    assert.equal(status, 1);
    assert.equal(stdout, "");
    assert.notEqual(stderr, "");
    assert.doesNotMatch(stderr, /^\s+at /m);
    assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-02  Cactus\n");
  });
}

test("surplus words and a room are ignored by water", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  assert.equal(plantCare("2026-05-01", "water", "Monstera", "now", "--room", "Bedroom").status, 0);
  assert.equal(plantCare("2026-05-02", "list", "extra").stdout, "2026-05-08  Monstera (Kitchen)\n");
});

test("a plant that is in a room can be moved to another", () => {
  plantCare("2026-05-02", "add", "Cactus", "30", "--room", "Kitchen");
  const { status, stdout } = plantCare("2026-05-02", "move", "Cactus", "Bedroom");
  assert.equal(status, 0);
  assert.equal(stdout, "");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-02  Cactus (Bedroom)\n");
});

test("moving an unknown plant is refused", () => {
  plantCare("2026-05-02", "add", "Cactus", "30");
  const { status, stdout, stderr } = plantCare("2026-05-02", "move", "Ficus", "Bedroom");
  assert.equal(status, 1);
  assert.equal(stdout, "");
  assert.equal(stderr, "There is no Ficus\n");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-02  Cactus\n");
});

for (const [what, args] of [
  ["without a room", ["move", "Cactus"]],
  ["with an empty room name", ["move", "Cactus", ""]],
]) {
  test(`move ${what} is refused with the usage text, which shows move`, () => {
    plantCare("2026-05-02", "add", "Cactus", "30", "--room", "Kitchen");
    const { status, stdout, stderr } = plantCare("2026-05-02", ...args);
    assert.equal(status, 1);
    assert.equal(stdout, "");
    assert.match(stderr, /^plant-care add /);
    assert.match(stderr, /^plant-care move <name> <room> /m);
    assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-02  Cactus (Kitchen)\n");
  });
}

test("a plant without a room can be given one, and keeps its interval, next watering and place in the list", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "add", "Fern", "3");
  plantCare("2026-05-01", "water", "Cactus");
  assert.equal(plantCare("2026-05-02", "move", "Cactus", "Living room").status, 0);
  assert.equal(
    plantCare("2026-05-02", "list").stdout,
    "2026-05-02  Monstera\n2026-05-31  Cactus (Living room)\n2026-05-02  Fern\n",
  );
  plantCare("2026-05-31", "water", "Cactus");
  assert.match(plantCare("2026-05-31", "list").stdout, /^2026-06-30  Cactus \(Living room\)$/m);
});

test("moving a plant to the room it is in changes nothing", () => {
  plantCare("2026-05-01", "add", "Cactus", "30", "--room", "Kitchen");
  plantCare("2026-05-01", "water", "Cactus");
  const { status, stdout } = plantCare("2026-05-02", "move", "Cactus", "Kitchen");
  assert.equal(status, 0);
  assert.equal(stdout, "");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-31  Cactus (Kitchen)\n");
});

test("surplus words and a room are ignored by move", () => {
  plantCare("2026-05-02", "add", "Cactus", "30");
  assert.equal(plantCare("2026-05-02", "move", "Cactus", "Bedroom", "now", "--room", "Kitchen").status, 0);
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-02  Cactus (Bedroom)\n");
});

test("the list of a room shows only the plants in it, in the order and format of the full list", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "add", "Fern", "3", "--room", "Bedroom");
  plantCare("2026-05-01", "add", "Basil", "2", "--room", "Kitchen");
  plantCare("2026-05-01", "water", "Basil");
  assert.equal(plantCare("2026-05-02", "list", "--room", "Kitchen").stdout, "2026-05-02  Monstera (Kitchen)\n2026-05-03  Basil (Kitchen)\n");
});

test("due for a room names only the due plants in it, without the room", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "add", "Fern", "3", "--room", "Bedroom");
  plantCare("2026-05-01", "add", "Basil", "2", "--room", "Kitchen");
  plantCare("2026-05-01", "water", "Basil");
  assert.equal(plantCare("2026-05-02", "due", "--room", "Kitchen").stdout, "Monstera\n");
  assert.equal(plantCare("2026-05-02", "due").stdout, "Monstera\nCactus\nFern\n");
});

for (const command of ["list", "due"]) {
  test(`${command} compares room names exactly`, () => {
    plantCare("2026-05-02", "add", "Monstera", "7", "--room", "Kitchen");
    const { status, stdout } = plantCare("2026-05-02", command, "--room", "kitchen");
    assert.equal(status, 0);
    assert.equal(stdout, "");
  });

  test(`${command} for a room that no plant is in prints nothing and succeeds`, () => {
    plantCare("2026-05-02", "add", "Cactus", "30");
    const { status, stdout, stderr } = plantCare("2026-05-02", command, "--room", "Attic");
    assert.equal(status, 0);
    assert.equal(stdout, "");
    assert.equal(stderr, "");
  });

  test(`${command} refuses an empty room name with the usage text`, () => {
    plantCare("2026-05-02", "add", "Cactus", "30");
    const { status, stdout, stderr } = plantCare("2026-05-02", command, "--room", "");
    assert.equal(status, 1);
    assert.equal(stdout, "");
    assert.match(stderr, new RegExp(`^plant-care ${command} \\[--room <room>\\]`, "m"));
    assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-02  Cactus\n");
  });

  test(`${command} refuses --room with nothing after it`, () => {
    plantCare("2026-05-02", "add", "Cactus", "30");
    const { status, stdout, stderr } = plantCare("2026-05-02", command, "--room");
    assert.equal(status, 1);
    assert.equal(stdout, "");
    assert.notEqual(stderr, "");
    assert.doesNotMatch(stderr, /^\s+at /m);
    assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-02  Cactus\n");
  });
}

test("water refuses an empty room name with the usage text", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const { status, stdout, stderr } = plantCare("2026-05-02", "water", "Monstera", "--room", "");
  assert.equal(status, 1);
  assert.equal(stdout, "");
  assert.match(stderr, /^plant-care add <name> <days> \[--room <room>\]/);
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-02  Monstera\n");
});

test("the room of a plant may be named before the command", () => {
  const { status } = plantCare("2026-05-02", "--room", "Kitchen", "add", "Monstera", "7");
  assert.equal(status, 0);
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-02  Monstera (Kitchen)\n");
});

for (const option of ["--help", "-h"]) {
  test(`${option} shows the usage text`, () => {
    const { status, stdout, stderr } = plantCare("2026-05-02", option);
    assert.equal(status, 1);
    assert.equal(stdout, "");
    assert.match(stderr, /^plant-care add <name> <days> \[--room <room>\]/);
  });
}
