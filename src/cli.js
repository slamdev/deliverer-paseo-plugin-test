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

// Only --room is an option. Every other word is a plain word in its place, also one that starts with a dash.
function readWords(args) {
  // parseArgs would stop reading options at "--", which is a plain word here
  const stand = args.map((word) => (word === "--" ? "-" : word));
  const { tokens } = parseArgs({ args: stand, options: { room: { type: "string" } }, strict: false, tokens: true });
  const optionAt = new Set();
  let room;
  for (const { kind, rawName, index, value, inlineValue } of tokens) {
    if (kind !== "option" || rawName !== "--room") continue;
    optionAt.add(index);
    if (value !== undefined && !inlineValue) optionAt.add(index + 1);
    room = inlineValue === false ? args[index + 1] : (value ?? ""); // --room with nothing after it names no room
  }
  return { words: args.filter((_, index) => !optionAt.has(index)), room };
}

function run([command, ...rest]) {
  const { words, room } = readWords(rest);
  const [name] = words;
  const [, days] = words; // add <name> <days>
  const [, newRoom] = words; // move <name> <room>
  const noRoomName = room === "";
  if (command === "add" && name && days && !noRoomName) return write(addPlant(read(), name, Number(days), room));
  if (command === "water" && name) return write(waterPlant(read(), name, today));
  // move takes the room as a plain word, so --room does not count there
  if (command === "move" && name && newRoom) return write(movePlant(read(), name, newRoom));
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
