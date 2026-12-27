#!/usr/bin/env node
import {
  accessSync,
  chmodSync,
  constants,
  existsSync,
  lstatSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { getSystemErrorMessage } from "node:util";
import { calendarFile } from "./calendar.js";
import { addPlant, duePlants, intervalProblem, nextWatering, waterPlant } from "./plants.js";

const USAGE = `plant-care add <name> <days>   add a plant and its interval
plant-care water <name>        note that a plant was watered today
plant-care list                show all plants and when each needs water next
plant-care due                 show the plants that need water today
plant-care export <file>       write a calendar file of when the plants need water`;

const file = process.env.PLANT_CARE_FILE ?? "plants.json";
const today = process.env.PLANT_CARE_TODAY ?? new Date().toISOString().slice(0, 10);

function read() {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
}

function write(plants) {
  writeFileSync(file, `${JSON.stringify(plants, null, 2)}\n`);
}

// Writes beside the file and then renames, so that a write that fails leaves an existing file whole.
// A link is not followed: the new file takes its place. A file keeps its permissions, and one that is read-only is not
// replaced.
function replaceFile(name, text) {
  const existing = lstatSync(name, { throwIfNoEntry: false });
  const kept = existing && !existing.isSymbolicLink() ? existing : undefined;
  if (kept) accessSync(name, constants.W_OK);
  const temporary = path.join(path.dirname(name), `.plant-care-${process.pid}.tmp`);
  try {
    writeFileSync(temporary, text);
    if (kept) chmodSync(temporary, kept.mode);
    renameSync(temporary, name);
  } finally {
    rmSync(temporary, { force: true });
  }
}

function run([command, name, days]) {
  if (command === "add" && name && days) return write(addPlant(read(), name, Number(days)));
  if (command === "water" && name) return write(waterPlant(read(), name, today));
  if (command === "list") {
    for (const plant of read()) console.log(`${nextWatering(plant, today)}  ${plant.name}`);
    return;
  }
  if (command === "due") {
    for (const plant of duePlants(read(), today)) console.log(plant.name);
    return;
  }
  if (command === "export" && name) {
    if (!/\.ics$/i.test(name)) throw new Error("The calendar file's name has to end in .ics");
    const plants = read();
    if (plants.length === 0) throw new Error("There are no plants");
    for (const plant of plants) {
      const problem = intervalProblem(plant.interval);
      if (problem) throw new Error(`${plant.name}: ${problem}`);
    }
    const calendar = calendarFile(plants, today);
    try {
      replaceFile(name, calendar);
    } catch (error) {
      throw new Error(`Cannot write ${name}: ${getSystemErrorMessage(error.errno)}`);
    }
    console.log(`Wrote ${plants.length} ${plants.length === 1 ? "plant" : "plants"} to ${name}`);
    return;
  }
  throw new Error(USAGE);
}

try {
  run(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
