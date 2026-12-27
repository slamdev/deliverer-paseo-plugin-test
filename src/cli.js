#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { addPlant, duePlants, movePlant, nextWatering, waterPlant } from "./plants.js";

const USAGE = `plant-care add <name> <days> [--room <room>]   add a plant, its interval and its room
plant-care water <name>                        note that a plant was watered today
plant-care move <name> <room>                  move a plant to a room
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

// Reads the words and options of a command that refuses what it does not expect.
function readInput(args, words, options = {}) {
  let input;
  try {
    input = parseArgs({ args, options, allowPositionals: true });
  } catch {
    throw new Error(USAGE);
  }
  if (input.positionals.length !== words || input.positionals.includes("") || input.values.room === "") {
    throw new Error(USAGE);
  }
  return input;
}

function run([command, ...args]) {
  if (command === "add") {
    const { values, positionals } = readInput(args, 2, { room: { type: "string" } });
    const [name, days] = positionals;
    return write(addPlant(read(), name, Number(days), values.room));
  }
  if (command === "water" && args[0]) return write(waterPlant(read(), args[0], today));
  if (command === "move") {
    const [name, room] = readInput(args, 2).positionals;
    return write(movePlant(read(), name, room));
  }
  if (command === "list") {
    readInput(args, 0);
    for (const plant of read()) {
      const room = plant.room ? ` (${plant.room})` : "";
      console.log(`${nextWatering(plant, today)}  ${plant.name}${room}`);
    }
    return;
  }
  if (command === "due") {
    readInput(args, 0);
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
