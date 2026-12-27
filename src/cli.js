#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { addPlant, duePlants, movePlant, nextWatering, plantsIn, waterPlant } from "./plants.js";

const USAGE = `plant-care add <name> <days> [--room <room>]   add a plant, its interval and its room
plant-care water <name>                        note that a plant was watered today
plant-care move <name> <room>                  put a plant in another room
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

// What each command takes: how many words, which of them names a room, and whether it takes --room <room>.
// Its run gets those words and the --room value once all of them are checked.
const COMMANDS = {
  add: {
    wordCount: 2,
    takesRoom: true,
    run: ([name, interval], room) => write(addPlant(read(), name, Number(interval), room)),
  },
  water: { wordCount: 1, run: ([name]) => write(waterPlant(read(), name, today)) },
  move: { wordCount: 2, roomWord: 1, run: ([name, room]) => write(movePlant(read(), name, room)) },
  list: {
    wordCount: 0,
    takesRoom: true,
    run: (words, room) => {
      for (const plant of plantsIn(read(), room)) {
        const roomSuffix = plant.room === undefined ? "" : ` (${plant.room})`;
        console.log(`${nextWatering(plant, today)}  ${plant.name}${roomSuffix}`);
      }
    },
  },
  due: {
    wordCount: 0,
    takesRoom: true,
    run: (words, room) => {
      for (const plant of duePlants(plantsIn(read(), room), today)) console.log(plant.name);
    },
  },
};

const isBlank = (word) => word.trim() === "";

// Checks all the words of a command line, so that nothing is read or changed for a wrong one.
function parse([command, ...rest]) {
  if (!Object.hasOwn(COMMANDS, command)) throw new Error(USAGE);
  const { wordCount, takesRoom, roomWord } = COMMANDS[command];
  const args = [];
  let room;
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] !== "--room") {
      args.push(rest[i]);
      continue;
    }
    const value = rest[++i];
    if (!takesRoom || room !== undefined || value === undefined || value === "--room" || isBlank(value)) {
      throw new Error(USAGE);
    }
    room = value;
  }
  const blankRoom = roomWord !== undefined && args.length === wordCount && isBlank(args[roomWord]);
  if (args.length !== wordCount || args.includes("") || blankRoom || rest.some((word) => word.startsWith("--room="))) {
    throw new Error(USAGE);
  }
  return { command, args, room };
}

function run(argv) {
  const { command, args, room } = parse(argv);
  COMMANDS[command].run(args, room);
}

try {
  run(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
