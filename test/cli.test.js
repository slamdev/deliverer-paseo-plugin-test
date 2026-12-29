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

test("the history shows every watering, the newest first", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  plantCare("2026-05-08", "water", "Monstera");
  plantCare("2026-05-12", "water", "Monstera");
  assert.equal(plantCare("2026-05-12", "history", "Monstera").stdout, "2026-05-12\n2026-05-08\n2026-05-01\n");
});

test("the history says by how many days a watering was late", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera");
  plantCare("2026-05-09", "water", "Monstera"); // due on 05-08
  plantCare("2026-05-19", "water", "Monstera"); // due on 05-16
  plantCare("2026-05-20", "water", "Monstera"); // early
  assert.equal(
    plantCare("2026-05-20", "history", "Monstera").stdout,
    "2026-05-20\n2026-05-19  3 days late\n2026-05-09  1 day late\n2026-05-01\n",
  );
});

test("a plants file from before the history has its last watering as the first entry", () => {
  const before = [{ name: "Monstera", interval: 7, lastWatered: "2026-05-01" }];
  writeFileSync(path.join(folder, "plants.json"), `${JSON.stringify(before, null, 2)}\n`);
  assert.equal(plantCare("2026-05-02", "history", "Monstera").stdout, "2026-05-01\n");
  plantCare("2026-05-10", "water", "Monstera"); // due on 05-08
  assert.equal(plantCare("2026-05-10", "history", "Monstera").stdout, "2026-05-10  2 days late\n2026-05-01\n");
});

test("a plant without waterings has an empty history", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  const { status, stdout } = plantCare("2026-05-01", "history", "Monstera");
  assert.equal(status, 0);
  assert.equal(stdout, "");
});

test("the history of an unknown plant is refused", () => {
  const { status, stderr } = plantCare("2026-05-01", "history", "Ficus");
  assert.equal(status, 1);
  assert.equal(stderr, "There is no Ficus\n");
});
