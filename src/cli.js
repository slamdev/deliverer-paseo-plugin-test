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

// The room that `--room` names, if it stands first in the words left over. Other words are ignored.
function roomFrom([option, room, ...more]) {
  if (option !== "--room") return undefined;
  if (!room?.trim() || more.length > 0) throw new Error(USAGE);
  return room;
}

// `move` takes exactly the name and the room, read by position: a room may start with `-`.
function moveArguments([name, room, ...more]) {
  if (!name || !room?.trim() || more.length > 0) throw new Error(USAGE);
  return [name, room];
}

function run([command, ...words]) {
  const [name, days, ...rest] = words;
  if (command === "add" && name && days) {
    return write(addPlant(read(), name, Number(days), roomFrom(rest)));
  }
  if (command === "water" && name) return write(waterPlant(read(), name, today));
  if (command === "move") {
    const [plant, room] = moveArguments(words);
    return write(movePlant(read(), plant, room));
  }
  if (command === "list") {
    for (const plant of plantsIn(read(), roomFrom(words))) {
      const room = plant.room === undefined ? "" : ` (${plant.room})`;
      console.log(`${nextWatering(plant, today)}  ${plant.name}${room}`);
    }
    return;
  }
  if (command === "due") {
    for (const plant of duePlants(plantsIn(read(), roomFrom(words)), today)) console.log(plant.name);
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
