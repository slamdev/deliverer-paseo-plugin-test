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

test("the list shows the room of a plant after its name", () => {
  const added = plantCare("2026-05-08", "add", "Monstera", "7", "--room", "Living room");
  assert.equal(added.status, 0);
  assert.equal(added.stdout, "");
  plantCare("2026-05-08", "add", "Cactus", "30");
  assert.equal(plantCare("2026-05-08", "list").stdout, "2026-05-08  Monstera (Living room)\n2026-05-08  Cactus\n");
});

test("--room is read in any position, with =, and the last one counts", () => {
  plantCare("2026-05-01", "add", "--room", "Kitchen", "Monstera", "7");
  plantCare("2026-05-01", "add", "Cactus", "--room=Hall", "30");
  plantCare("2026-05-01", "add", "Fern", "3", "--room", "Hall", "--room", " Living room ");
  plantCare("2026-05-01", "add", "--room", "Bath", "--", "-Ivy", "5");
  assert.equal(
    plantCare("2026-05-01", "list").stdout,
    "2026-05-01  Monstera (Kitchen)\n2026-05-01  Cactus (Hall)\n2026-05-01  Fern ( Living room )\n2026-05-01  -Ivy (Bath)\n",
  );
});

test("due prints only names, also for a plant with a room", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  assert.equal(plantCare("2026-05-01", "due").stdout, "Monstera\n");
});

test("watering keeps the room and ignores extra words", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  assert.equal(plantCare("2026-05-01", "water", "Monstera", "please").status, 0);
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-08  Monstera (Kitchen)\n");
});

test("a plants file from before works and its plants have no room", () => {
  const before = [{ name: "Monstera", interval: 7, lastWatered: "2026-05-01" }];
  writeFileSync(path.join(folder, "plants.json"), JSON.stringify(before));
  plantCare("2026-05-02", "add", "Cactus", "30", "--room", "Hall");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-08  Monstera\n2026-05-02  Cactus (Hall)\n");
});

test("add refuses input it does not expect and changes nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const file = path.join(folder, "plants.json");
  const before = readFileSync(file, "utf8");
  const refused = [
    [],
    ["Fern"],
    ["Fern", "3", "extra"],
    ["Monstera", "7", "extra"],
    ["", "3"],
    ["Fern", ""],
    ["Fern", "3", "--shade"],
    ["Fern", "3", "--room"],
    ["Fern", "3", "--room", ""],
    ["Fern", "3", "--room=   "],
    ["Monstera", "-3"],
  ];
  for (const args of refused) {
    const { status, stdout, stderr } = plantCare("2026-05-01", "add", ...args);
    assert.equal(status, 1, `${args}`);
    assert.equal(stdout, "", `${args}`);
    assert.match(stderr, /^plant-care add <name> <days> \[--room <room>\] /, `${args}`);
    assert.equal(readFileSync(file, "utf8"), before, `${args}`);
  }
});

test("a plant name of only spaces is allowed", () => {
  assert.equal(plantCare("2026-05-01", "add", "  ", "7").status, 0);
});

test("move puts a plant in another room and prints nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "water", "Monstera");
  const moved = plantCare("2026-05-02", "move", "Monstera", "Living room");
  assert.equal(moved.status, 0);
  assert.equal(moved.stdout, "");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-08  Monstera (Living room)\n2026-05-02  Cactus\n");
});

test("move gives a plant its first room, and the same room again changes nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  assert.equal(plantCare("2026-05-01", "move", "Monstera", " Hall ").status, 0);
  const again = plantCare("2026-05-01", "move", "Monstera", " Hall ");
  assert.equal(again.status, 0);
  assert.equal(again.stdout, "");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera ( Hall )\n");
});

test("move reads names that start with - after --", () => {
  plantCare("2026-05-01", "add", "--", "-Fern", "3");
  assert.equal(plantCare("2026-05-01", "move", "--", "-Fern", "-Attic").status, 0);
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  -Fern (-Attic)\n");
});

