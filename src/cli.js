#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { addPlant, duePlants, nextWatering, plantsIn, waterPlant } from "./plants.js";

const USAGE = `plant-care add <name> <days> [--room <room>]   add a plant, its interval and its room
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

// What each command takes: how many words, and whether it takes --room <room>.
const COMMANDS = {
  add: { words: 2, takesRoom: true },
  water: { words: 1 },
  list: { words: 0, takesRoom: true },
  due: { words: 0, takesRoom: true },
};

const isBlank = (word) => word.trim() === "";

// Checks all the words of a command line, so that nothing is read or changed for a wrong one.
function parse([command, ...rest]) {
  if (!Object.hasOwn(COMMANDS, command)) throw new Error(USAGE);
  const { words, takesRoom } = COMMANDS[command];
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
  if (args.length !== words || args.includes("") || rest.some((word) => word.startsWith("--room="))) {
    throw new Error(USAGE);
  }
  return { command, args, room };
}

function run(argv) {
  const { command, args: [name, days], room } = parse(argv);
  if (command === "add") return write(addPlant(read(), name, Number(days), room));
  if (command === "water") return write(waterPlant(read(), name, today));
  if (command === "list") {
    for (const plant of plantsIn(read(), room)) {
      const room = plant.room === undefined ? "" : ` (${plant.room})`;
      console.log(`${nextWatering(plant, today)}  ${plant.name}${room}`);
    }
    return;
  }
  if (command === "due") {
    for (const plant of duePlants(plantsIn(read(), room), today)) console.log(plant.name);
  }
}

try {
  run(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
