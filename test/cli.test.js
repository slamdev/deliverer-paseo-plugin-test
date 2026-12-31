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

test("a plant in a room is shown with its room", () => {
  const added = plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Living room");
  assert.equal(added.status, 0);
  assert.equal(added.stdout, "");
  assert.equal(added.stderr, "");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-02  Monstera (Living room)\n");
  assert.equal(plantCare("2026-05-02", "due").stdout, "Monstera (Living room)\n");
});

for (const [what, ...option] of [["missing", "--room"], ["empty", "--room", ""]]) {
  test(`adding a plant with ${what === "empty" ? "an" : "a"} ${what} room name gives the usage text and adds nothing`, () => {
    const { status, stderr } = plantCare("2026-05-01", "add", "Monstera", "7", ...option);
    assert.equal(status, 1);
    assert.match(stderr, /^plant-care add <name> <days> \[--room <room>\]/);
    assert.equal(plantCare("2026-05-01", "list").stdout, "");
  });
}

test("plants with and without a room are shown in the order in which they were added", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Living room");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "add", "Fern", "3", "--room", "Living room");
  assert.equal(
    plantCare("2026-05-01", "list").stdout,
    "2026-05-01  Monstera (Living room)\n2026-05-01  Cactus\n2026-05-01  Fern (Living room)\n",
  );
  assert.equal(plantCare("2026-05-01", "due").stdout, "Monstera (Living room)\nCactus\nFern (Living room)\n");
});

test("a second plant of the same name is refused even in another room", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  const { status, stderr } = plantCare("2026-05-01", "add", "Monstera", "3", "--room", "Bathroom");
  assert.equal(status, 1);
  assert.equal(stderr, "Monstera is there already\n");
});

test("watering a plant keeps its room", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "water", "Monstera");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-08  Monstera (Kitchen)\n");
});

test("a plants.json without rooms works with list, due and water", () => {
  const plants = [{ name: "Monstera", interval: 7, lastWatered: null }];
  writeFileSync(path.join(folder, "plants.json"), JSON.stringify(plants));
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera\n");
  assert.equal(plantCare("2026-05-01", "due").stdout, "Monstera\n");
  assert.equal(plantCare("2026-05-01", "water", "Monstera").status, 0);
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-08  Monstera\n");
});

test("moving a plant to another room shows it in the new room", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  const moved = plantCare("2026-05-01", "move", "Monstera", "Living room");
  assert.equal(moved.status, 0);
  assert.equal(moved.stdout, "");
  assert.equal(moved.stderr, "");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Living room)\n");
});

test("moving an unknown plant is refused", () => {
  const { status, stderr } = plantCare("2026-05-01", "move", "Ficus", "Kitchen");
  assert.equal(status, 1);
  assert.equal(stderr, "There is no Ficus\n");
});

for (const [what, ...room] of [["missing"], ["empty", ""]]) {
  test(`moving a plant with ${what === "empty" ? "an" : "a"} ${what} room name gives the usage text and moves nothing`, () => {
    plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
    for (const name of ["Monstera", "Ficus"]) {
      const { status, stderr } = plantCare("2026-05-01", "move", name, ...room);
      assert.equal(status, 1);
      assert.match(stderr, /^plant-care add <name>.*\n(.*\n)*plant-care move <name> <room> /);
    }
    assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Kitchen)\n");
  });
}

test("moving gives a first room to a plant from a plants.json without rooms", () => {
  const plants = [{ name: "Monstera", interval: 7, lastWatered: null }];
  writeFileSync(path.join(folder, "plants.json"), JSON.stringify(plants));
  assert.equal(plantCare("2026-05-01", "move", "Monstera", "Kitchen").status, 0);
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Kitchen)\n");
});

test("moving a plant to the room it is already in succeeds", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  assert.equal(plantCare("2026-05-01", "move", "Monstera", "Kitchen").status, 0);
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Kitchen)\n");
});

for (const [which, ...option] of [
  ["a first"],
  ["another", "--room", "Balcony"],
  ["the same", "--room", "Kitchen"],
]) {
  test(`a plant moved to ${which} room keeps its interval, last watering and place in the list`, () => {
    plantCare("2026-05-01", "add", "Monstera", "7", ...option);
    plantCare("2026-05-01", "add", "Cactus", "30");
    plantCare("2026-05-01", "water", "Monstera");
    plantCare("2026-05-02", "move", "Monstera", "Kitchen");
    assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-08  Monstera (Kitchen)\n2026-05-02  Cactus\n");
    plantCare("2026-05-08", "water", "Monstera");
    assert.equal(plantCare("2026-05-08", "list").stdout, "2026-05-15  Monstera (Kitchen)\n2026-05-08  Cactus\n");
  });
}

function addPlantsInRooms() {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "add", "Ivy", "5", "--room", "kitchen");
  plantCare("2026-05-01", "add", "Fern", "3", "--room", "Kitchen");
}

test("the list of one room shows only its plants, matching the name exactly", () => {
  addPlantsInRooms();
  assert.equal(
    plantCare("2026-05-01", "list", "--room", "Kitchen").stdout,
    "2026-05-01  Monstera (Kitchen)\n2026-05-01  Fern (Kitchen)\n",
  );
});

test("the due plants of one room leave out other rooms and plants that are not due", () => {
  addPlantsInRooms();
  plantCare("2026-05-01", "water", "Fern");
  assert.equal(plantCare("2026-05-02", "due", "--room", "Kitchen").stdout, "Monstera (Kitchen)\n");
});

for (const command of ["list", "due"]) {
  test(`${command} of a room that no plant is in prints nothing and succeeds`, () => {
    plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
    const { status, stdout, stderr } = plantCare("2026-05-01", command, "--room", "Bathroom");
    assert.equal(status, 0);
    assert.equal(stdout, "");
    assert.equal(stderr, "");
  });

  for (const [what, ...option] of [["a missing", "--room"], ["an empty", "--room", ""]]) {
    test(`${command} with ${what} room name gives the usage text`, () => {
      plantCare("2026-05-01", "add", "Monstera", "7");
      const { status, stdout, stderr } = plantCare("2026-05-01", command, ...option);
      assert.equal(status, 1);
      assert.equal(stdout, "");
      assert.match(stderr, /plant-care list \[--room <room>\]/);
      assert.match(stderr, /plant-care due \[--room <room>\]/);
    });
  }
}

test("a number of days that starts with - gives the usage text and adds nothing", () => {
  const { status, stderr } = plantCare("2026-05-01", "add", "Monstera", "-1");
  assert.equal(status, 1);
  assert.match(stderr, /^plant-care add <name> <days> \[--room <room>\]/);
  assert.equal(plantCare("2026-05-01", "list").stdout, "");
});

test("watering with --room waters the plant and leaves its room as it was", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Bathroom");
  const { status, stderr } = plantCare("2026-05-01", "water", "Monstera", "--room", "Kitchen");
  assert.equal(status, 0);
  assert.equal(stderr, "");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-08  Monstera (Bathroom)\n");
});