test("moving an unknown plant is refused", () => {
  const { status, stdout, stderr } = plantCare("2026-05-01", "move", "Ficus", "Hall");
  assert.equal(status, 1);
  assert.equal(stdout, "");
  assert.equal(stderr, "There is no Ficus\n");
});

test("move refuses input it does not expect and changes nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const file = path.join(folder, "plants.json");
  const before = readFileSync(file, "utf8");
  const refused = [
    [],
    ["Monstera"],
    ["Ficus"],
    ["Monstera", "Living", "room"],
    ["", "Hall"],
    ["Monstera", ""],
    ["Monstera", "   "],
    ["Monstera", "Hall", "--shade"],
    ["Monstera", "Hall", "--room", "Bath"],
    ["Monstera", "--room=Bath"],
  ];
  for (const args of refused) {
    const { status, stdout, stderr } = plantCare("2026-05-01", "move", ...args);
    assert.equal(status, 1, `${args}`);
    assert.equal(stdout, "", `${args}`);
    assert.match(stderr, /^plant-care add <name> <days> .*\n(.*\n)*plant-care move <name> <room> /, `${args}`);
    assert.equal(readFileSync(file, "utf8"), before, `${args}`);
  }
});

test("list --room shows only the plants of that room, in the order of the full list", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30", "--room", "Hall");
  plantCare("2026-05-01", "add", "Fern", "3", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Ivy", "5");
  const { status, stdout } = plantCare("2026-05-01", "list", "--room", "Kitchen");
  assert.equal(status, 0);
  assert.equal(stdout, "2026-05-01  Monstera (Kitchen)\n2026-05-01  Fern (Kitchen)\n");
});

test("due --room shows only the names of that room's due plants", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30", "--room", "Hall");
  plantCare("2026-05-01", "add", "Fern", "3", "--room", "Kitchen");
  plantCare("2026-05-01", "water", "Fern");
  const { status, stdout } = plantCare("2026-05-02", "due", "--room", "Kitchen");
  assert.equal(status, 0);
  assert.equal(stdout, "Monstera\n");
});

test("room filters match exactly, and a room without plants is not an error", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30", "--room", "kitchen");
  plantCare("2026-05-01", "add", "Ivy", "5");
  assert.equal(plantCare("2026-05-01", "list", "--room", "kitchen").stdout, "2026-05-01  Cactus (kitchen)\n");
  assert.equal(plantCare("2026-05-01", "due", "--room", "Kitchen").stdout, "Monstera\n");
  for (const command of ["list", "due"]) {
    const { status, stdout, stderr } = plantCare("2026-05-01", command, "--room", "Bath");
    assert.equal(status, 0, command);
    assert.equal(stdout, "", command);
    assert.equal(stderr, "", command);
  }
});

test("list and due refuse input they do not expect and change nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  const file = path.join(folder, "plants.json");
  const before = readFileSync(file, "utf8");
  const refused = [["Kitchen"], [""], ["--shade"], ["--room"], ["--room", ""], ["--room=   "], ["--room", "Kitchen", "extra"]];
  for (const command of ["list", "due"]) {
    for (const args of refused) {
      const { status, stdout, stderr } = plantCare("2026-05-01", command, ...args);
      assert.equal(status, 1, `${command} ${args}`);
      assert.equal(stdout, "", `${command} ${args}`);
      assert.match(stderr, /^plant-care add <name> <days> \[--room <room>\] /, `${command} ${args}`);
      assert.equal(readFileSync(file, "utf8"), before, `${command} ${args}`);
    }
  }
});

test("the usage text shows --room for list and due", () => {
  const { stderr } = plantCare("2026-05-01");
  assert.match(stderr, /^plant-care list \[--room <room>\] /m);
  assert.match(stderr, /^plant-care due \[--room <room>\] /m);
});
