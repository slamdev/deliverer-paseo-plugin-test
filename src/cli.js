#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { addPlant, duePlants, movePlant, nextWatering, plantsIn, waterPlant } from "./plants.js";

const USAGE = `plant-care add <name> <days> [--room <room>]   add a plant and its interval
plant-care move <name> <room>                  put a plant in another room, or in a first one
plant-care water <name>                        note that a plant was watered today
plant-care list [--room <room>]                show the plants and when each needs water next
plant-care due [--room <room>]                 show the plants that need water today`;

const file = process.env.PLANT_CARE_FILE ?? "plants.json";
const today = process.env.PLANT_CARE_TODAY ?? new Date().toISOString().slice(0, 10);

function read() {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
}

function write(plants) {
  writeFileSync(file, `${JSON.stringify(plants, null, 2)}\n`);
}

// The words must be one room name and nothing else. A room may start with `-`.
function roomArgument([room, ...more]) {
  if (!room?.trim() || more.length > 0) throw new Error(USAGE);
  return room;
}

// The room that `--room` names, if it stands first in the words left over. Other words are ignored.
function roomFrom([option, ...words]) {
  return option === "--room" ? roomArgument(words) : undefined;
}

function run([command, ...words]) {
  const [name, days, ...rest] = words;
  if (command === "add" && name && days) {
    const room = roomFrom(rest);
    return write(addPlant(read(), name, Number(days), room));
  }
  if (command === "water" && name) return write(waterPlant(read(), name, today));
  if (command === "move" && name) {
    const room = roomArgument(words.slice(1));
    return write(movePlant(read(), name, room));
  }
  if (command === "list") {
    const roomFilter = roomFrom(words);
    for (const plant of plantsIn(read(), roomFilter)) {
      const room = plant.room === undefined ? "" : ` (${plant.room})`;
      console.log(`${nextWatering(plant, today)}  ${plant.name}${room}`);
    }
    return;
  }
  if (command === "due") {
    const roomFilter = roomFrom(words);
    for (const plant of duePlants(plantsIn(read(), roomFilter), today)) console.log(plant.name);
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
