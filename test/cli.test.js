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
