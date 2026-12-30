#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { addPlant, duePlants, movePlant, nextWatering, waterPlant } from "./plants.js";

const USAGE = `plant-care add <name> <days> [--room <room>]   add a plant and its interval
plant-care move <name> <room>                  put a plant in a room
plant-care water <name>                        note that a plant was watered today
plant-care list [--room <room>]                show all plants and when each needs water next
plant-care due [--room <room>]                 show the plants that need water today`;

const file = process.env.PLANT_CARE_FILE ?? "plants.json";
const today = process.env.PLANT_CARE_TODAY ?? new Date().toISOString().slice(0, 10);

function read() {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
}

function write(plants) {
  writeFileSync(file, `${JSON.stringify(plants, null, 2)}\n`);
}

function label({ name, room }) {
  return room ? `${name} (${room})` : name;
}

function inRoom(room) {
  return (plant) => !room || plant.room === room;
}

function readWords(args) {
  try {
    return parseArgs({ args, options: { room: { type: "string" } }, allowPositionals: true });
  } catch {
    throw new Error(USAGE);
  }
}

function run(args) {
  const { values, positionals } = readWords(args);
  const [command, name, value, ...extra] = positionals;
  if (command === "add" && name && value && extra.length === 0) {
    return write(addPlant(read(), name, Number(value), values.room));
  }
  if (command === "list") {
    for (const plant of read().filter(inRoom(values.room))) console.log(`${nextWatering(plant, today)}  ${label(plant)}`);
    return;
  }
  if (command === "due") {
    for (const plant of duePlants(read(), today).filter(inRoom(values.room))) console.log(label(plant));
    return;
  }
  // Every command that takes --room stands above this line.
  if (values.room !== undefined) throw new Error(USAGE);
  if (command === "move" && name && value && extra.length === 0) return write(movePlant(read(), name, value));
  if (command === "water" && name) return write(waterPlant(read(), name, today));
  throw new Error(USAGE);
}

try {
  run(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
