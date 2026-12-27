#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { calendarFile } from "./calendar.js";
import { addPlant, duePlants, nextWatering, waterPlant } from "./plants.js";

const USAGE = `plant-care add <name> <days>   add a plant and its interval
plant-care water <name>        note that a plant was watered today
plant-care list                show all plants and when each needs water next
plant-care due                 show the plants that need water today
plant-care export <file>       write all plants to a calendar file`;

const file = process.env.PLANT_CARE_FILE ?? "plants.json";
const today = process.env.PLANT_CARE_TODAY ?? new Date().toISOString().slice(0, 10);

function read() {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
}

function write(plants) {
  writeFileSync(file, `${JSON.stringify(plants, null, 2)}\n`);
}

function exportCalendar(calendarPath) {
  if (!/\.ics$/i.test(calendarPath)) throw new Error("The file name must end in .ics");
  const plants = read();
  if (plants.length === 0) throw new Error("There are no plants");
  try {
    writeFileSync(calendarPath, calendarFile(plants, today));
  } catch (error) {
    const reason = error.code === "ENOENT" ? "the folder does not exist" : error.message;
    throw new Error(`Cannot write ${calendarPath}: ${reason}`);
  }
  console.log(`Wrote ${plants.length} ${plants.length === 1 ? "plant" : "plants"} to ${calendarPath}`);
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
  if (command === "export" && name !== undefined && days === undefined) return exportCalendar(name);
  throw new Error(USAGE);
}

try {
  run(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
