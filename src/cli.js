#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { calendarText } from "./calendar.js";
import { addPlant, duePlants, nextWatering, waterPlant } from "./plants.js";

const USAGE = `plant-care add <name> <days>   add a plant and its interval
plant-care water <name>        note that a plant was watered today
plant-care list                show all plants and when each needs water next
plant-care due                 show the plants that need water today
plant-care export <file>       write a calendar file with the waterings`;

const file = process.env.PLANT_CARE_FILE ?? "plants.json";
const today = process.env.PLANT_CARE_TODAY ?? new Date().toISOString().slice(0, 10);

function read() {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
}

function write(plants) {
  writeFileSync(file, `${JSON.stringify(plants, null, 2)}\n`);
}

function exportCalendar(target) {
  if (!target.toLowerCase().endsWith(".ics")) throw new Error("The calendar file's name has to end in .ics");
  const plants = read();
  if (plants.length === 0) throw new Error("There are no plants");
  writeFileSync(target, calendarText(plants, today, new Date()));
  console.log(`Wrote ${target} with ${plants.length} ${plants.length === 1 ? "plant" : "plants"}`);
  console.log("Before you import it, delete the old calendar and create it again (see the README)");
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
  const calendarFile = name;
  if (command === "export" && calendarFile) return exportCalendar(calendarFile);
  throw new Error(USAGE);
}

try {
  run(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
