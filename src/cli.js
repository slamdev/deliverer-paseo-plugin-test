#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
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

// Reads exactly `count` words and the given options, and refuses anything else, also an empty word or value.
function readInput(args, count, options) {
  let input;
  try {
    input = parseArgs({ args, options, allowPositionals: true });
  } catch {
    throw new Error(USAGE);
  }
  const { positionals, values } = input;
  if (positionals.length !== count || [...positionals, ...Object.values(values)].includes("")) throw new Error(USAGE);
  return input;
}

function run([command, ...args]) {
  const [name] = args;
  if (command === "add") {
    const { positionals, values } = readInput(args, 2, { room: { type: "string" } });
    const [plant, days] = positionals;
    return write(addPlant(read(), plant, Number(days), values.room));
  }
  if (command === "move") {
    const [plant, room] = readInput(args, 2, {}).positionals;
    return write(movePlant(read(), plant, room));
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
