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

test("the list shows the room of each plant that has one, in the stored order", () => {
  const added = plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  assert.equal(added.status, 0);
  assert.equal(added.stdout, "");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "add", "Fern", "3", "--room", "Living Room");
  assert.equal(
    plantCare("2026-05-02", "list").stdout,
    "2026-05-02  Monstera (Kitchen)\n2026-05-02  Cactus\n2026-05-02  Fern (Living Room)\n",
  );
});

test("watering a plant keeps its room", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "water", "Monstera");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-08  Monstera (Kitchen)\n");
});

test("adding a plant with a missing or empty room name shows the usage text", () => {
  plantCare("2026-05-01", "add", "Cactus", "30");
  for (const room of [[], [""]]) {
    const { status, stdout, stderr } = plantCare("2026-05-01", "add", "Monstera", "7", "--room", ...room);
    assert.equal(status, 1);
    assert.equal(stdout, "");
    assert.match(stderr, /^plant-care add <name> <days> \[--room <room>\]/);
  }
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Cactus\n");
});

test("a taken name is refused also with a room, and the plant stays where it is", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  const { status, stderr } = plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Bedroom");
  assert.equal(status, 1);
  assert.equal(stderr, "Monstera is there already\n");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Kitchen)\n");
});

test("moving a plant changes its room and prints nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  const { status, stdout, stderr } = plantCare("2026-05-01", "move", "Monstera", "Bedroom");
  assert.equal(status, 0);
  assert.equal(stdout, "");
  assert.equal(stderr, "");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Bedroom)\n");
});

test("moving an unknown plant is refused", () => {
  const { status, stdout, stderr } = plantCare("2026-05-01", "move", "Ficus", "Bedroom");
  assert.equal(status, 1);
  assert.equal(stdout, "");
  assert.equal(stderr, "There is no Ficus\n");
});

test("moving gives a room to a plant that has none", () => {
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "move", "Cactus", "Living Room");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Cactus (Living Room)\n");
});

test("moving a plant to the room it is in changes nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  const { status, stdout } = plantCare("2026-05-01", "move", "Monstera", "Kitchen");
  assert.equal(status, 0);
  assert.equal(stdout, "");
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Kitchen)\n");
});

test("moving a plant keeps its interval and last watering", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  plantCare("2026-05-02", "move", "Monstera", "Bedroom");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-08  Monstera (Bedroom)\n");
  plantCare("2026-05-08", "water", "Monstera");
  assert.equal(plantCare("2026-05-09", "list").stdout, "2026-05-15  Monstera (Bedroom)\n");
});

test("moving a plant with a missing or empty room name shows the usage text", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  for (const args of [["Monstera"], ["Monstera", ""], ["Ficus"], ["Ficus", ""]]) {
    const { status, stdout, stderr } = plantCare("2026-05-01", "move", ...args);
    assert.equal(status, 1);
    assert.equal(stdout, "");
    assert.match(stderr, /^plant-care move <name> <room> /m);
  }
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Monstera (Kitchen)\n");
});

test("the list of a room shows only its plants, matching the case exactly", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "add", "Fern", "3", "--room", "Bedroom");
  plantCare("2026-05-01", "add", "Basil", "2", "--room", "Kitchen");
  assert.equal(
    plantCare("2026-05-02", "list", "--room", "Kitchen").stdout,
    "2026-05-02  Monstera (Kitchen)\n2026-05-02  Basil (Kitchen)\n",
  );
  for (const room of ["kitchen", "Bathroom"]) {
    const { status, stdout } = plantCare("2026-05-02", "list", "--room", room);
    assert.equal(status, 0);
    assert.equal(stdout, "");
  }
});

test("the due plants of a room are only those of that room that are due", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  plantCare("2026-05-01", "add", "Basil", "2", "--room", "Kitchen");
  plantCare("2026-05-01", "water", "Basil");
  plantCare("2026-05-01", "add", "Cactus", "30");
  plantCare("2026-05-01", "add", "Fern", "3", "--room", "Bedroom");
  assert.equal(plantCare("2026-05-02", "due", "--room", "Kitchen").stdout, "Monstera\n");
  assert.equal(plantCare("2026-05-02", "due").stdout, "Monstera\nCactus\nFern\n");
  for (const room of ["kitchen", "Bathroom"]) {
    const { status, stdout } = plantCare("2026-05-02", "due", "--room", room);
    assert.equal(status, 0);
    assert.equal(stdout, "");
  }
});

