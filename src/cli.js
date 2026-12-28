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

function run([command, name, days, option, value]) {
  if (command === "add" && name && days && !(option === "--room" && !value)) {
    const room = option === "--room" ? value : undefined;
    return write(addPlant(read(), name, Number(days), room));
  }
  if (command === "water" && name) return write(waterPlant(read(), name, today));
  // `move` takes the room as its third word, where `add` takes the days.
  if (command === "move" && name && days) return write(movePlant(read(), name, days));
  if ((command === "list" || command === "due") && name === "--room" && !days) throw new Error(USAGE);
  if (command === "list") {
    for (const plant of plantsInRoom(read(), name === "--room" ? days : undefined)) {
      const room = plant.room ? ` (${plant.room})` : "";
      console.log(`${nextWatering(plant, today)}  ${plant.name}${room}`);
    }
    return;
  }
  if (command === "due") {
    const plants = plantsInRoom(read(), name === "--room" ? days : undefined);
    for (const plant of duePlants(plants, today)) console.log(plant.name);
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
