#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { addPlant, duePlants, movePlant, nextWatering, plantsIn, waterPlant } from "./plants.js";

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

function run(args) {
  const [command, name, moveTo] = args;
  // Read by hand: a strict option parser takes the -1 in `add Monstera -1` for an option.
  const roomFlagIndex = args.indexOf("--room");
  const room = roomFlagIndex === -1 ? undefined : args[roomFlagIndex + 1];
  const roomOk = roomFlagIndex === -1 || Boolean(room);
  if (command === "add") {
    const [, plant, interval] = roomFlagIndex === -1 ? args : args.slice(0, roomFlagIndex);
    if (plant && interval && roomOk) return write(addPlant(read(), plant, Number(interval), room));
  }
  if (command === "water" && name) return write(waterPlant(read(), name, today));
  if (command === "move" && name && moveTo) return write(movePlant(read(), name, moveTo));
  if (command === "list" && roomOk) {
    for (const plant of plantsIn(read(), room)) {
      const suffix = plant.room ? ` (${plant.room})` : "";
      console.log(`${nextWatering(plant, today)}  ${plant.name}${suffix}`);
    }
    return;
  }
  if (command === "due" && roomOk) {
    for (const plant of duePlants(plantsIn(read(), room), today)) console.log(plant.name);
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
