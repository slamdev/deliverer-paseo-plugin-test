#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { addPlant, duePlants, movePlant, nextWatering, plantsInRoom, waterPlant } from "./plants.js";

const USAGE = `plant-care add <name> <days> [--room <room>]   add a plant, its interval and its room
plant-care water <name>                        note that a plant was watered today
plant-care move <name> <room>                  put a plant in another room, or in its first one
plant-care list [--room <room>]                show all plants, or a room's, and when each needs water next
plant-care due [--room <room>]                 show the plants, or a room's, that need water today`;

const file = process.env.PLANT_CARE_FILE ?? "plants.json";
const today = process.env.PLANT_CARE_TODAY ?? new Date().toISOString().slice(0, 10);

function read() {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
}

function write(plants) {
  writeFileSync(file, `${JSON.stringify(plants, null, 2)}\n`);
}

// The words after a command's usual arguments: none, or exactly `--room <room>`.
function readRoom(words) {
  if (words.length === 0) return undefined;
  const [option, room] = words;
  if (words.length === 2 && option === "--room" && room) return room;
  throw new Error(USAGE);
}

function withRoom({ name, room }) {
  return room ? `${name} (${room})` : name;
}

function run([command, ...args]) {
  const [name] = args;
  if (command === "add") {
    const [, days, ...words] = args;
    if (name && days) return write(addPlant(read(), name, Number(days), readRoom(words)));
  }
  if (command === "water" && name) return write(waterPlant(read(), name, today));
  if (command === "move") {
    const [, room, ...extra] = args;
    if (name && room && extra.length === 0) return write(movePlant(read(), name, room));
  }
  if (command === "list") {
    for (const plant of plantsInRoom(read(), readRoom(args))) console.log(`${nextWatering(plant, today)}  ${withRoom(plant)}`);
    return;
  }
  if (command === "due") {
    for (const plant of duePlants(plantsInRoom(read(), readRoom(args)), today)) console.log(withRoom(plant));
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
