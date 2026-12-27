#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { addPlant, duePlants, movePlant, nextWatering, plantsInRoom, waterPlant } from "./plants.js";

const USAGE = `plant-care add <name> <days> [--room <room>]   add a plant, its interval and its room
plant-care water <name>                        note that a plant was watered today
plant-care move <name> <room>                  note that a plant now stands in a room
plant-care list [--room <room>]                show all plants, or one room's, and when each needs water next
plant-care due [--room <room>]                 show the plants that need water today, or one room's`;

const file = process.env.PLANT_CARE_FILE ?? "plants.json";
const today = process.env.PLANT_CARE_TODAY ?? new Date().toISOString().slice(0, 10);

function read() {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
}

function write(plants) {
  writeFileSync(file, `${JSON.stringify(plants, null, 2)}\n`);
}

// The words each command takes after its own name, and the options.
const COMMANDS = {
  add: { words: 2, options: ["room"] },
  water: { words: 1, options: [] },
  move: { words: 2, options: [] },
  list: { words: 0, options: ["room"] },
  due: { words: 0, options: ["room"] },
};

// Returns the checked arguments, or throws the usage text.
function readArguments(args) {
  let parsed;
  try {
    // `multiple` keeps every --room, so that a repeated one can be refused.
    const options = { room: { type: "string", multiple: true } };
    parsed = parseArgs({ args, options, allowPositionals: true });
  } catch {
    throw new Error(USAGE);
  }
  const [command, ...words] = parsed.positionals;
  const takes = Object.hasOwn(COMMANDS, command) ? COMMANDS[command] : undefined;
  const { room: rooms = [] } = parsed.values;
  const namedRooms = command === "move" ? [...rooms, ...words.slice(1)] : rooms;
  const expected =
    takes &&
    words.length === takes.words &&
    words.every((word) => word !== "") &&
    Object.keys(parsed.values).every((option) => takes.options.includes(option)) &&
    rooms.length <= 1 &&
    namedRooms.every((room) => room.trim() !== "");
  if (!expected) throw new Error(USAGE);
  return { command, words, room: rooms[0] };
}

function run(args) {
  const { command, words, room } = readArguments(args);
  const [name, days] = words;
  if (command === "add") return write(addPlant(read(), name, Number(days), room));
  if (command === "water") return write(waterPlant(read(), name, today));
  if (command === "move") return write(movePlant(read(), name, words[1]));
  const plants = room === undefined ? read() : plantsInRoom(read(), room);
  if (command === "list") {
    for (const plant of plants) {
      const inRoom = plant.room === undefined ? "" : ` (${plant.room})`;
      console.log(`${nextWatering(plant, today)}  ${plant.name}${inRoom}`);
    }
    return;
  }
  for (const plant of duePlants(plants, today)) console.log(plant.name);
}

try {
  run(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
