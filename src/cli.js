#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { calendarFile } from "./calendar.js";
import { addPlant, duePlants, nextWatering, waterPlant } from "./plants.js";

const USAGE = `plant-care add <name> <days>   add a plant and its interval
plant-care water <name>        note that a plant was watered today
plant-care list                show all plants and when each needs water next
plant-care due                 show the plants that need water today
plant-care export <file>       write a calendar file of when each plant needs water`;

const file = process.env.PLANT_CARE_FILE ?? "plants.json";
const today = process.env.PLANT_CARE_TODAY ?? localDate(new Date());

function localDate(time) {
  const twoDigits = (number) => String(number).padStart(2, "0");
  return `${time.getFullYear()}-${twoDigits(time.getMonth() + 1)}-${twoDigits(time.getDate())}`;
}

function read() {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
}

function write(plants) {
  writeFileSync(file, `${JSON.stringify(plants, null, 2)}\n`);
}

function exportCalendar(path) {
  if (!path.toLowerCase().endsWith(".ics")) throw new Error("The calendar file's name must end in .ics");
  const plants = read();
  if (plants.length === 0) throw new Error("There are no plants");
  writeFileSync(path, calendarFile(plants, today, new Date()));
}

function run([command, nameOrPath, days]) {
  if (command === "export" && nameOrPath) return exportCalendar(nameOrPath);
  if (command === "add" && nameOrPath && days) return write(addPlant(read(), nameOrPath, Number(days)));
  if (command === "water" && nameOrPath) return write(waterPlant(read(), nameOrPath, today));
  if (command === "list") {
    for (const plant of read()) console.log(`${nextWatering(plant, today)}  ${plant.name}`);
    return;
  }
  if (command === "due") {
    for (const plant of duePlants(read(), today)) console.log(plant.name);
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
