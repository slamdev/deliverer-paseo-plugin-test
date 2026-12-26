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

test("the list shows the room of a plant that has one, and keeps the order", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-02  Monstera (Kitchen)\n2026-05-02  Cactus\n");
});

test("--room may stand anywhere after the command, and a room of several words is kept as typed", () => {
  plantCare("2026-05-01", "add", "--room", " Living  room ", "Monstera", "7");
  plantCare("2026-05-01", "add", "Cactus", "--room", "kitchen", "30");
  assert.equal(
    plantCare("2026-05-01", "list").stdout,
    "2026-05-01  Monstera ( Living  room )\n2026-05-01  Cactus (kitchen)\n",
  );
});

function assertUsageRefusal(...args) {
  const before = plantCare("2026-05-01", "list").stdout;
  const { status, stdout, stderr } = plantCare("2026-05-02", ...args);
  assert.equal(status, 1, args.join(" "));
  assert.equal(stdout, "");
  assert.match(stderr, /^plant-care add <name> <days> \[--room <room>\]/);
  assert.equal(plantCare("2026-05-01", "list").stdout, before);
}

test("a missing, empty, blank or repeated room is refused with the usage text", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  assertUsageRefusal("add", "Cactus", "30", "--room");
  assertUsageRefusal("add", "Cactus", "30", "--room", "");
  assertUsageRefusal("add", "Cactus", "30", "--room", "   ");
  assertUsageRefusal("add", "Cactus", "30", "--room", "Kitchen", "--room", "Hall");
  assertUsageRefusal("add", "Cactus", "30", "--room", "--room");
});

test("leftover words are refused with the usage text in every command", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  assertUsageRefusal("add", "Cactus", "30", "Kitchen");
  assertUsageRefusal("add", "Cactus", "30", "--room=Kitchen");
  assertUsageRefusal("water", "Monstera", "today");
  assertUsageRefusal("water", "Monstera", "--room", "Kitchen");
  assertUsageRefusal("add", "Cactus");
  assertUsageRefusal("list", "Kitchen");
  assertUsageRefusal("list", "--rooom", "Kitchen");
  assertUsageRefusal("due", "Kitchen");
});

test("the usage check comes before all other checks", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  assertUsageRefusal("add", "Monstera", "0", "extra");
  assertUsageRefusal("water", "Ficus", "extra");
  assertUsageRefusal("add", "Monstera", "7", "--room", "");
});

test("a dash does not make a word an option, and a known name is refused whatever the room", () => {
  assert.equal(plantCare("2026-05-01", "add", "Monstera", "-3").stderr, "The interval is a whole number of days, at least 1\n");
  plantCare("2026-05-01", "add", "Monstera", "7");
  const { status, stderr } = plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  assert.equal(status, 1);
  assert.equal(stderr, "Monstera is there already\n");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera\n");
});

test("plants saved before rooms existed are listed, due and watered as before", () => {
  const saved = [{ name: "Monstera", interval: 7, lastWatered: "2026-04-28" }, { name: "Cactus", interval: 30, lastWatered: null }];
  writeFileSync(path.join(folder, "plants.json"), JSON.stringify(saved, null, 2));
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-05  Monstera\n2026-05-01  Cactus\n");
  assert.equal(plantCare("2026-05-01", "due").stdout, "Cactus\n");
  assert.equal(plantCare("2026-05-01", "water", "Cactus").status, 0);
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-05  Monstera\n2026-05-31  Cactus\n");
});

test("list --room lists only the plants of that room, with the room and in order", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "add", "Fern", "3", "--room", "Hall");
  plantCare("2026-05-01", "add", "Aloe", "14", "--room", "Kitchen");
  const { status, stdout } = plantCare("2026-05-01", "list", "--room", "Kitchen");
  assert.equal(status, 0);
  assert.equal(stdout, "2026-05-01  Monstera (Kitchen)\n2026-05-01  Aloe (Kitchen)\n");
});

test("due --room names only the due plants of that room, in order", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "add", "Fern", "3", "--room", "Hall");
  plantCare("2026-05-01", "add", "Basil", "2", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Aloe", "14", "--room", "Kitchen");
  plantCare("2026-05-01", "water", "Basil");
  const { status, stdout } = plantCare("2026-05-01", "due", "--room", "Kitchen");
  assert.equal(status, 0);
  assert.equal(stdout, "Monstera\nAloe\n");
});

