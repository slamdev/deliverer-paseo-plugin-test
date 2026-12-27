#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { addPlant, duePlants, inRoom, movePlant, nextWatering, waterPlant } from "./plants.js";

const USAGE = `plant-care add <name> <days> [--room <room>]   add a plant, its interval and its room
plant-care water <name>                        note that a plant was watered today
plant-care move <name> <room>                  put a plant in a room
plant-care list [--room <room>]                show the plants, or one room's, and when each needs water next
plant-care due [--room <room>]                 show the plants, or one room's, that need water today`;

// The words each command needs, and whether it also takes --room.
const COMMANDS = {
  add: { words: 2, takesRoom: true },
  water: { words: 1 },
  move: { words: 2 },
  list: { words: 0, takesRoom: true },
  due: { words: 0, takesRoom: true },
};

const file = process.env.PLANT_CARE_FILE ?? "plants.json";
const today = process.env.PLANT_CARE_TODAY ?? new Date().toISOString().slice(0, 10);

function read() {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
}

function write(plants) {
  writeFileSync(file, `${JSON.stringify(plants, null, 2)}\n`);
}

// Refuses anything missing or left over with the usage text, before any plants are read. Only --room is an option: it may
// stand anywhere after the command, and any other word is a plain one, also with a leading dash.
function readArguments([command, ...words]) {
  if (!Object.hasOwn(COMMANDS, command)) throw new Error(USAGE);
  const expected = COMMANDS[command];
  let room;
  const at = words.indexOf("--room");
  if (expected.takesRoom && at !== -1) [, room = ""] = words.splice(at, 2);
  // Any --room still here is left over: given twice, or to a command that does not take it.
  if (words.length !== expected.words || !words.every(Boolean) || words.includes("--room")) throw new Error(USAGE);
  // move takes its room as a plain word.
  if (command === "move") room = words.pop();
  if (room !== undefined && (!room.trim() || room === "--room")) throw new Error(USAGE);
  return { command, words, room };
}

function run(args) {
  const { command, words, room } = readArguments(args);
  const [name, days] = words;

  if (command === "add") return write(addPlant(read(), name, Number(days), room));
  if (command === "water") return write(waterPlant(read(), name, today));
  if (command === "move") return write(movePlant(read(), name, room));
  if (command === "list") {
    for (const plant of inRoom(read(), room)) {
      const where = plant.room === undefined ? "" : ` (${plant.room})`;
      console.log(`${nextWatering(plant, today)}  ${plant.name}${where}`);
    }
    return;
  }
  for (const plant of duePlants(inRoom(read(), room), today)) console.log(plant.name);
}

try {
  run(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
