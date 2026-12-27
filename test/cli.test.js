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
  plantCare("2026-05-01", "add", "Fern", "3", "--room", "Living room");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "add", "Aloe", "14", "--room", " kitchen  2 ");
  assert.equal(
    plantCare("2026-05-02", "list").stdout,
    "2026-05-02  Fern (Living room)\n2026-05-02  Cactus\n2026-05-02  Aloe ( kitchen  2 )\n",
  );
});

test("--room may stand in every position after add", () => {
  plantCare("2026-05-01", "add", "--room", "Hall", "Monstera", "7");
  plantCare("2026-05-01", "add", "Cactus", "--room", "Hall", "30");
  plantCare("2026-05-01", "add", "Fern", "3", "--room", "Hall");
  assert.equal(
    plantCare("2026-05-01", "list").stdout,
    "2026-05-01  Monstera (Hall)\n2026-05-01  Cactus (Hall)\n2026-05-01  Fern (Hall)\n",
  );
});

function assertUsageRefusal(...args) {
  const before = plantCare("2026-05-01", "list").stdout;
  const { status, stdout, stderr } = plantCare("2026-05-02", ...args);
  assert.equal(status, 1, args.join(" "));
  assert.equal(stdout, "", args.join(" "));
  assert.match(stderr, /^plant-care add <name> <days> \[--room <room>\]/, args.join(" "));
  assert.equal(plantCare("2026-05-01", "list").stdout, before, args.join(" "));
}

test("an extra or missing word is refused with the usage text in every command", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  assertUsageRefusal("add", "Cactus");
  assertUsageRefusal("add", "Cactus", "30", "Kitchen");
  assertUsageRefusal("add", "Cactus", "30", "--room=Kitchen");
  assertUsageRefusal("add", "--room=Kitchen", "Cactus", "30");
  assertUsageRefusal("water");
  assertUsageRefusal("water", "Monstera", "today");
  assertUsageRefusal("list", "Kitchen");
  assertUsageRefusal("list", "--rooom", "Kitchen");
  assertUsageRefusal("due", "Kitchen");
});

test("a missing, blank or repeated room is refused with the usage text", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  assertUsageRefusal("add", "Cactus", "30", "--room");
  assertUsageRefusal("add", "Cactus", "30", "--room", "");
  assertUsageRefusal("add", "Cactus", "30", "--room", " \t ");
  assertUsageRefusal("add", "Cactus", "30", "--room", "Kitchen", "--room", "Hall");
  assertUsageRefusal("add", "Cactus", "30", "--room", "--room");
});

test("--room is refused by the commands that do not take it", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  assertUsageRefusal("water", "Monstera", "--room", "Kitchen");
  assertUsageRefusal("water", "--room");
});

test("a word of the form --room=… is refused with the usage text in every command, wherever it stands", () => {
  plantCare("2026-05-01", "add", "Fern", "3");
  assertUsageRefusal("add", "--room=Kitchen", "3");
  assertUsageRefusal("add", "Cactus", "--room=Kitchen");
  assertUsageRefusal("add", "Cactus", "5", "--room", "--room=Hall");
  assertUsageRefusal("add", "Cactus", "5", "--room=");
  assertUsageRefusal("water", "--room=Kitchen");
  assertUsageRefusal("move", "Fern", "--room=Kitchen");
  assertUsageRefusal("move", "--room=Kitchen", "Hall");
  for (const command of ["list", "due"]) assertUsageRefusal(command, "--room", "--room=Hall");
});

test("the words are checked before anything else", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  assertUsageRefusal("add", "Monstera", "0", "extra");
  assertUsageRefusal("add", "Monstera", "7", "--room", "");
  assertUsageRefusal("water", "Ficus", "extra");
});

test("a dash does not make a word an option", () => {
  const { status, stderr } = plantCare("2026-05-01", "add", "Monstera", "-3");
  assert.equal(status, 1);
  assert.equal(stderr, "The interval is a whole number of days, at least 1\n");
});

test("a second plant of the same name is refused whatever the room, and the first stays as it was", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30");
  for (const args of [["Monstera", "3", "--room", "Hall"], ["Monstera", "3"], ["Cactus", "3", "--room", "Hall"]]) {
    const { status, stderr } = plantCare("2026-05-01", "add", ...args);
    assert.equal(status, 1);
    assert.equal(stderr, `${args[0]} is there already\n`);
  }
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Kitchen)\n2026-05-01  Cactus\n");
});

test("watering keeps the room, and due names only the plants, in a room or not", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30");
  assert.equal(plantCare("2026-05-01", "due").stdout, "Monstera\nCactus\n");
  plantCare("2026-05-01", "water", "Monstera");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-08  Monstera (Kitchen)\n2026-05-01  Cactus\n");
});

const PLANTS_FROM_BEFORE_ROOMS = [
  { name: "Monstera", interval: 7, lastWatered: "2026-04-28" },
  { name: "Cactus", interval: 30, lastWatered: null },
];

