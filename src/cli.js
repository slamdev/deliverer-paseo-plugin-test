#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { addPlant, duePlants, movePlant, nextWatering, plantsInRoom, waterPlant } from "./plants.js";

const USAGE = `plant-care add <name> <days> [--room <room>]   add a plant and its interval, in a room if named
plant-care water <name>                        note that a plant was watered today
plant-care move <name> <room>                  move a plant to a room
plant-care list [--room <room>]                show all plants or a room's, with when each needs water next
plant-care due [--room <room>]                 show the plants that need water today, of all or of a room`;

const file = process.env.PLANT_CARE_FILE ?? "plants.json";
const today = process.env.PLANT_CARE_TODAY ?? new Date().toISOString().slice(0, 10);

function read() {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
}

function write(plants) {
  writeFileSync(file, `${JSON.stringify(plants, null, 2)}\n`);
}

// The room that `--room <room>` names, or undefined without the option.
function readRoom([option, value, ...surplus]) {
  if (option === undefined) return undefined;
  if (option !== "--room" || !value || value === "--room" || surplus.length > 0) throw new Error(USAGE);
  return value;
}

function run([command, ...args]) {
  if (command === "add") {
    const [name, days, ...options] = args;
    if (name && days) {
      const room = readRoom(options);
      return write(addPlant(read(), name, Number(days), room));
    }
  }
  if (command === "water") {
    const [name] = args;
    if (name) return write(waterPlant(read(), name, today));
  }
  if (command === "move") {
    const [name, room, ...surplus] = args;
    if (name && room && room !== "--room" && surplus.length === 0) return write(movePlant(read(), name, room));
  }
  if (command === "list") {
    const room = readRoom(args);
    for (const plant of plantsInRoom(read(), room)) {
      const suffix = plant.room ? ` (${plant.room})` : "";
      console.log(`${nextWatering(plant, today)}  ${plant.name}${suffix}`);
    }
    return;
  }
  if (command === "due") {
    const room = readRoom(args);
    for (const plant of duePlants(plantsInRoom(read(), room), today)) console.log(plant.name);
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
