#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { addPlant, duePlants, movePlant, nextWatering, plantsInRoom, waterPlant } from "./plants.js";

const USAGE = `plant-care add <name> <days> [--room <room>]   add a plant, its interval and its room
plant-care water <name>                        note that a plant was watered today
plant-care move <name> <room>                  move a plant to a room
plant-care list [--room <room>]                show all plants, or a room's, and when each needs water next
plant-care due [--room <room>]                 show the plants, or a room's, that need water today`;

const file = process.env.PLANT_CARE_FILE ?? "plants.json";
const today = process.env.PLANT_CARE_TODAY ?? new Date().toISOString().slice(0, 10);

const ROOM_OPTION = { room: { type: "string" } };

function read() {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
}

function write(plants) {
  writeFileSync(file, `${JSON.stringify(plants, null, 2)}\n`);
}

// Reads the words and options of a command that refuses what it does not expect.
function readInput(args, wordCount, options = {}) {
  let input;
  try {
    input = parseArgs({ args, options, allowPositionals: true });
  } catch {
    throw new Error(USAGE);
  }
  if (input.positionals.length !== wordCount || input.positionals.includes("") || input.values.room === "") {
    throw new Error(USAGE);
  }
  return input;
}

function run([command, ...args]) {
  if (command === "add") {
    const { values, positionals } = readInput(args, 2, ROOM_OPTION);
    const [name, days] = positionals;
    return write(addPlant(read(), name, Number(days), values.room));
  }
  if (command === "water" && args[0]) return write(waterPlant(read(), args[0], today));
  if (command === "move") {
    const [name, room] = readInput(args, 2).positionals;
    return write(movePlant(read(), name, room));
  }
  if (command === "list") {
    const { values } = readInput(args, 0, ROOM_OPTION);
    for (const plant of plantsInRoom(read(), values.room)) {
      const room = plant.room ? ` (${plant.room})` : "";
      console.log(`${nextWatering(plant, today)}  ${plant.name}${room}`);
    }
    return;
  }
  if (command === "due") {
    const { values } = readInput(args, 0, ROOM_OPTION);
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
