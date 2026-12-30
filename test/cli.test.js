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

test("a plant added in a room is listed with the room in brackets", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-02  Monstera (Kitchen)\n");
});

test("a due plant is shown with its room, also after it was watered", () => {
  plantCare("2026-05-01", "add", "--room", "Living room", "Monstera", "7");
  plantCare("2026-05-01", "add", "Cactus", "7");
  plantCare("2026-05-01", "water", "Monstera");
  plantCare("2026-05-01", "water", "Cactus");
  assert.equal(plantCare("2026-05-08", "due").stdout, "Monstera (Living room)\nCactus\n");
});

function plantsFile() {
  return readFileSync(path.join(folder, "plants.json"), "utf8");
}

test("a plant added without a room, or with an empty one, is saved without a room", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "add", "Cactus", "30", "--room", "");
  assert.deepEqual(JSON.parse(plantsFile()), [
    { name: "Monstera", interval: 7, lastWatered: null },
    { name: "Cactus", interval: 30, lastWatered: null },
  ]);
});

test("a plants file without rooms works as before", () => {
  writeFileSync(path.join(folder, "plants.json"), '[{ "name": "Monstera", "interval": 7, "lastWatered": "2026-05-01" }]');
  assert.equal(plantCare("2026-05-08", "list").stdout, "2026-05-08  Monstera\n");
  assert.equal(plantCare("2026-05-08", "due").stdout, "Monstera\n");
  assert.equal(plantCare("2026-05-08", "water", "Monstera").status, 0);
  assert.equal(plantCare("2026-05-08", "list").stdout, "2026-05-15  Monstera\n");
});

test("the list of one room shows only its plants, matched exactly and in order", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "add", "Fern", "3", "--room", "kitchen");
  plantCare("2026-05-01", "add", "Ivy", "5", "--room", "Kitchen");
  const { stdout } = plantCare("2026-05-02", "list", "--room", "Kitchen");
  assert.equal(stdout, "2026-05-02  Monstera (Kitchen)\n2026-05-02  Ivy (Kitchen)\n");
});

test("the due plants of one room leave out other rooms and plants that are not due", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "add", "Fern", "3", "--room", "kitchen");
  plantCare("2026-05-01", "add", "Ivy", "5", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Basil", "2", "--room", "Kitchen");
  plantCare("2026-05-01", "water", "Ivy");
  assert.equal(plantCare("2026-05-02", "due", "--room", "Kitchen").stdout, "Monstera (Kitchen)\nBasil (Kitchen)\n");
});

test("a room that no plant is in shows nothing, also in a file without rooms", () => {
  writeFileSync(path.join(folder, "plants.json"), '[{ "name": "Monstera", "interval": 7, "lastWatered": null }]');
  for (const command of ["list", "due"]) {
    const { status, stdout, stderr } = plantCare("2026-05-01", command, "--room", "Kitchen");
    assert.deepEqual([status, stdout, stderr], [0, "", ""]);
  }
});

test("an empty room name shows all plants", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30");
  assert.equal(
    plantCare("2026-05-01", "list", "--room", "").stdout,
    "2026-05-01  Monstera (Kitchen)\n2026-05-01  Cactus\n",
  );
  assert.equal(plantCare("2026-05-01", "due", "--room", "").stdout, "Monstera (Kitchen)\nCactus\n");
});

const refused = [
  ["add", "Ficus", "7", "Kitchen"],
  ["add", "Ficus", "7", "--room"],
  ["add", "Ficus", "-3"],
  ["water", "Monstera", "--room", "Kitchen"],
  ["list", "--foo"],
  ["list", "--room"],
  ["due", "--room"],
  ["move", "Monstera"],
  ["move", "Monstera", ""],
  ["move", "Monstera", "Living", "room"],
  ["move", "Monstera", "Kitchen", "--room", "Kitchen"],
  ["move", "Monstera", "Kitchen", "--room", ""],
  ["move", "Ficus"],
];

for (const args of refused) {
  test(`${args.join(" ")} is refused with the usage text`, () => {
    plantCare("2026-05-01", "add", "Monstera", "7");
    const before = plantsFile();
    const { status, stdout, stderr } = plantCare("2026-05-01", ...args);
    assert.equal(status, 1);
    assert.equal(stdout, "");
    assert.match(stderr, /^plant-care add <name> <days> \[--room <room>\] /);
    assert.equal(plantsFile(), before);
  });
}

test("water, list and due go on ignoring extra words", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  assert.equal(plantCare("2026-05-01", "due", "now").stdout, "Monstera\n");
  assert.equal(plantCare("2026-05-01", "water", "Monstera", "now").status, 0);
  assert.equal(plantCare("2026-05-01", "list", "all").stdout, "2026-05-08  Monstera\n");
});

test("a moved plant is listed in its new room", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  const { status, stdout, stderr } = plantCare("2026-05-01", "move", "Monstera", "Living room");
  assert.deepEqual({ status, stdout, stderr }, { status: 0, stdout: "", stderr: "" });
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Living room)\n");
});

test("moving an unknown plant is refused", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const before = plantsFile();
  const { status, stdout, stderr } = plantCare("2026-05-01", "move", "Ficus", "Kitchen");
  assert.deepEqual({ status, stdout, stderr }, { status: 1, stdout: "", stderr: "There is no Ficus\n" });
  assert.equal(plantsFile(), before);
});

test("a move keeps the interval and last watering, and moving to the same room changes nothing", () => {
  writeFileSync(path.join(folder, "plants.json"), '[{ "name": "Monstera", "interval": 7, "lastWatered": "2026-05-01" }]');
  assert.equal(plantCare("2026-05-02", "move", "Monstera", "Kitchen").status, 0);
  assert.deepEqual(JSON.parse(plantsFile()), [{ name: "Monstera", interval: 7, lastWatered: "2026-05-01", room: "Kitchen" }]);
  const before = plantsFile();
  assert.equal(plantCare("2026-05-02", "move", "Monstera", "Kitchen").status, 0);
  assert.equal(plantsFile(), before);
});

const refusedWithMessage = [
  [["add", "Monstera", "3"], "Monstera is there already"],
  [["water", "Ficus"], "There is no Ficus"],
  ...["abc", "0", "1.5"].map((days) => [
    ["add", "Ficus", days, "--room", "Kitchen"],
    "The interval is a whole number of days, at least 1",
  ]),
];

for (const [args, message] of refusedWithMessage) {
  test(`${args.join(" ")} is refused and saves nothing`, () => {
    plantCare("2026-05-01", "add", "Monstera", "7");
    const before = plantsFile();
    const { status, stdout, stderr } = plantCare("2026-05-01", ...args);
    assert.deepEqual({ status, stdout, stderr }, { status: 1, stdout: "", stderr: `${message}\n` });
    assert.equal(plantsFile(), before);
  });
}
