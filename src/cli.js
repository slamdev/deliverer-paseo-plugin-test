#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { addPlant, duePlants, nextWatering, recordPlan, waterPlant, wateringPlan } from "./plants.js";

const USAGE = `plant-care add <name> <days>   add a plant and its interval
plant-care water <name>        note that a plant was watered today
plant-care list                show all plants and when each needs water next
plant-care due                 show the plants that need water today
plant-care away <from> <to>    print the watering plan of the days between
plant-care back <from> <to>    record the waterings of a trip`;

const file = process.env.PLANT_CARE_FILE ?? "plants.json";
const today = process.env.PLANT_CARE_TODAY ?? new Date().toISOString().slice(0, 10);

function read() {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
}

function write(plants) {
  writeFileSync(file, `${JSON.stringify(plants, null, 2)}\n`);
}

function isDate(text) {
  const time = Date.parse(text);
  // Date.parse reads 30 February as a day in March, so the day has to come out as it went in.
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(time) && new Date(time).toISOString().startsWith(text);
}

function checkTrip(from, to) {
  for (const date of [from, to]) {
    if (!isDate(date)) throw new Error(`${date} is not a date in the form YYYY-MM-DD`);
  }
  if (to < from) throw new Error("The return date is before the departure date");
}

function run([command, ...args]) {
  const [name, days] = args;
  const [from, to] = args;
  const hasBothDates = from && to;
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
  if (command === "away" && hasBothDates) {
    checkTrip(from, to);
    const plan = wateringPlan(read(), from, to);
    for (const { date, name } of plan) console.log(`${date}  ${name}`);
    if (plan.length === 0) console.log("Nothing to water");
    return;
  }
  if (command === "back" && hasBothDates) {
    checkTrip(from, to);
    return write(recordPlan(read(), from, to < today ? to : today));
  }
  throw new Error(USAGE);
}

try {
  run(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
