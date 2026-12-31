#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { addPlant, duePlants, movePlant, nextWatering, plantsInRoom, waterPlant } from "./plants.js";

const USAGE = `plant-care add <name> <days> [--room <room>]   add a plant and its interval, in a room if given
plant-care water <name>                        note that a plant was watered today
plant-care move <name> <room>                  note that a plant now stands in another room
plant-care list [--room <room>]                show all plants, or those of a room, and when each needs water next
plant-care due [--room <room>]                 show the plants that need water today, of a room if given`;

const file = process.env.PLANT_CARE_FILE ?? "plants.json";
const today = process.env.PLANT_CARE_TODAY ?? new Date().toISOString().slice(0, 10);

function read() {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
}

function write(plants) {
  writeFileSync(file, `${JSON.stringify(plants, null, 2)}\n`);
}

function label({ name, room }) {
  return room === undefined ? name : `${name} (${room})`;
}

function run(args) {
  const options = { room: { type: "string" } };
  const { positionals, values } = parseArgs({ args, options, strict: false, allowPositionals: true });
  const [command, name, daysOrRoom] = positionals;
  const badRoom = values.room === true || values.room === "";
  if (command === "add" && name && daysOrRoom && !badRoom) return write(addPlant(read(), name, Number(daysOrRoom), values.room));
  if (command === "water" && name) return write(waterPlant(read(), name, today));
  if (command === "move" && name && daysOrRoom) return write(movePlant(read(), name, daysOrRoom));
  if (command === "list" && !badRoom) {
    for (const plant of plantsInRoom(read(), values.room)) console.log(`${nextWatering(plant, today)}  ${label(plant)}`);
    return;
  }
  if (command === "due" && !badRoom) {
    for (const plant of duePlants(plantsInRoom(read(), values.room), today)) console.log(label(plant));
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
