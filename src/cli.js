#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { addPlant, duePlants, history, nextWatering, snoozePlant, waterPlant } from "./plants.js";

const USAGE = `plant-care add <name> <days>      add a plant and its interval
plant-care water <name>           note that a plant was watered today
plant-care snooze <name> <days>   set the next watering of a plant to <days> from today
plant-care history <name>         show the waterings of a plant, the newest first
plant-care list                   show all plants and when each needs water next
plant-care due                    show the plants that need water today`;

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
  if (command === "snooze" && name && days) return write(snoozePlant(read(), name, Number(days), today));
  if (command === "history" && name) {
    for (const { date, daysLate } of history(read(), name)) {
      console.log(daysLate ? `${date}  ${daysLate} ${daysLate === 1 ? "day" : "days"} late` : date);
    }
    return;
  }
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
