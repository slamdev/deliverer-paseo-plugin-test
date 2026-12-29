import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";

// The plants of a user. They stay private, so only the release has them.
const sample = JSON.parse(process.env.PLANT_CARE_SAMPLE || "[]");

const folder = mkdtempSync(path.join(tmpdir(), "plant-care-smoke-"));
after(() => rmSync(folder, { recursive: true, force: true }));

test("the list shows every plant of the sample", () => {
  const file = path.join(folder, "plants.json");
  writeFileSync(file, JSON.stringify(sample));
  const cli = path.resolve(import.meta.dirname, "../src/cli.js");
  const env = { ...process.env, PLANT_CARE_FILE: file, PLANT_CARE_TODAY: "2026-05-01" };
  const { status, stdout, stderr } = spawnSync(process.execPath, [cli, "list"], { env, encoding: "utf8" });
  const names = sample.map(({ name }) => JSON.stringify(name)).join(", ");
  assert.equal(status, 0, `The list of the plants ${names} failed: ${stderr}`);
  for (const { name } of sample) assert.ok(stdout.includes(`  ${name}\n`), `${JSON.stringify(name)} is not in the list`);
});
