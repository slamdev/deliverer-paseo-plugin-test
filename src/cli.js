#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { addPlant, duePlants, nextWatering, notePlant, waterPlant } from "./plants.js";
import { createWeb } from "./web.js";

const USAGE = `plant-care add <name> <days>   add a plant and its interval
plant-care water <name>        note that a plant was watered today
plant-care note <name> <text>  keep a note on a plant, in place of the one before
plant-care list                show all plants and when each needs water next
plant-care due                 show the plants that need water today
plant-care serve [port]        show the plants on a web page, on port 8080 unless told otherwise`;

const file = process.env.PLANT_CARE_FILE ?? "plants.json";
const today = process.env.PLANT_CARE_TODAY ?? new Date().toISOString().slice(0, 10);

function read() {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
}

function write(plants) {
  writeFileSync(file, `${JSON.stringify(plants, null, 2)}\n`);
}

function run([command, name, value, ...rest]) {
  if (command === "add" && name && value) return write(addPlant(read(), name, Number(value)));
  if (command === "water" && name) return write(waterPlant(read(), name, today));
  if (command === "note" && name && value && rest.length === 0) return write(notePlant(read(), name, value));
  if (command === "list") {
    for (const plant of read()) console.log(`${nextWatering(plant, today)}  ${plant.name}`);
    return;
  }
  if (command === "due") {
    for (const plant of duePlants(read(), today)) console.log(plant.name);
    return;
  }
  if (command === "serve") {
    const photos = path.join(path.dirname(file), "photos");
    const web = createWeb({ read, today, photos });
    web.listen(Number(name ?? 8080), "127.0.0.1", () => {
      console.log(`http://127.0.0.1:${web.address().port}/`);
    });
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
