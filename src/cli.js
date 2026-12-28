#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { addPlant, duePlants, nextWatering, shownWho, waterPlant } from "./plants.js";
import { serve } from "./server.js";

const USAGE = `plant-care add <name> <days>   add a plant and its interval
plant-care water <name> [who]  note that a plant was watered today, and by whom
plant-care list                show all plants and when each needs water next
plant-care due                 show the plants that need water today
plant-care serve <port>        show all plants on a web page, for everyone at home`;

const file = process.env.PLANT_CARE_FILE ?? "plants.json";
const photos = process.env.PLANT_CARE_PHOTOS ?? "photos";
// Asked anew each time, because the web page can be up for days.
const today = () => process.env.PLANT_CARE_TODAY ?? new Date().toISOString().slice(0, 10);

function read() {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
}

function write(plants) {
  writeFileSync(file, `${JSON.stringify(plants, null, 2)}\n`);
}

function run([command, name, value]) {
  if (command === "add" && name && value) return write(addPlant(read(), name, Number(value)));
  if (command === "water" && name) return write(waterPlant(read(), name, today(), value));
  if (command === "list") {
    for (const plant of read()) {
      const who = shownWho(plant, today());
      console.log(`${nextWatering(plant, today())}  ${plant.name}${who && ` (watered by ${who})`}`);
    }
    return;
  }
  if (command === "due") {
    for (const plant of duePlants(read(), today())) console.log(plant.name);
    return;
  }
  if (command === "serve" && name) {
    const server = serve({ read, write, photos, today });
    server.listen(Number(name), () => console.log(`http://localhost:${server.address().port}`));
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