test("a room filter matches exactly, and without a match prints nothing and succeeds", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Living room");
  plantCare("2026-05-01", "add", "Cactus", "30");
  assert.equal(plantCare("2026-05-01", "list", "--room", "Living room").stdout, "2026-05-01  Monstera (Living room)\n");
  assert.equal(plantCare("2026-05-01", "due", "--room", "Living room").stdout, "Monstera\n");
  for (const command of ["list", "due"]) {
    for (const room of ["living room", "Living", "Living room ", "Hall"]) {
      const { status, stdout, stderr } = plantCare("2026-05-01", command, "--room", room);
      assert.deepEqual({ status, stdout, stderr }, { status: 0, stdout: "", stderr: "" }, `${command} ${room}`);
    }
  }
});

test("a filter with a bad room or leftover words is refused with the usage text", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  for (const command of ["list", "due"]) {
    assertUsageRefusal(command, "--room");
    assertUsageRefusal(command, "--room", "");
    assertUsageRefusal(command, "--room", "   ");
    assertUsageRefusal(command, "--room", "Kitchen", "--room", "Kitchen");
    assertUsageRefusal(command, "--room", "Living", "room");
    assertUsageRefusal(command, "--rooom", "Kitchen");
    assertUsageRefusal(command, "--room=Kitchen");
  }
});

test("plants saved before rooms existed can be filtered", () => {
  const saved = [{ name: "Monstera", interval: 7, lastWatered: null }];
  writeFileSync(path.join(folder, "plants.json"), JSON.stringify(saved, null, 2));
  for (const command of ["list", "due"]) {
    const { status, stdout } = plantCare("2026-05-01", command, "--room", "Kitchen");
    assert.deepEqual({ status, stdout }, { status: 0, stdout: "" });
  }
});

test("a move puts a plant in a room, from no room or from another room, and prints nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const first = plantCare("2026-05-01", "move", "Monstera", "Kitchen");
  assert.deepEqual([first.status, first.stdout, first.stderr], [0, "", ""]);
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Kitchen)\n");
  const second = plantCare("2026-05-01", "move", "Monstera", "Hall");
  assert.deepEqual([second.status, second.stdout, second.stderr], [0, "", ""]);
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Hall)\n");
});

test("a move keeps the interval, the last watering and the order, also to the room the plant is in", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "water", "Monstera");
  assert.equal(plantCare("2026-05-02", "move", "Monstera", "Kitchen").status, 0);
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-08  Monstera (Kitchen)\n2026-05-02  Cactus\n");
  plantCare("2026-05-02", "move", "Monstera", "Hall");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-08  Monstera (Hall)\n2026-05-02  Cactus\n");
  plantCare("2026-05-08", "water", "Monstera");
  assert.equal(plantCare("2026-05-08", "list").stdout, "2026-05-15  Monstera (Hall)\n2026-05-08  Cactus\n");
});

test("moving an unknown plant is refused and changes nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const { status, stdout, stderr } = plantCare("2026-05-01", "move", "Ficus", "Kitchen");
  assert.deepEqual([status, stdout, stderr], [1, "", "There is no Ficus\n"]);
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera\n");
});

test("a move keeps a room of several words as typed", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "move", "Monstera", " Living  room ");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera ( Living  room )\n");
});

test("a move with a missing or empty room, or leftover words, is refused with the usage text", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  assertUsageRefusal("move", "Monstera");
  assertUsageRefusal("move", "Ficus");
  assertUsageRefusal("move", "Monstera", "");
  assertUsageRefusal("move", "Monstera", "   ");
  assertUsageRefusal("move", "Monstera", "Living", "room");
  assertUsageRefusal("move", "Monstera", "--room", "Kitchen");
  assertUsageRefusal("move", "Monstera", "Kitchen", "--room");
  assertUsageRefusal("move", "Monstera", "--room");
});

test("a plant saved before rooms existed can be moved into a room", () => {
  const saved = [{ name: "Monstera", interval: 7, lastWatered: "2026-04-28" }, { name: "Cactus", interval: 30, lastWatered: null }];
  writeFileSync(path.join(folder, "plants.json"), JSON.stringify(saved, null, 2));
  assert.equal(plantCare("2026-05-01", "move", "Monstera", "Kitchen").status, 0);
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-05  Monstera (Kitchen)\n2026-05-01  Cactus\n");
});