test("listing or asking what is due with a missing or empty room name shows the usage text", () => {
  plantCare("2026-05-01", "add", "Cactus", "30");
  for (const command of ["list", "due"]) {
    for (const room of [[], [""]]) {
      const { status, stdout, stderr } = plantCare("2026-05-01", command, "--room", ...room);
      assert.equal(status, 1);
      assert.equal(stdout, "");
      assert.match(stderr, /plant-care list \[--room <room>\]/);
      assert.match(stderr, /plant-care due \[--room <room>\]/);
    }
  }
  assert.equal(plantCare("2026-05-01", "list").stdout, "2026-05-01  Cactus\n");
});

function assertRefused(expectedList, ...args) {
  const { status, stdout, stderr } = plantCare("2026-05-01", ...args);
  assert.equal(status, 1, args.join(" "));
  assert.equal(stdout, "");
  assert.match(stderr, /^plant-care add <name> <days> \[--room <room>\]/);
  assert.equal(plantCare("2026-05-01", "list").stdout, expectedList);
}

test("a word where --room belongs shows the usage text and changes nothing", () => {
  plantCare("2026-05-01", "add", "Cactus", "30");
  for (const args of [
    ["add", "Basil", "3", "--room=Kitchen"],
    ["add", "Basil", "3", "Kitchen"],
    ["add", "Cactus", "3", "Kitchen"],
    ["list", "--rom", "Kitchen"],
    ["list", "Kitchen"],
    ["list", ""],
    ["due", "--room=Kitchen"],
    ["due", "Kitchen"],
  ]) {
    assertRefused("2026-05-01  Cactus\n", ...args);
  }
});

test("a word after the room of move shows the usage text and changes nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  for (const args of [
    ["move", "Monstera", "--room", "Bedroom"],
    ["move", "Monstera", "Living", "Room"],
    ["move", "Monstera", "Bedroom", ""],
    ["move", "Ficus", "Living", "Room"],
  ]) {
    assertRefused("2026-05-01  Monstera (Kitchen)\n", ...args);
  }
});

test("a word after the room of --room shows the usage text and changes nothing", () => {
  plantCare("2026-05-01", "add", "Cactus", "30");
  for (const args of [
    ["add", "Fern", "3", "--room", "Living", "Room"],
    ["add", "Cactus", "3", "--room", "Living", "Room"],
    ["list", "--room", "Living", "Room"],
    ["due", "--room", "Living", "Room"],
    ["due", "--room", "Kitchen", ""],
  ]) {
    assertRefused("2026-05-01  Cactus\n", ...args);
  }
});

test("--room as the room of move shows the usage text and changes nothing", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "Kitchen");
  for (const name of ["Monstera", "Ficus"]) {
    assertRefused("2026-05-01  Monstera (Kitchen)\n", "move", name, "--room");
  }
});

test("--room as the room that --room names shows the usage text and changes nothing", () => {
  plantCare("2026-05-01", "add", "Cactus", "30");
  for (const args of [
    ["add", "Fern", "3", "--room", "--room"],
    ["add", "Cactus", "3", "--room", "--room"],
    ["list", "--room", "--room"],
    ["due", "--room", "--room"],
  ]) {
    assertRefused("2026-05-01  Cactus\n", ...args);
  }
});

test("another room name that begins with -- is kept as typed", () => {
  plantCare("2026-05-01", "add", "Monstera", "7", "--room", "--rooms");
  assert.equal(plantCare("2026-05-01", "list", "--room", "--rooms").stdout, "2026-05-01  Monstera (--rooms)\n");
  plantCare("2026-05-01", "move", "Monstera", "--Room");
  assert.equal(plantCare("2026-05-01", "due", "--room", "--Room").stdout, "Monstera\n");
});
