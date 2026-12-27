#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { addPlant, duePlants, nextWatering, recordPlan, waterPlant, wateringPlan } from "./plants.js";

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

function isDate(text = "") {
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text));
}

function run([command, ...args]) {
  const [name, days] = args;
  const [from, to] = args;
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
  if (command === "away" && isDate(from) && isDate(to)) {
    const plan = wateringPlan(read(), from, to);
    for (const { date, name } of plan) console.log(`${date}  ${name}`);
    if (plan.length === 0) console.log("Nothing to water");
    return;
  }
  if (command === "back" && isDate(from) && isDate(to)) return write(recordPlan(read(), from, to < today ? to : today));
  throw new Error(USAGE);
}

try {
  run(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
