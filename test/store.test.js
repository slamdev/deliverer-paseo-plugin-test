import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  chmodSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { setTimeout as pause } from "node:timers/promises";

const cli = path.resolve(import.meta.dirname, "../src/cli.js");

let folder;
let file;
let started;

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "plant-care-"));
  file = path.join(folder, "plants.json");
  started = [];
});

afterEach(() => {
  for (const child of started) child.kill("SIGKILL");
  rmSync(folder, { recursive: true, force: true });
});

function start(args, stdio = "ignore") {
  const env = { ...process.env, PLANT_CARE_FILE: file, PLANT_CARE_TODAY: "2026-05-01" };
  const child = spawn(process.execPath, args, { env, stdio });
  started.push(child);
  return child;
}

async function plantCare(...args) {
  const [status] = await once(start([cli, ...args]), "exit");
  return status;
}

// Returns the address of the page.
async function serve() {
  const server = start([cli, "serve", "0"], ["ignore", "pipe", "ignore"]);
  return String((await once(server.stdout, "data"))[0]).trim();
}

const plants = () => JSON.parse(readFileSync(file, "utf8"));
const names = () => plants().map((plant) => plant.name).sort();

test("a change replaces the file, so that a reader never sees half of one", async () => {
  await plantCare("add", "Monstera", "7");
  const old = path.join(folder, "old.json");
  linkSync(file, old); // the file as a reader has it open
  const before = readFileSync(old, "utf8");
  await plantCare("add", "Cactus", "30");
  assert.equal(readFileSync(old, "utf8"), before);
  assert.deepEqual(names(), ["Cactus", "Monstera"]);
});

test("a change keeps the file's permissions", async () => {
  await plantCare("add", "Monstera", "7");
  chmodSync(file, 0o660);
  await plantCare("water", "Monstera");
  assert.equal(statSync(file).mode & 0o777, 0o660);
});

test("a change through a symbolic link replaces the file it points to, and the link stays", async () => {
  mkdirSync(path.join(folder, "shared"));
  const target = path.join(folder, "shared", "home.json");
  symlinkSync(path.join("shared", "home.json"), file);
  // The first change finds a link to a file that is not there yet.
  assert.equal(await plantCare("add", "Monstera", "7"), 0);
  assert.equal(await plantCare("add", "Cactus", "30"), 0);
  assert.ok(lstatSync(file).isSymbolicLink());
  assert.equal(JSON.parse(readFileSync(target, "utf8")).length, 2);
});

test("no change is lost when many commands and the web page change at once", async () => {
  await plantCare("add", "Monstera", "7");
  const address = await serve();
  const added = Array.from({ length: 20 }, (_, i) => `Fern ${i}`);
  let adding = true;
  const watering = (async () => {
    const statuses = new Set();
    while (adding) {
      const body = new URLSearchParams({ plant: "Monstera", who: "Kim" });
      statuses.add((await fetch(`${address}/waterings`, { method: "POST", body, redirect: "manual" })).status);
    }
    return [...statuses];
  })();
  const statuses = await Promise.all(added.map((name) => plantCare("add", name, "7")));
  adding = false;
  assert.deepEqual(statuses, added.map(() => 0));
  assert.deepEqual(await watering, [303]);
  assert.deepEqual(names(), [...added, "Monstera"].sort());
  assert.equal(plants().find((plant) => plant.name === "Monstera").wateredBy, "Kim");
});

// Holds the lock as another plant-care process does, until it is killed or its input ends.
async function holdLock() {
  const code = `
    const { DatabaseSync } = require("node:sqlite");
    new DatabaseSync(${JSON.stringify(`${file}.lock`)}).exec("BEGIN EXCLUSIVE");
    console.log("held");
    process.stdin.resume();`;
  const holder = start(["-e", code], ["pipe", "pipe", "inherit"]);
  await once(holder.stdout, "data");
  return holder;
}

test("a command waits while another process changes the plants, and a reading one does not", async () => {
  await plantCare("add", "Monstera", "7");
  const holder = await holdLock();
  assert.equal(await plantCare("list"), 0);
  const adding = plantCare("add", "Cactus", "30");
  await pause(300);
  assert.deepEqual(names(), ["Monstera"]);
  holder.stdin.end();
  assert.equal(await adding, 0);
  assert.deepEqual(names(), ["Cactus", "Monstera"]);
});

test("a process that was killed while it changed the plants blocks no one", async () => {
  const holder = await holdLock();
  holder.kill("SIGKILL");
  await once(holder, "exit");
  assert.equal(await plantCare("add", "Monstera", "7"), 0);
});

test("a change that fails on the web page does not keep others out", async () => {
  await plantCare("add", "Monstera", "7");
  const saved = readFileSync(file);
  const address = await serve();
  writeFileSync(file, "not JSON");
  const body = new URLSearchParams({ plant: "Monstera" });
  assert.equal((await fetch(`${address}/waterings`, { method: "POST", body })).status, 500);
  writeFileSync(file, saved);
  assert.equal(await plantCare("add", "Cactus", "30"), 0);
});

test("a temporary file left by a killed process is no obstacle", async () => {
  writeFileSync(`${file}.tmp`, "half a fi", { mode: 0o400 });
  assert.equal(await plantCare("add", "Monstera", "7"), 0);
  assert.deepEqual(names(), ["Monstera"]);
});

// Not only whoever made the first change may then use the lock, also if plants.json is shared only later.
test("the lock file is open to everyone, whoever made it and with whatever umask", async () => {
  const mask = process.umask(0o077); // the commands inherit it
  try {
    await plantCare("add", "Monstera", "7");
  } finally {
    process.umask(mask);
  }
  assert.equal(statSync(`${file}.lock`).mode & 0o777, 0o666);
  assert.equal(statSync(file).mode & 0o777, 0o600);
});

// Root may write every file.
const skip = process.getuid?.() === 0 && "run by root";

test("nothing is changed by who may not write the lock file", { skip }, async () => {
  await plantCare("add", "Monstera", "7");
  chmodSync(`${file}.lock`, 0o444);
  assert.equal(await plantCare("add", "Cactus", "30"), 1);
  assert.deepEqual(names(), ["Monstera"]);
});
