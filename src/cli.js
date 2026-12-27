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

function readRoom(room) {
  return room === undefined ? read() : plantsInRoom(read(), room);
}

function list(room) {
  for (const plant of readRoom(room)) {
    const inRoom = plant.room === undefined ? "" : ` (${plant.room})`;
    console.log(`${nextWatering(plant, today)}  ${plant.name}${inRoom}`);
  }
}

function due(room) {
  for (const plant of duePlants(readRoom(room), today)) console.log(plant.name);
}

// What each command takes after its own name, words and options, and what it does with them.
const COMMANDS = {
  add: {
    words: ["name", "days"],
    options: ["room"],
    run: ([name, days], room) => write(addPlant(read(), name, Number(days), room)),
  },
  water: { words: ["name"], options: [], run: ([name]) => write(waterPlant(read(), name, today)) },
  move: { words: ["name", "room"], options: [], run: ([name, room]) => write(movePlant(read(), name, room)) },
  list: { words: [], options: ["room"], run: (_, room) => list(room) },
  due: { words: [], options: ["room"], run: (_, room) => due(room) },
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
  const spec = Object.hasOwn(COMMANDS, command) ? COMMANDS[command] : undefined;
  const { room: rooms = [] } = parsed.values;
  const isValid =
    spec &&
    words.length === spec.words.length &&
    words.every((word) => word !== "") &&
    Object.keys(parsed.values).every((option) => spec.options.includes(option)) &&
    rooms.length <= 1 &&
    [...rooms, ...words.filter((_, i) => spec.words[i] === "room")].every((room) => room.trim() !== "");
  if (!isValid) throw new Error(USAGE);
  return { spec, words, room: rooms[0] };
}

function run(args) {
  const { spec, words, room } = readArguments(args);
  spec.run(words, room);
}

try {
  run(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
