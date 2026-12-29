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

test("the list shows the room of a plant that has one", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Living room");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "water", "Cactus");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-02  Monstera (Living room)\n2026-05-31  Cactus\n");
});

test("the due plants are shown with their rooms, also after watering", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "water", "Monstera", "well");
  assert.equal(plantCare("2026-05-08", "due").stdout, "Monstera (Kitchen)\nCactus\n");
});

test("add with anything but a room after the interval shows the usage text and stores nothing", () => {
  for (const rest of [["--room"], ["--room", ""], ["--room=Kitchen"], ["Kitchen"], ["--room", "Living", "room"]]) {
    const { status, stderr } = plantCare("2026-05-01", "add", "Monstera", "7", ...rest);
    assert.equal(status, 1, rest.join(" "));
    assert.match(stderr, /^plant-care add <name> <days> \[--room <room>\]/, rest.join(" "));
  }
  assert.equal(plantCare("2026-05-01", "list").stdout, "");
});

test("an interval below 1 is refused with its own message", () => {
  const { status, stderr } = plantCare("2026-05-01", "add", "Monstera", "-3");
  assert.equal(status, 1);
  assert.equal(stderr, "The interval is a whole number of days, at least 1\n");
});

test("a second plant of the same name is refused also in another room", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  const { status, stderr } = plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Bathroom");
  assert.equal(status, 1);
  assert.equal(stderr, "Monstera is there already\n");
});

test("a plants file from before rooms works without conversion", () => {
  const stored = [{ name: "Monstera", interval: 7, lastWatered: "2026-05-01" }];
  writeFileSync(path.join(folder, "plants.json"), JSON.stringify(stored));
  assert.equal(plantCare("2026-05-08", "list").stdout, "2026-05-08  Monstera\n");
  assert.equal(plantCare("2026-05-08", "due").stdout, "Monstera\n");
  assert.equal(plantCare("2026-05-08", "water", "Monstera").status, 0);
  assert.equal(plantCare("2026-05-08", "list").stdout, "2026-05-15  Monstera\n");
});

test("a plant moved to another room is shown there by list and due", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  const { status, stdout, stderr } = plantCare("2026-05-01", "move", "Monstera", "Living room");
  assert.deepEqual({ status, stdout, stderr }, { status: 0, stdout: "", stderr: "" });
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Living room)\n");
  assert.equal(plantCare("2026-05-01", "due").stdout, "Monstera (Living room)\n");
});

test("a plant from before rooms gets one and keeps its interval, last watering and position in the list", () => {
  const stored = [
    { name: "Monstera", interval: 7, lastWatered: "2026-05-01" },
    { name: "Cactus", interval: 30, lastWatered: "2026-05-01" },
  ];
  writeFileSync(path.join(folder, "plants.json"), JSON.stringify(stored));
  assert.equal(plantCare("2026-05-02", "move", "Monstera", " living Room ").status, 0);
  assert.equal(
    plantCare("2026-05-02", "list").stdout,
    "2026-05-08  Monstera ( living Room )\n2026-05-31  Cactus\n",
  );
});

test("moving a plant to the room it is in succeeds", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  const { status, stdout, stderr } = plantCare("2026-05-01", "move", "Monstera", "Kitchen");
  assert.deepEqual({ status, stdout, stderr }, { status: 0, stdout: "", stderr: "" });
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Kitchen)\n");
});

test("moving an unknown plant is refused", () => {
  const { status, stderr } = plantCare("2026-05-01", "move", "Ficus", "Kitchen");
  assert.equal(status, 1);
  assert.equal(stderr, "There is no Ficus\n");
});

test("move without exactly a name and a room shows the usage text and changes nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  for (const words of [[], ["Monstera"], ["Monstera", ""], ["Monstera", "Living", "room"]]) {
    const { status, stderr } = plantCare("2026-05-01", "move", ...words);
    assert.equal(status, 1, words.join(" "));
    assert.match(stderr, /^plant-care add [^]*\nplant-care move <name> <room> /, words.join(" "));
  }
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Kitchen)\n");
});

test("list --room shows only the plants of that room, in the usual order", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Living room");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "add", "Basil", "2", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Fern", "3", "--room", "Living room");
  plantCare("2026-05-01", "water", "Monstera");
  const { status, stdout } = plantCare("2026-05-02", "list", "--room", "Living room");
  assert.equal(status, 0);
  assert.equal(stdout, "2026-05-08  Monstera (Living room)\n2026-05-02  Fern (Living room)\n");
});

test("due --room shows only the due plants of that room", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "add", "Basil", "2", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Fern", "3", "--room", "Bathroom");
  plantCare("2026-05-01", "add", "Mint", "3", "--room", "Kitchen");
  plantCare("2026-05-01", "water", "Basil");
  const { status, stdout } = plantCare("2026-05-02", "due", "--room", "Kitchen");
  assert.equal(status, 0);
  assert.equal(stdout, "Monstera (Kitchen)\nMint (Kitchen)\n");
});

test("a room filter matches exactly as typed and leaves out plants without a room", () => {
  const stored = [{ name: "Monstera", interval: 7, lastWatered: null }];
  writeFileSync(path.join(folder, "plants.json"), JSON.stringify(stored));
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "add", "Basil", "2", "--room", "Kitchen");
  for (const command of ["list", "due"]) {
    const { status, stdout } = plantCare("2026-05-01", command, "--room", "kitchen");
    assert.equal(status, 0, command);
    assert.equal(stdout, "", command);
  }
  assert.equal(plantCare("2026-05-01", "due", "--room", "Kitchen").stdout, "Basil (Kitchen)\n");
});

test("due --room prints nothing when none of the room's plants is due", () => {
  plantCare("2026-05-01", "add", "Basil", "2", "--room", "Kitchen");
  plantCare("2026-05-01", "water", "Basil");
  const { status, stdout } = plantCare("2026-05-02", "due", "--room", "Kitchen");
  assert.equal(status, 0);
  assert.equal(stdout, "");
});

test("list and due with anything but a room show the usage text", () => {
  for (const command of ["list", "due"]) {
    const rests = [["--room"], ["--room", ""], ["--room=Kitchen"], ["Kitchen"], [""], ["--room", "Living", "room"]];
    for (const rest of rests) {
      const { status, stdout, stderr } = plantCare("2026-05-01", command, ...rest);
      const typed = [command, ...rest].join(" ");
      assert.equal(status, 1, typed);
      assert.equal(stdout, "", typed);
      assert.match(stderr, /plant-care list \[--room <room>\]/, typed);
      assert.match(stderr, /plant-care due \[--room <room>\]/, typed);
    }
  }
});
