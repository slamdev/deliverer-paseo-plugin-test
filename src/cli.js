#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { addPlant, duePlants, nextWatering, waterPlant } from "./plants.js";

const USAGE = `plant-care add <name> <days> [--room <room>]   add a plant and its interval, in a room if one is given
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

function run([command, name, days, ...rest]) {
  if (command === "add" && name && days) {
    const flag = rest.indexOf("--room");
    const room = flag === -1 ? undefined : rest[flag + 1];
    if (flag !== -1 && !room) throw new Error(USAGE);
    return write(addPlant(read(), name, Number(days), room));
  }
  if (command === "water" && name) return write(waterPlant(read(), name, today));
  if (command === "list") {
    for (const plant of read()) {
      const room = plant.room === undefined ? "" : ` (${plant.room})`;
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
