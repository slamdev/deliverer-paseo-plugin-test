#!/usr/bin/env node
import {
  accessSync, chmodSync, chownSync, closeSync, constants, existsSync, ftruncateSync, lstatSync, openSync, readFileSync,
  readlinkSync, realpathSync, renameSync, rmSync, statSync, writeFileSync,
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

const NOT_ALLOWED = ["EACCES", "EPERM", "EROFS"];
// What says that a new file cannot take the old one's place, though the old one may still be writable.
const REPLACE_REFUSED = [...NOT_ALLOWED, "EINVAL", "EBUSY"];

// Writes a new file and renames it over the old one, so that a reader sees either all of the old one or all of the new
// one. Says false, and leaves nothing behind, if the new one cannot take the old one's place.
function replace(target, text) {
  const next = `${target}.tmp`;
  const old = statSync(target, { throwIfNoEntry: false });
  try {
    rmSync(next, { force: true }); // left by a process that was killed
    writeFileSync(next, text, { flag: "wx", mode: old && 0o600 }); // never open to more than the old file
    if (old) {
      chownSync(next, old.uid, old.gid);
      chmodSync(next, old.mode);
    }
    renameSync(next, target);
    return true;
  } catch (error) {
    if (!REPLACE_REFUSED.includes(error.code)) throw error;
    try {
      rmSync(next, { force: true });
    } catch (removal) {
      if (!REPLACE_REFUSED.includes(removal.code)) throw removal; // else there is none, as none could be made
    }
    return false;
  }
}

// Into the old file, which keeps all that it is, if a new one cannot take its place. A reader can then see half of it.
function write(target, plants) {
  const text = `${JSON.stringify(plants, null, 2)}\n`;
  if (!replace(target, text)) writeFileSync(target, text);
}

// Open to everyone, so that whoever may write the plants can lock them, whoever made the first change. Nothing of ours
// is ever written into it.
// Says false if there is none and the folder does not allow one, which is no reason to refuse a change.
function ensureLock(lock) {
  const mask = process.umask(0);
  try {
    closeSync(openSync(lock, "wx", 0o666));
  } catch (error) {
    if (error.code !== "EEXIST") {
      if (!NOT_ALLOWED.includes(error.code)) throw error;
      return Boolean(lstatSync(lock, { throwIfNoEntry: false }));
    }
  } finally {
    process.umask(mask);
  }
  return true;
}

// SQLite refuses a lock file that something was written into. Emptying it takes away no one's lock, as SQLite's locks
// do not depend on what is in the file. But closing it drops every lock that this process has on it, so it must have
// none. A link can lead to someone's file, which stays as it is: a symbolic one always, and a file with several names
// unless everyone may write it anyway, as they may our lock. Says whether there was something to empty.
function emptyIfWritten(lockFile) {
  const found = lstatSync(lockFile);
  const someones = found.nlink > 1 && !(found.mode & constants.S_IWOTH);
  if (!found.isFile() || someones || found.size === 0) return false;
  const opened = openSync(lockFile, constants.O_WRONLY | constants.O_NOFOLLOW);
  try {
    ftruncateSync(opened);
  } finally {
    closeSync(opened);
  }
  return true;
}

// Returns the lock once no one else has it. Closing it lets go.
function takeLock(lockFile) {
  const { DatabaseSync } = sqlite();
  const deadline = Date.now() + 5000;
  emptyIfWritten(lockFile);
  for (let attempt = 1; ; attempt++) {
    const lock = new DatabaseSync(lockFile, { timeout: Math.max(deadline - Date.now(), 0) });
    try {
      // SQLite opens a file that it may not write for reading only, and then lets several processes in.
      accessSync(lockFile, constants.W_OK);
      // Nothing is written to the lock, and a journal on disk would need a folder that may be written.
      lock.exec("PRAGMA journal_mode = MEMORY");
      lock.exec("BEGIN EXCLUSIVE");
      return lock;
    } catch (error) {
      lock.close();
      // Something can be written into it while this process waits for it.
      if (attempt === 3 || !emptyIfWritten(lockFile)) throw error;
    }
  }
}

// Reads, edits and writes while no other plant-care process does. `edit` returns nothing to leave the plants alone.
// The lock is SQLite's, which the system drops when a process dies, so none is ever left behind.
function change(edit) {
  const target = linkTarget(file);
  const apply = () => {
    const plants = edit(read());
    if (plants) write(target, plants);
  };
  if (!ensureLock(`${target}.lock`)) return apply();
  const lock = takeLock(`${target}.lock`);
  try {
    apply();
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
