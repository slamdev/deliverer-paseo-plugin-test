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

test("a plant moved to another room is listed there", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  const { status, stdout, stderr } = plantCare("2026-05-01", "move", "Monstera", "Bedroom");
  assert.deepEqual([status, stdout, stderr], [0, "", ""]);
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Bedroom)\n");
});

test("a move gives a first room and keeps interval, last watering and order", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "water", "Monstera");
  plantCare("2026-05-02", "move", "Monstera", "Living room");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-08  Monstera (Living room)\n2026-05-02  Cactus\n");
});

test("a move to the current room succeeds and changes nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  const before = plantsFile();
  const { status, stdout, stderr } = plantCare("2026-05-02", "move", "Monstera", "Kitchen");
  assert.deepEqual([status, stdout, stderr], [0, "", ""]);
  assert.equal(plantsFile(), before);
});

test("moving an unknown plant is refused and changes nothing", () => {
  plantCare("2026-05-01", "add", "Cactus", "30");
  const before = plantsFile();
  const { status, stderr } = plantCare("2026-05-01", "move", "Ficus", "Kitchen");
  assert.equal(status, 1);
  assert.equal(stderr, "There is no Ficus\n");
  assert.equal(plantsFile(), before);
});

for (const [what, ...room] of [["without a room name"], ["with an empty room name", ""]]) {
  for (const plant of ["Monstera", "Ficus"]) {
    test(`move ${plant} ${what} gives the usage text and changes nothing`, () => {
      plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
      const before = plantsFile();
      const { status, stderr } = plantCare("2026-05-01", "move", plant, ...room);
      assert.equal(status, 1);
      assert.match(stderr, /^plant-care move <name> <room> /m);
      assert.equal(plantsFile(), before);
    });
  }
}

test("the list shows the room of a plant that was added in one", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "water", "Cactus");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-02  Monstera (Kitchen)\n2026-05-31  Cactus\n");
});

test("a room name with spaces is shown whole, and watering keeps it", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Living room");
  plantCare("2026-05-01", "water", "Monstera");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-08  Monstera (Living room)\n");
});

test("due shows only the name of a plant in a room", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  assert.equal(plantCare("2026-05-01", "due").stdout, "Monstera\n");
});

for (const [what, ...room] of [["a missing", "--room"], ["an empty", "--room", ""]]) {
  test(`${what} room name is refused and changes nothing`, () => {
    plantCare("2026-05-01", "add", "Cactus", "30");
    const before = plantsFile();
    const { status, stderr } = plantCare("2026-05-01", "add", "Monstera", "7", ...room);
    assert.equal(status, 1);
    assert.match(stderr, /^plant-care add <name> <days> \[--room <room>\]/);
    assert.equal(plantsFile(), before);
  });
}

for (const [how, ...room] of [["without a room"], ["with a room", "--room", "Kitchen"]]) {
  test(`an interval below 1 is refused for a plant ${how}`, () => {
    plantCare("2026-05-01", "add", "Cactus", "30");
    const before = plantsFile();
    const { status, stderr } = plantCare("2026-05-01", "add", "Monstera", "-1", ...room);
    assert.equal(status, 1);
    assert.equal(stderr, "The interval is a whole number of days, at least 1\n");
    assert.equal(plantsFile(), before);
  });
}

test("list --room shows only the plants in that room, as list does", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "add", "Fern", "3", "--room", "kitchen");
  plantCare("2026-05-01", "add", "Basil", "2", "--room", "Kitchen");
  plantCare("2026-05-01", "water", "Basil");
  const { stdout } = plantCare("2026-05-02", "list", "--room", "Kitchen");
  assert.equal(stdout, "2026-05-02  Monstera (Kitchen)\n2026-05-03  Basil (Kitchen)\n");
});

test("due --room shows only the names of the due plants in that room", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "add", "Fern", "3", "--room", "kitchen");
  plantCare("2026-05-01", "add", "Basil", "2", "--room", "Kitchen");
  plantCare("2026-05-01", "water", "Basil");
  assert.equal(plantCare("2026-05-02", "due", "--room", "Kitchen").stdout, "Monstera\n");
});

for (const command of ["list", "due"]) {
  test(`${command} of a room with no plants prints nothing and succeeds`, () => {
    plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
    const { status, stdout, stderr } = plantCare("2026-05-01", command, "--room", "Bathroom");
    assert.deepEqual({ status, stdout, stderr }, { status: 0, stdout: "", stderr: "" });
  });

  for (const [what, ...room] of [["a missing", "--room"], ["an empty", "--room", ""]]) {
    test(`${command} with ${what} room name is refused and changes nothing`, () => {
      plantCare("2026-05-01", "add", "Cactus", "30");
      const before = plantsFile();
      const { status, stdout, stderr } = plantCare("2026-05-01", command, ...room);
      assert.equal(status, 1);
      assert.equal(stdout, "");
      assert.match(stderr, /^plant-care add <name>/);
      assert.equal(plantsFile(), before);
    });
  }
}

test("a room with plants but none due prints nothing and succeeds", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "water", "Monstera");
  const { status, stdout } = plantCare("2026-05-02", "due", "--room", "Kitchen");
  assert.deepEqual({ status, stdout }, { status: 0, stdout: "" });
});
