#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { addPlant, duePlants, movePlant, nextWatering, plantsInRoom, waterPlant } from "./plants.js";

const USAGE = `plant-care add <name> <days> [--room <room>]   add a plant, its interval and its room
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

// Takes `--room` and the name after it out of the arguments; what is left is read by position.
function separateRoom(args) {
  const words = [];
  let room;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--room") {
      room = args[++i];
      if (!room) throw new Error("--room needs the name of a room");
    } else words.push(args[i]);
  }
  return { words, room };
}

function run(args) {
  const { words, room } = separateRoom(args);
  const [command, name, days] = words;
  if (command === "add" && name && days) return write(addPlant(read(), name, Number(days), room));
  const targetRoom = words[2]; // of `move`, where `add` has its days
  if (command === "move" && name && targetRoom) return write(movePlant(read(), name, targetRoom));
  if (command === "water" && name) return write(waterPlant(read(), name, today));
  if (command === "list") {
    for (const plant of plantsInRoom(read(), room)) {
      const suffix = plant.room === undefined ? "" : ` (${plant.room})`;
      console.log(`${nextWatering(plant, today)}  ${plant.name}${suffix}`);
    }
    return;
  }
  if (command === "due") {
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
