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

test("the list shows the room of a plant that was added in one", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30", "--room", "Living room");
  plantCare("2026-05-01", "add", "Fern", "3");
  assert.equal(
    plantCare("2026-05-02", "list").stdout,
    "2026-05-02  Monstera  (Kitchen)\n2026-05-02  Cactus  (Living room)\n2026-05-02  Fern\n",
  );
});

test("--room may be written with = and may stand before the plant name", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room=Kitchen");
  plantCare("2026-05-01", "add", "--room", "Bathroom", "Fern", "3");
  assert.equal(
    plantCare("2026-05-01", "list").stdout,
    "2026-05-01  Monstera  (Kitchen)\n2026-05-01  Fern  (Bathroom)\n",
  );
});

test("watering keeps the room", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "water", "Monstera", "--room", "Bathroom");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-08  Monstera  (Kitchen)\n");
});

test("due prints only the names of plants in a room", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  assert.equal(plantCare("2026-05-01", "due").stdout, "Monstera\n");
});

test("plants stored without a room are listed, due and watered as before", () => {
  writeFileSync(path.join(folder, "plants.json"), '[{ "name": "Monstera", "interval": 7, "lastWatered": null }]\n');
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera\n");
  assert.equal(plantCare("2026-05-01", "due").stdout, "Monstera\n");
  assert.equal(plantCare("2026-05-01", "water", "Monstera").status, 0);
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-08  Monstera\n");
});

test("add with an empty room or --room with nothing after it is refused", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  for (const room of [["--room", ""], ["--room="], ["--room"]]) {
    const { status, stderr } = plantCare("2026-05-01", "add", "Fern", "3", ...room);
    assert.equal(status, 1);
    assert.match(stderr, /^plant-care add <name> <days> \[--room <room>\]/);
  }
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera\n");
});

test("a negative interval is refused and stores nothing", () => {
  assert.equal(plantCare("2026-05-01", "add", "Monstera", "-3").status, 1);
  assert.equal(plantCare("2026-05-01", "list").stdout, "");
});

test("an interval of 0 is refused with the interval error", () => {
  const { status, stderr } = plantCare("2026-05-01", "add", "Monstera", "0");
  assert.equal(status, 1);
  assert.equal(stderr, "The interval is a whole number of days, at least 1\n");
});

function addPlantsInRooms() {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30", "--room", "Living room");
  plantCare("2026-05-01", "add", "Fern", "3");
  plantCare("2026-05-01", "add", "Basil", "2", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Mint", "2", "--room", "kitchen");
}

test("list --room shows only the plants of that room, as the full list shows them", () => {
  addPlantsInRooms();
  plantCare("2026-05-01", "water", "Monstera");
  const { status, stdout } = plantCare("2026-05-02", "list", "--room", "Kitchen");
  assert.equal(status, 0);
  assert.equal(stdout, "2026-05-08  Monstera  (Kitchen)\n2026-05-02  Basil  (Kitchen)\n");
});

test("due --room prints only the names of the due plants of that room", () => {
  addPlantsInRooms();
  plantCare("2026-05-01", "water", "Monstera");
  const { status, stdout } = plantCare("2026-05-02", "due", "--room", "Kitchen");
  assert.equal(status, 0);
  assert.equal(stdout, "Basil\n");
});

test("--room=Kitchen filters like --room Kitchen", () => {
  addPlantsInRooms();
  for (const command of ["list", "due"]) {
    const spaced = plantCare("2026-05-01", command, "--room", "Kitchen").stdout;
    assert.equal(plantCare("2026-05-01", command, "--room=Kitchen").stdout, spaced);
  }
});

test("room names match exactly when filtering", () => {
  addPlantsInRooms();
  assert.equal(plantCare("2026-05-01", "list", "--room", "kitchen").stdout, "2026-05-01  Mint  (kitchen)\n");
  assert.equal(plantCare("2026-05-01", "due", "--room", "kitchen").stdout, "Mint\n");
});

test("filtering by a room that no plant is in prints nothing and succeeds", () => {
  addPlantsInRooms();
  for (const command of ["list", "due"]) {
    const { status, stdout, stderr } = plantCare("2026-05-01", command, "--room", "Attic");
    assert.deepEqual([status, stdout, stderr], [0, "", ""]);
  }
});

test("list and due with an empty room or --room with nothing after it are refused", () => {
  addPlantsInRooms();
  for (const command of ["list", "due"]) {
    for (const room of [["--room", ""], ["--room="], ["--room"]]) {
      const { status, stdout, stderr } = plantCare("2026-05-01", command, ...room);
      assert.equal(status, 1);
      assert.equal(stdout, "");
      assert.match(stderr, /^plant-care add <name> <days>/);
      assert.match(stderr, /plant-care list \[--room <room>\]/);
      assert.match(stderr, /plant-care due \[--room <room>\]/);
    }
  }
});

test("move takes a plant to another room and keeps its next watering and its place in the list", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Fern", "3");
  plantCare("2026-05-01", "water", "Monstera");
  const { status, stdout, stderr } = plantCare("2026-05-02", "move", "Monstera", "Living room");
  assert.deepEqual({ status, stdout, stderr }, { status: 0, stdout: "", stderr: "" });
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-08  Monstera  (Living room)\n2026-05-02  Fern\n");
});

