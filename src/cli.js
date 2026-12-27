#!/usr/bin/env node
import {
  accessSync,
  chmodSync,
  constants,
  existsSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { addNote, addPlant, duePlants, nextWatering, shownNote, waterPlant } from "./plants.js";
import { serve } from "./server.js";

const USAGE = `plant-care add <name> <days>   add a plant and its interval
plant-care water <name>        note that a plant was watered today
plant-care note <name> <text>  leave a note for whoever waters the plant next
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
  const json = `${JSON.stringify(plants, null, 2)}\n`;
  // A new file has no plants to lose. Writing it directly also follows a link that points to no file yet.
  if (!existsSync(file)) return writeFileSync(file, json);
  // Written beside the file and then moved over it, so that a write that fails halfway leaves the old plants.
  const target = realpathSync(file);
  accessSync(target, constants.W_OK); // Moving over a read-only file would succeed.
  const copy = `${target}.${process.pid}.tmp`;
  try {
    writeFileSync(copy, json);
    chmodSync(copy, statSync(target).mode);
    renameSync(copy, target);
  } finally {
    rmSync(copy, { force: true });
  }
}

function run([command, name, ...rest]) {
  const [value] = rest;
  if (command === "add" && name && value) return write(addPlant(read(), name, Number(value)));
  if (command === "water" && name) return write(waterPlant(read(), name, today()));
  if (command === "note" && name && rest.length) return write(addNote(read(), name, rest.join(" "), today()));
  if (command === "list") {
    for (const plant of read()) {
      const note = shownNote(plant, today());
      console.log(`${nextWatering(plant, today())}  ${plant.name}${note && ` (${note})`}`);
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
