#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { addPlant, duePlants, nextWatering, waterPlant, wateringPlan } from "./plants.js";

const USAGE = `plant-care add <name> <days>   add a plant and its interval
plant-care water <name>        note that a plant was watered today
plant-care list                show all plants and when each needs water next
plant-care due                 show the plants that need water today
plant-care away <from> <to>    print the watering plan of a trip
plant-care back <from> <to>    record the waterings of a trip`;

const file = process.env.PLANT_CARE_FILE ?? "plants.json";
const today = process.env.PLANT_CARE_TODAY ?? new Date().toISOString().slice(0, 10);

function read() {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
}

function write(plants) {
  writeFileSync(file, `${JSON.stringify(plants, null, 2)}\n`);
}

function run([command, ...args]) {
  const [name, days] = args;
  if (command === "add" && name && days) return write(addPlant(read(), name, Number(days)));
  if (command === "water" && name) return write(waterPlant(read(), name, today));
  if (command === "list") {
    for (const plant of read()) console.log(`${nextWatering(plant, today)}  ${plant.name}`);
    return;
  }
  const [from, to] = args;
  if (command === "away" && from && to) {
    const plan = wateringPlan(read(), from, to);
    for (const watering of plan) console.log(`${watering.date}  ${watering.name}`);
    if (plan.length === 0) console.log("Nothing to water");
    return;
  }
  if (command === "back" && from && to) {
    const plants = read();
    const plan = wateringPlan(plants, from, to);
    // The plan is in the order of the dates, so the last watering of each plant is the one that stays.
    return write(plan.reduce((watered, { name, date }) => waterPlant(watered, name, date), plants));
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
