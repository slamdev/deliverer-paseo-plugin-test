#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { addPlant, duePlants, movePlant, nextWatering, waterPlant } from "./plants.js";

const USAGE = `plant-care add <name> <days> [--room <room>]   add a plant and its interval
plant-care move <name> <room>                  put a plant in a room
plant-care water <name>                        note that a plant was watered today
plant-care list                                show all plants and when each needs water next
plant-care due                                 show the plants that need water today`;

const file = process.env.PLANT_CARE_FILE ?? "plants.json";
const today = process.env.PLANT_CARE_TODAY ?? new Date().toISOString().slice(0, 10);

function read() {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
}

function write(plants) {
  writeFileSync(file, `${JSON.stringify(plants, null, 2)}\n`);
}

function run(args) {
  const [command, name, days] = args;
  if (command === "add") {
    // Read by hand: a strict option parser takes the -1 in `add Monstera -1` for an option.
    const flag = args.indexOf("--room");
    const [, plant, interval] = flag === -1 ? args : args.slice(0, flag);
    const room = flag === -1 ? undefined : args[flag + 1];
    if (plant && interval && (flag === -1 || room)) return write(addPlant(read(), plant, Number(interval), room));
  }
  if (command === "water" && name) return write(waterPlant(read(), name, today));
  if (command === "move" && name && args[2]) return write(movePlant(read(), name, args[2]));
  if (command === "list") {
    for (const plant of read()) {
      const room = plant.room ? ` (${plant.room})` : "";
      console.log(`${nextWatering(plant, today)}  ${plant.name}${room}`);
    }
    return;
  }
  if (command === "due") {
    for (const plant of duePlants(read(), today)) console.log(plant.name);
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