test("move gives a room to a plant that has none, also one stored before rooms existed", () => {
  writeFileSync(path.join(folder, "plants.json"), '[{ "name": "Monstera", "interval": 7, "lastWatered": "2026-04-30" }]\n');
  plantCare("2026-05-01", "add", "Fern", "3");
  plantCare("2026-05-01", "water", "Fern");
  for (const args of [["Monstera", "Kitchen"], ["Fern", "Bathroom"]]) {
    const { status, stdout, stderr } = plantCare("2026-05-02", "move", ...args);
    assert.deepEqual({ status, stdout, stderr }, { status: 0, stdout: "", stderr: "" });
  }
  assert.equal(
    plantCare("2026-05-02", "list").stdout,
    "2026-05-07  Monstera  (Kitchen)\n2026-05-04  Fern  (Bathroom)\n",
  );
});

test("moving a plant to the room it is in succeeds and keeps its next watering", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "water", "Monstera");
  const { status, stdout, stderr } = plantCare("2026-05-02", "move", "Monstera", "Kitchen");
  assert.deepEqual({ status, stdout, stderr }, { status: 0, stdout: "", stderr: "" });
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-08  Monstera  (Kitchen)\n");
});

test("moving an unknown plant is refused", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const { status, stderr } = plantCare("2026-05-01", "move", "Ficus", "Kitchen");
  assert.equal(status, 1);
  assert.equal(stderr, "There is no Ficus\n");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera\n");
});

test("move without a plant name or a room is refused", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  const refused = [[], ["Monstera"], ["Monstera", ""], ["", "Bathroom"], ["Monstera", "--room", "Bathroom"]];
  for (const args of refused) {
    const { status, stderr } = plantCare("2026-05-01", "move", ...args);
    assert.equal(status, 1);
    assert.match(stderr, /^plant-care add [\s\S]*\nplant-care move <name> <room>/);
  }
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera  (Kitchen)\n");
});

test("a name that starts with a dash is a plain word, also for a stored plant", () => {
  writeFileSync(path.join(folder, "plants.json"), '[{ "name": "-Bob", "interval": 7, "lastWatered": null }]\n');
  assert.equal(plantCare("2026-05-01", "water", "-Bob").status, 0);
  assert.equal(plantCare("2026-05-01", "add", "--Sue", "7").status, 0);
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-08  -Bob\n2026-05-02  --Sue\n");
});

test("--room is read around words that start with a dash, also after --", () => {
  plantCare("2026-05-01", "add", "-Bob", "--room", "Kitchen", "7");
  plantCare("2026-05-01", "add", "--", "7", "--room=Bathroom");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  -Bob  (Kitchen)\n2026-05-01  --  (Bathroom)\n");
  assert.equal(plantCare("2026-05-01", "move", "-Bob", "-x").status, 0);
  assert.equal(plantCare("2026-05-01", "list", "--room", "-x").stdout, "2026-05-01  -Bob  (-x)\n");
  assert.equal(plantCare("2026-05-01", "list", "--room", "--").status, 0);
});

test("a word that starts with a dash keeps its place, so the interval after it is not read", () => {
  const { status, stderr } = plantCare("2026-05-01", "add", "Aloe", "-3", "5");
  assert.equal(status, 1);
  assert.equal(stderr, "The interval is a whole number of days, at least 1\n");
  assert.equal(plantCare("2026-05-01", "list").stdout, "");
});
