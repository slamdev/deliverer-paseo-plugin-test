import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";

const folder = mkdtempSync(path.join(tmpdir(), "plant-care-smoke-"));
after(() => rmSync(folder, { recursive: true, force: true }));

function plantCare(variables, ...args) {
  const cli = path.resolve(import.meta.dirname, "../src/cli.js");
  const own = { PLANT_CARE_FILE: path.join(folder, "plants.json"), PLANT_CARE_TODAY: "2026-05-01" };
  return spawnSync(process.execPath, [cli, ...args], { env: { ...process.env, ...own, ...variables }, encoding: "utf8" });
}

test("the list on this computer is the one that everybody sees", () => {
  plantCare({}, "add", "Monstera", "7");
  plantCare({}, "add", "Cactus", "30");
  plantCare({}, "water", "Cactus");
  const { status, stdout } = plantCare({}, "list");
  assert.equal(status, 0);
  assert.match(stdout, /Monstera\n.*Cactus\n$/);
  assert.equal(stdout, plantCare({ TZ: "UTC" }, "list").stdout);
});