function savePlantsFromBeforeRooms() {
  writeFileSync(path.join(folder, "plants.json"), JSON.stringify(PLANTS_FROM_BEFORE_ROOMS, null, 2));
}

test("plants saved before rooms existed are listed, due and watered as before", () => {
  savePlantsFromBeforeRooms();
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-05  Monstera\n2026-05-01  Cactus\n");
  assert.equal(plantCare("2026-05-01", "due").stdout, "Cactus\n");
  assert.equal(plantCare("2026-05-01", "water", "Cactus").status, 0);
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-05  Monstera\n2026-05-31  Cactus\n");
});

test("a move puts a plant in a room, from none or from another, and prints nothing", () => {
  plantCare("2026-05-01", "add", "Fern", "3");
  for (const room of ["Kitchen", "Hall"]) {
    const { status, stdout, stderr } = plantCare("2026-05-01", "move", "Fern", room);
    assert.deepEqual({ status, stdout, stderr }, { status: 0, stdout: "", stderr: "" });
    assert.equal(plantCare("2026-05-01", "list").stdout, `2026-05-01  Fern (${room})\n`);
  }
});

test("a move changes only the room, also when the plant is in that room already", () => {
  plantCare("2026-05-01", "add", "Fern", "3", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "water", "Fern");
  const same = plantCare("2026-05-02", "move", "Fern", "Kitchen");
  assert.deepEqual([same.status, same.stdout, same.stderr], [0, "", ""]);
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-04  Fern (Kitchen)\n2026-05-02  Cactus\n");
  plantCare("2026-05-02", "move", "Fern", " Living  room ");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-04  Fern ( Living  room )\n2026-05-02  Cactus\n");
  plantCare("2026-05-04", "water", "Fern");
  assert.equal(plantCare("2026-05-04", "list").stdout, "2026-05-07  Fern ( Living  room )\n2026-05-04  Cactus\n");
});

test("moving an unknown plant is refused and changes nothing", () => {
  plantCare("2026-05-01", "add", "Fern", "3");
  const { status, stdout, stderr } = plantCare("2026-05-01", "move", "Ficus", "Kitchen");
  assert.deepEqual([status, stdout, stderr], [1, "", "There is no Ficus\n"]);
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Fern\n");
});

test("a move with a missing, extra or blank word, or with --room, is refused with the usage text", () => {
  plantCare("2026-05-01", "add", "Fern", "3");
  assert.match(plantCare("2026-05-01", "move").stderr, /^plant-care move <name> <room> /m);
  assertUsageRefusal("move");
  assertUsageRefusal("move", "Fern");
  assertUsageRefusal("move", "Fern", "Living", "room");
  assertUsageRefusal("move", "Fern", "");
  assertUsageRefusal("move", "Fern", " \t ");
  assertUsageRefusal("move", "Fern", "--room");
  assertUsageRefusal("move", "Fern", "--room", "Kitchen");
  assertUsageRefusal("move", "Fern", "Kitchen", "--room");
  assertUsageRefusal("move", "Ficus", "");
});

test("a plant saved before rooms existed can be moved into one", () => {
  savePlantsFromBeforeRooms();
  assert.equal(plantCare("2026-05-01", "move", "Monstera", "Kitchen").status, 0);
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-05  Monstera (Kitchen)\n2026-05-01  Cactus\n");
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

test("due --room names only the due plants of that room", () => {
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
  for (const command of ["list", "due"]) {
    for (const room of ["living room", "Living", "Living room ", "Living  room", "Hall"]) {
      const { status, stdout, stderr } = plantCare("2026-05-01", command, "--room", room);
      assert.deepEqual({ status, stdout, stderr }, { status: 0, stdout: "", stderr: "" }, `${command} "${room}"`);
    }
  }
});

test("a filter with a bad room or leftover words is refused with the usage text", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  for (const command of ["list", "due"]) {
    assertUsageRefusal(command, "--room");
    assertUsageRefusal(command, "--room", "");
    assertUsageRefusal(command, "--room", " \t ");
    assertUsageRefusal(command, "--room", "--room");
    assertUsageRefusal(command, "--room", "Kitchen", "--room", "Kitchen");
    assertUsageRefusal(command, "--room=Kitchen");
    assertUsageRefusal(command, "Kitchen");
    assertUsageRefusal(command, "--room", "Living", "room");
    assertUsageRefusal(command, "--rooom", "Kitchen");
  }
});

test("both room filters print nothing for plants saved before rooms existed", () => {
  savePlantsFromBeforeRooms();
  for (const command of ["list", "due"]) {
    const { status, stdout, stderr } = plantCare("2026-05-01", command, "--room", "Kitchen");
    assert.deepEqual({ status, stdout, stderr }, { status: 0, stdout: "", stderr: "" }, command);
  }
});
