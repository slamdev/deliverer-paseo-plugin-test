#!/usr/bin/env node
import {
  accessSync, chmodSync, closeSync, constants, existsSync, lstatSync, openSync, readFileSync, readlinkSync, realpathSync,
  renameSync, rmSync, statSync, writeFileSync,
} from "node:fs";
import path from "node:path";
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

// Loaded only for a change, and without the warning that Node before 24.15 prints about it, but with every other one.
function sqlite() {
  const { emitWarning } = process;
  process.emitWarning = (warning, ...rest) => {
    if (!String(warning).startsWith("SQLite is an experimental feature")) emitWarning.call(process, warning, ...rest);
  };
  try {
    return process.getBuiltinModule("node:sqlite");
  } finally {
    process.emitWarning = emitWarning;
  }
}

// The file that a symbolic link points to, also one that is not there yet.
function linkTarget(name) {
  try {
    return realpathSync(name);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    if (!lstatSync(name, { throwIfNoEntry: false })?.isSymbolicLink()) return name;
    return linkTarget(path.resolve(realpathSync(path.dirname(name)), readlinkSync(name)));
  }
}

// Renamed over the old file, so that a reader sees either all of the old one or all of the new one.
function write(target, plants) {
  const next = `${target}.tmp`;
  const mode = statSync(target, { throwIfNoEntry: false })?.mode;
  rmSync(next, { force: true }); // left by a process that was killed
  writeFileSync(next, `${JSON.stringify(plants, null, 2)}\n`, { flag: "wx", mode }); // never open to more than the old file
  if (mode !== undefined) chmodSync(next, mode);
  renameSync(next, target);
}

// Open to everyone, so that whoever may write the plants can lock them, whoever made the first change. It stays empty.
function createLock(lock) {
  const mask = process.umask(0);
  try {
    closeSync(openSync(lock, "wx", 0o666));
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  } finally {
    process.umask(mask);
  }
}

// Reads, edits and writes while no other plant-care process does. `edit` returns nothing to leave the plants alone.
// The lock is SQLite's, which the system drops when a process dies, so none is ever left behind.
function change(edit) {
  const target = linkTarget(file);
  createLock(`${target}.lock`);
  const { DatabaseSync } = sqlite();
  const lock = new DatabaseSync(`${target}.lock`, { timeout: 5000 });
  try {
    // SQLite opens a file that it may not write for reading only, and then lets several processes in.
    accessSync(`${target}.lock`, constants.W_OK);
    lock.exec("BEGIN EXCLUSIVE");
    const plants = edit(read());
    if (plants) write(target, plants);
  } finally {
    lock.close();
  }
}

function run([command, name, value]) {
  if (command === "add" && name && value) return change((plants) => addPlant(plants, name, Number(value)));
  if (command === "water" && name) return change((plants) => waterPlant(plants, name, today(), value));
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
    const server = serve({ read, change, photos, today });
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
