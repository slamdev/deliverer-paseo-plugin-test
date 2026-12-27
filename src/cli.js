#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { addPlant, duePlants, movePlant, nextWatering, plantsInRoom, waterPlant } from "./plants.js";

const USAGE = `plant-care add <name> <days> [--room <room>]   add a plant and its interval
plant-care move <name> <room>                  put a plant in another room
plant-care water <name>                        note that a plant was watered today
plant-care list [--room <room>]                show plants and when each needs water next
plant-care due [--room <room>]                 show the plants that need water today`;

const file = process.env.PLANT_CARE_FILE ?? "plants.json";
const today = process.env.PLANT_CARE_TODAY ?? new Date().toISOString().slice(0, 10);

function read() {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
}

function write(plants) {
  writeFileSync(file, `${JSON.stringify(plants, null, 2)}\n`);
}

function readArgs(args, wordCount, options) {
  let parsed;
  try {
    parsed = parseArgs({ args, options, allowPositionals: true });
  } catch {
    throw new Error(USAGE);
  }
  const { positionals, values } = parsed;
  const emptyRoom = values.room !== undefined && values.room.trim() === "";
  if (positionals.length !== wordCount || positionals.includes("") || emptyRoom) throw new Error(USAGE);
  return { words: positionals, ...values };
}

function run([command, ...args]) {
  const [name] = args;
  if (command === "add") {
    const { words, room } = readArgs(args, 2, { room: { type: "string" } });
    const [plantName, days] = words;
    return write(addPlant(read(), plantName, Number(days), room));
  }
  if (command === "move") {
    const [plantName, room] = readArgs(args, 2, {}).words;
    if (room.trim() === "") throw new Error(USAGE);
    return write(movePlant(read(), plantName, room));
  }
  if (command === "water" && name) return write(waterPlant(read(), name, today));
  if (command === "list") {
    const { room } = readArgs(args, 0, { room: { type: "string" } });
    for (const plant of plantsInRoom(read(), room)) {
      const room = plant.room === undefined ? "" : ` (${plant.room})`;
      console.log(`${nextWatering(plant, today)}  ${plant.name}${room}`);
    }
    return;
  }
  if (command === "due") {
    const { room } = readArgs(args, 0, { room: { type: "string" } });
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
