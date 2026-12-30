#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { addPlant, duePlants, nextWatering, upcomingWaterings, waterPlant } from "./plants.js";

const USAGE = `plant-care add <name> <days>   add a plant and its interval
plant-care water <name>        note that a plant was watered today
plant-care list                show all plants and when each needs water next
plant-care due                 show the plants that need water today
plant-care upcoming <days>     show every watering in the next days`;

const file = process.env.PLANT_CARE_FILE ?? "plants.json";
const today = process.env.PLANT_CARE_TODAY ?? new Date().toISOString().slice(0, 10);

function read() {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
}

function write(plants) {
  writeFileSync(file, `${JSON.stringify(plants, null, 2)}\n`);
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
  // For this command, the number of days stands where the others have a name.
  if (command === "upcoming" && name?.trim() && !Number.isNaN(Number(name))) {
    const count = Number(name);
    const waterings = upcomingWaterings(read(), today, count);
    if (waterings.length === 0) console.log(`Nothing needs water in the next ${count} ${count === 1 ? "day" : "days"}`);
    for (const watering of waterings) console.log(`${watering.date}  ${watering.name}`);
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
