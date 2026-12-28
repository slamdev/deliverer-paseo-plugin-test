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

test("the list shows who watered a plant, until that is too long ago", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera", "Kim");
  assert.equal(plantCare("2026-05-04", "list").stdout, "2026-05-08  Monstera (watered by Kim)\n");
  assert.equal(plantCare("2026-05-20", "list").stdout, "2026-05-08  Monstera\n");
});

test("a watering without a name shows none", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera", "Kim");
  plantCare("2026-05-02", "water", "Monstera");
  assert.equal(plantCare("2026-05-02", "list").stdout, "2026-05-09  Monstera\n");
});

test("who watered a plant is shown for 7 days, the day of the watering being the first", () => {
  plantCare("2026-05-01", "add", "Monstera", "7");
  plantCare("2026-05-01", "water", "Monstera", "Kim");
  assert.equal(plantCare("2026-05-07", "list").stdout, "2026-05-08  Monstera (watered by Kim)\n");
  assert.equal(plantCare("2026-05-08", "list").stdout, "2026-05-08  Monstera\n");
});

test("a command prints no warning of Node's own, and other warnings are still printed", () => {
  for (const args of [["add", "Monstera", "7"], ["water", "Monstera"], ["list"], ["due"]]) {
    assert.equal(plantCare("2026-05-01", ...args).stderr, "", args[0]);
  }
  // Warns as the command ends, after all that it does itself.
  const warn = `data:text/javascript,process.once("beforeExit", () => process.emitWarning("something else"))`;
  const cli = path.resolve(import.meta.dirname, "../src/cli.js");
  const env = { ...process.env, PLANT_CARE_FILE: path.join(folder, "plants.json") };
  const { stderr } = spawnSync(process.execPath, ["--import", warn, cli, "water", "Monstera"], { env, encoding: "utf8" });
  assert.match(stderr, /Warning: something else/);
});
