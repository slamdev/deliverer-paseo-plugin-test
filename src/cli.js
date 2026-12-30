#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { addPlant, duePlants, movePlant, nextWatering, plantsInRoom, waterPlant } from "./plants.js";

const USAGE = `plant-care add <name> <days> [--room <room>]   add a plant and its interval, in a room if given
plant-care move <name> <room>                  put a plant in another room
plant-care water <name>                        note that a plant was watered today
plant-care list [--room <room>]                show all plants, or those of a room, and when each needs water next
plant-care due [--room <room>]                 show the plants that need water today, or those of a room`;

const file = process.env.PLANT_CARE_FILE ?? "plants.json";
const today = process.env.PLANT_CARE_TODAY ?? new Date().toISOString().slice(0, 10);

function read() {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
}

function write(plants) {
  writeFileSync(file, `${JSON.stringify(plants, null, 2)}\n`);
}

function run(args) {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { room: { type: "string" } } });
  const [command, name, daysOrRoom] = positionals;
  if (command === "add" && name && daysOrRoom) return write(addPlant(read(), name, Number(daysOrRoom), values.room));
  if (command === "water" && name) return write(waterPlant(read(), name, today));
  if (command === "move" && name && daysOrRoom) return write(movePlant(read(), name, daysOrRoom));
  if (command === "list") {
    for (const plant of plantsInRoom(read(), values.room)) {
      const room = plant.room ? ` (${plant.room})` : "";
      console.log(`${nextWatering(plant, today)}  ${plant.name}${room}`);
    }
    return;
  }
  if (command === "due") {
    for (const plant of duePlants(plantsInRoom(read(), values.room), today)) console.log(plant.name);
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
