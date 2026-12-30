import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";

// The plants of a user, each with the date on which it needs water next. They stay private, so only the release has
// them.
const sample = JSON.parse(process.env.PLANT_CARE_SAMPLE || "[]");

const folder = mkdtempSync(path.join(tmpdir(), "plant-care-smoke-"));
after(() => rmSync(folder, { recursive: true, force: true }));

test("the list has the right date for every plant of the sample", () => {
  const file = path.join(folder, "plants.json");
  writeFileSync(file, JSON.stringify(sample.map(({ plant }) => plant)));
  const cli = path.resolve(import.meta.dirname, "../src/cli.js");
  const env = { ...process.env, PLANT_CARE_FILE: file, PLANT_CARE_TODAY: "2026-05-01" };
  const { status, stdout, stderr } = spawnSync(process.execPath, [cli, "list"], { env, encoding: "utf8" });
  assert.equal(status, 0, `The list failed: ${stderr}`);
  const lines = stdout.trimEnd().split("\n");
  for (const { plant, next } of sample) {
    const line = lines.find((one) => one.endsWith(`  ${plant.name}`));
    assert.equal(line, `${next}  ${plant.name}`, `The list has a wrong line for the plant ${JSON.stringify(plant)}`);
  }
});
