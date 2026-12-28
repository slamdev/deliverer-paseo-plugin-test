#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { addPlant, duePlants, movePlant, nextWatering, waterPlant } from "./plants.js";

const USAGE = `plant-care add <name> <days> [--room <room>]   add a plant and its interval, in a room if one is given
plant-care water <name>                        note that a plant was watered today
plant-care move <name> <room>                  record the room a plant is in now
plant-care list [--room <room>]                show all plants, or those of a room, and when each needs water next
plant-care due [--room <room>]                 show the plants, or those of a room, that need water today`;

const file = process.env.PLANT_CARE_FILE ?? "plants.json";
const today = process.env.PLANT_CARE_TODAY ?? new Date().toISOString().slice(0, 10);

function read() {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
}

function write(plants) {
  writeFileSync(file, `${JSON.stringify(plants, null, 2)}\n`);
}

function inRoom(plants, room) {
  return room === undefined ? plants : plants.filter((plant) => plant.room === room);
}

function run(args) {
  const options = { room: { type: "string" }, help: { type: "boolean", short: "h" } };
  const { values, positionals } = parseArgs({ args, options, allowPositionals: true });
  const [command, name, daysOrRoom] = positionals;
  const { room } = values;
  if (values.help || room === "") throw new Error(USAGE);
  if (command === "add" && name && daysOrRoom) return write(addPlant(read(), name, Number(daysOrRoom), room));
  if (command === "water" && name) return write(waterPlant(read(), name, today));
  if (command === "move" && name && daysOrRoom) return write(movePlant(read(), name, daysOrRoom));
  if (command === "list") {
    for (const plant of inRoom(read(), room)) {
      const roomSuffix = plant.room ? ` (${plant.room})` : "";
      console.log(`${nextWatering(plant, today)}  ${plant.name}${roomSuffix}`);
    }
    return;
  }
  if (command === "due") {
    for (const plant of duePlants(inRoom(read(), room), today)) console.log(plant.name);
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
