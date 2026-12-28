#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { addPlant, duePlants, movePlant, nextWatering, plantsIn, waterPlant } from "./plants.js";

const USAGE = `plant-care add <name> <days> [--room <room>]   add a plant and its interval, in a room if one is given
plant-care move <name> <room>                  put a plant in a room
plant-care water <name>                        note that a plant was watered today
plant-care list [--room <room>]                show all plants, or one room's, and when each needs water next
plant-care due [--room <room>]                 show the plants that need water today, or only one room's`;

const file = process.env.PLANT_CARE_FILE ?? "plants.json";
const today = process.env.PLANT_CARE_TODAY ?? new Date().toISOString().slice(0, 10);

function read() {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
}

function write(plants) {
  writeFileSync(file, `${JSON.stringify(plants, null, 2)}\n`);
}

// The word after `--room`, or undefined without `--room`.
function roomOf(words) {
  const flag = words.indexOf("--room");
  if (flag === -1) return undefined;
  if (!words[flag + 1]) throw new Error(USAGE);
  return words[flag + 1];
}

function readRoom(room) {
  return room === undefined ? read() : plantsIn(read(), room);
}

function run([command, name, days, ...rest]) {
  if (command === "add" && name && days) {
    const room = roomOf(rest);
    return write(addPlant(read(), name, Number(days), room));
  }
  // For `move`, the third word is the room.
  if (command === "move" && name && days) return write(movePlant(read(), name, days));
  if (command === "water" && name) return write(waterPlant(read(), name, today));
  if (command === "list") {
    for (const plant of readRoom(roomOf([name, days, ...rest]))) {
      const room = plant.room === undefined ? "" : ` (${plant.room})`;
      console.log(`${nextWatering(plant, today)}  ${plant.name}${room}`);
    }
    return;
  }
  if (command === "due") {
    for (const plant of duePlants(readRoom(roomOf([name, days, ...rest])), today)) console.log(plant.name);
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
