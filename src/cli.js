#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { addPlant, duePlants, movePlant, nextWatering, plantsInRoom, waterPlant } from "./plants.js";

const USAGE = `plant-care add <name> <days> [--room <room>]   add a plant and its interval
plant-care move <name> <room>                  note that a plant is in another room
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

function run([command, ...rest]) {
  const { values, positionals } = parseArgs({ args: rest, options: { room: { type: "string" } }, strict: false });
  const [name, days] = positionals;
  const { room } = values;
  const noRoomName = room === "" || room === true; // parseArgs gives true for --room with nothing after it
  if (command === "add" && name && days && !noRoomName) return write(addPlant(read(), name, Number(days), room));
  if (command === "water" && name) return write(waterPlant(read(), name, today));
  // move takes the room as a plain word, so --room does not count there
  if (command === "move" && name && positionals[1]) return write(movePlant(read(), name, positionals[1]));
  if (command === "list" && !noRoomName) {
    for (const plant of plantsInRoom(read(), room)) {
      const inRoom = plant.room === undefined ? "" : `  (${plant.room})`;
      console.log(`${nextWatering(plant, today)}  ${plant.name}${inRoom}`);
    }
    return;
  }
  if (command === "due" && !noRoomName) {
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
