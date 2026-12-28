import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import {
  chmodSync, existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { text } from "node:stream/consumers";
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

function start(args, stdio = "ignore", command = process.execPath) {
  const env = { ...process.env, PLANT_CARE_FILE: file, PLANT_CARE_TODAY: "2026-05-01" };
  const child = spawn(command, args, { env, stdio });
  started.push(child);
  return child;
}

const exitOf = async (child) => (await once(child, "exit"))[0];

const plantCare = (...args) => exitOf(start([cli, ...args]));

// The exit status, and all that the command printed to `stream`.
const outcome = async (child, stream) =>
  (await Promise.all([once(child, "close"), text(child[stream])])).map((value, i) => (i ? value : value[0]));

// Returns the address of the page.
async function serve() {
  const server = start([cli, "serve", "0"], ["ignore", "pipe", "ignore"]);
  return String((await once(server.stdout, "data"))[0]).trim();
}

const plants = () => JSON.parse(readFileSync(file, "utf8"));
const names = () => plants().map((plant) => plant.name).sort();

test("a change writes into the file, so that every name of it shows the change", async () => {
  await plantCare("add", "Monstera", "7");
  const other = path.join(folder, "other.json");
  linkSync(file, other);
  assert.equal(await plantCare("add", "Cactus", "30"), 0);
  file = other;
  assert.deepEqual(names(), ["Cactus", "Monstera"]);
});

const noAcl = spawnSync("setfacl", ["--test", "-m", "u:65534:rw", cli]).status !== 0 && "needs setfacl and ACLs";

test("a change keeps the file's ACL", { skip: noAcl }, async () => {
  await plantCare("add", "Monstera", "7");
  assert.equal(spawnSync("setfacl", ["-m", "g::---,u:65534:rw", file]).status, 0);
  const acl = () => String(spawnSync("getfacl", ["-cn", file]).stdout);
  const before = acl();
  assert.match(before, /user:65534:rw-/);
  assert.equal(await plantCare("add", "Cactus", "30"), 0);
  assert.equal(acl(), before);
});

test("a change through a symbolic link writes into the file it points to, and the link stays", async () => {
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

// Runs a command after `mounts`, a line of shell, in a place of its own for mounts, which needs no root.
const mounted = (mounts, ...args) => {
  const command = ["-rm", "sh", "-c", `${mounts} && exec "$@"`, "sh", process.execPath, cli, ...args];
  return exitOf(start(command, "ignore", "unshare"));
};
const noMount =
  spawnSync("unshare", ["-rm", "mount", "--bind", cli, cli]).status !== 0 && "needs unshare and the right to mount";

test("a plants.json that is a mount point is written into", { skip: noMount }, async () => {
  await plantCare("add", "Monstera", "7");
  assert.equal(await mounted(`mount --bind "${file}" "${file}"`, "add", "Cactus", "30"), 0);
  assert.deepEqual(names(), ["Cactus", "Monstera"]);
});

test("a plants.json that can be written in a read-only folder is written into", { skip: noMount }, async () => {
  const home = path.join(folder, "home");
  const source = path.join(folder, "source.json");
  mkdirSync(home);
  writeFileSync(source, "[]");
  writeFileSync(path.join(home, "plants.json"), "");
  file = path.join(home, "plants.json");
  const mounts = `mount --bind "${home}" "${home}" && mount -o remount,bind,ro "${home}" && mount --bind "${source}" "${file}"`;
  assert.equal(await mounted(mounts, "add", "Monstera", "7"), 0);
  assert.equal(JSON.parse(readFileSync(source, "utf8"))[0].name, "Monstera");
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

test("what is written into the lock file stops no change", async () => {
  await plantCare("add", "Monstera", "7");
  writeFileSync(`${file}.lock`, "not a database");
  assert.equal(await plantCare("add", "Cactus", "30"), 0);
  assert.deepEqual(names(), ["Cactus", "Monstera"]);
  assert.equal(statSync(`${file}.lock`).size, 0);
});

// Who may write the lock file may also give it a second name.
test("what is written into a lock file that has a second name stops no change", async () => {
  await plantCare("add", "Monstera", "7");
  linkSync(`${file}.lock`, path.join(folder, "second"));
  writeFileSync(`${file}.lock`, "not a database");
  assert.equal(await plantCare("add", "Cactus", "30"), 0);
  assert.deepEqual(names(), ["Cactus", "Monstera"]);
});

test("what is written into the lock file while it is held lets no one in", async () => {
  await plantCare("add", "Monstera", "7");
  const holder = await holdLock();
  writeFileSync(`${file}.lock`, "not a database");
  const adding = plantCare("add", "Cactus", "30");
  await pause(300);
  assert.deepEqual(names(), ["Monstera"]);
  holder.stdin.end();
  assert.equal(await adding, 0);
  assert.deepEqual(names(), ["Cactus", "Monstera"]);
});

// No other command comes to empty the lock file before the waiting one reads it.
test("what is written into the lock file while a command waits for it does not stop that one", async () => {
  await plantCare("add", "Monstera", "7");
  const holder = await holdLock();
  const waiting = plantCare("add", "Cactus", "30");
  await pause(300);
  writeFileSync(`${file}.lock`, "not a database");
  holder.stdin.end();
  assert.equal(await waiting, 0);
  assert.deepEqual(names(), ["Cactus", "Monstera"]);
});

// Emptying what a link leads to would destroy someone's file, if not everyone may write that anyway.
for (const [kind, link] of [["symbolic", symlinkSync], ["hard", linkSync]]) {
  test(`a lock file that is a ${kind} link to another file leaves that file as it is`, async () => {
    const other = path.join(folder, "other");
    writeFileSync(other, "someone's notes");
    link(other, `${file}.lock`);
    assert.equal(await plantCare("add", "Monstera", "7"), 1);
    assert.equal(readFileSync(other, "utf8"), "someone's notes");
  });
}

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

for (const [lock, had] of [["without", false], ["with", true]]) {
  test(`a change works in a folder that may not be written, ${lock} a lock file`, { skip }, async () => {
    writeFileSync(file, "[]");
    if (had) writeFileSync(`${file}.lock`, "");
    chmodSync(folder, 0o555);
    try {
      assert.equal(await plantCare("add", "Monstera", "7"), 0);
      assert.deepEqual(names(), ["Monstera"]);
      assert.equal(existsSync(`${file}.lock`), had);
    } finally {
      chmodSync(folder, 0o700);
    }
  });
}

test("nothing is changed by who may not write the lock file", { skip }, async () => {
  await plantCare("add", "Monstera", "7");
  chmodSync(`${file}.lock`, 0o444);
  assert.equal(await plantCare("add", "Cactus", "30"), 1);
  assert.deepEqual(names(), ["Monstera"]);
});

test("nothing is changed by who may not write the plants", { skip }, async () => {
  await plantCare("add", "Monstera", "7");
  chmodSync(file, 0o444);
  const adding = start([cli, "add", "Cactus", "30"], ["ignore", "ignore", "pipe"]);
  const [status, error] = await outcome(adding, "stderr");
  assert.equal(status, 1);
  assert.match(error, /^EACCES: permission denied, open /);
  assert.deepEqual(names(), ["Monstera"]);
});

// A seam of its own: loaded before the command, it finishes writing the plants right after the command first read them.
// Only that makes a command read a half-written file for certain.
function finishedAfterFirstRead(whole) {
  const code = `
    import fs from "node:fs";
    import { syncBuiltinESMExports } from "node:module";
    const { readFileSync } = fs;
    let finished = false;
    fs.readFileSync = (name, ...rest) => {
      const read = readFileSync(name, ...rest);
      if (name === ${JSON.stringify(file)} && !finished) {
        finished = true;
        fs.writeFileSync(name, ${JSON.stringify(whole)});
      }
      return read;
    };
    syncBuiltinESMExports();`;
  return ["--import", `data:text/javascript,${encodeURIComponent(code)}`, cli];
}

const whole = JSON.stringify([{ name: "Monstera", interval: 7, lastWatered: null }]);

for (const [state, half] of [["emptied", ""], ["half written", whole.slice(0, 20)]]) {
  test(`who reads the plants while they are ${state} sees the whole of them`, async () => {
    for (const [command, shown] of [["list", "2026-05-01  Monstera\n"], ["due", "Monstera\n"]]) {
      writeFileSync(file, half);
      const reading = start([...finishedAfterFirstRead(whole), command], ["ignore", "pipe", "inherit"]);
      assert.deepEqual(await outcome(reading, "stdout"), [0, shown]);
    }
    writeFileSync(file, half);
    const server = start([...finishedAfterFirstRead(whole), "serve", "0"], ["ignore", "pipe", "inherit"]);
    const address = String((await once(server.stdout, "data"))[0]).trim();
    const answer = await fetch(address);
    assert.equal(answer.status, 200);
    assert.match(await answer.text(), /Monstera: 2026-05-01/);
  });
}

test("a plants.json that stays damaged is reported as it is", async () => {
  writeFileSync(file, "not JSON");
  const listing = start([cli, "list"], ["ignore", "ignore", "pipe"]);
  const [status, error] = await outcome(listing, "stderr");
  assert.equal(status, 1);
  assert.match(error, /^Unexpected token .*"not JSON" is not valid JSON\n$/);
});

// `..` after a link to a folder leads to where that folder is, not back to where the link is.
test("a first change writes where the system leads a link, and later ones use the same lock", async () => {
  mkdirSync(path.join(folder, "elsewhere", "inner"), { recursive: true });
  symlinkSync(path.join("elsewhere", "inner"), path.join(folder, "data"));
  symlinkSync("data/../home.json", file); // not path.join, which would take the `..` out
  const target = path.join(folder, "elsewhere", "home.json");
  for (const name of ["Monstera", "Cactus"]) {
    assert.equal(await plantCare("add", name, "7"), 0);
    assert.ok(existsSync(`${target}.lock`));
    assert.ok(!existsSync(path.join(folder, "home.json")));
    assert.ok(!existsSync(path.join(folder, "home.json.lock")));
  }
  assert.deepEqual(names(), ["Cactus", "Monstera"]);
});
