#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { addPlant, duePlants, movePlant, nextWatering, plantsInRoom, waterPlant } from "./plants.js";

const USAGE = `plant-care add <name> <days> [--room <room>]   add a plant, its interval and its room
plant-care water <name>                        note that a plant was watered today
plant-care move <name> <room>                  put a plant in a room
plant-care list [--room <room>]                show the plants, or one room's, and when each needs water next
plant-care due [--room <room>]                 show the plants, or one room's, that need water today`;

const file = process.env.PLANT_CARE_FILE ?? "plants.json";
const today = process.env.PLANT_CARE_TODAY ?? new Date().toISOString().slice(0, 10);

function read() {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
}

function write(plants) {
  writeFileSync(file, `${JSON.stringify(plants, null, 2)}\n`);
}

// Each command: how many words it needs, how it takes a room, if at all (--room, or as its last word), and what it does.
const COMMANDS = {
  add: {
    words: 2,
    takesRoom: true,
    run: ([name, days], room) => write(addPlant(read(), name, Number(days), room)),
  },
  water: {
    words: 1,
    run: ([name]) => write(waterPlant(read(), name, today)),
  },
  move: {
    words: 2,
    roomIsLastWord: true,
    run: ([name], room) => write(movePlant(read(), name, room)),
  },
  list: {
    words: 0,
    takesRoom: true,
    run: (words, room) => {
      for (const plant of plantsInRoom(read(), room)) {
        const where = plant.room === undefined ? "" : ` (${plant.room})`;
        console.log(`${nextWatering(plant, today)}  ${plant.name}${where}`);
      }
    },
  },
  due: {
    words: 0,
    takesRoom: true,
    run: (words, room) => {
      for (const plant of duePlants(plantsInRoom(read(), room), today)) console.log(plant.name);
    },
  },
};

// Refuses anything missing or left over with the usage text, before any plants are read. Only --room is an option: it may
// stand anywhere after the command. --room=… is always refused, and any other word is a plain one, also with a leading
// dash.
function readArguments([name, ...words]) {
  if (!Object.hasOwn(COMMANDS, name) || words.some((word) => word.startsWith("--room="))) throw new Error(USAGE);
  const command = COMMANDS[name];
  let room;
  const at = words.indexOf("--room");
  if (command.takesRoom && at !== -1) [, room = ""] = words.splice(at, 2);
  // Any --room still here is left over: given twice, or to a command that does not take it.
  if (words.length !== command.words || !words.every(Boolean) || words.includes("--room")) throw new Error(USAGE);
  if (command.roomIsLastWord) room = words.pop();
  if (room !== undefined && (!room.trim() || room === "--room")) throw new Error(USAGE);
  return { command, words, room };
}

function run(args) {
  const { command, words, room } = readArguments(args);
  command.run(words, room);
}

try {
  run(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
