import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { nextWatering, shownWho, waterPlant } from "./plants.js";

const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
// In bytes. A real form is a few hundred.
const BODY_LIMIT = 10_000;
const escapeHtml = (text) => text.replace(/[&<>"']/g, (character) => ENTITIES[character]);

function row(plant, today) {
  const photo = `/photos/${encodeURIComponent(plant.name)}.jpg`;
  const name = escapeHtml(plant.name);
  const who = shownWho(plant, today);
  // A browser changes line breaks in a field, so a name that has one is sent along encoded, which says which plant it is.
  const exactField = /[\r\n]/.test(plant.name)
    ? `\n<input type="hidden" name="exactPlant" value="${Buffer.from(plant.name).toString("base64url")}">`
    : "";
  return `<li><img src="${photo}" alt=""> ${name}: ${nextWatering(plant, today)}${who && ` <em>watered by <span style="white-space: pre-wrap">${escapeHtml(who)}</span></em>`}
<form method="post" action="/waterings">
<input type="hidden" name="plant" value="${name}">${exactField}
<input name="who" aria-label="Who watered ${name}">
<button>Watered today</button>
</form></li>`;
}

const page = (plants, today) => `<!doctype html>
<meta charset="utf-8">
<title>plant-care</title>
<h1>Plants</h1>
<ul>
${plants.map((plant) => row(plant, today)).join("\n")}
</ul>
`;

const fail = (response, error) => response.writeHead(500).end(`${error.message}\n`);

const asSent = (text) => text.replace(/\r\n|\r|\n/g, "\r\n");

// A browser sends every line break in a form field as CR LF, whatever it is in the plant's name.
const named = (plants, name) =>
  plants.find((plant) => plant.name === name) ?? plants.find((plant) => asSent(plant.name) === asSent(name));

const say = (response, status, text) =>
  response.writeHead(status, { "content-type": "text/plain; charset=utf-8" }).end(`${text}\n`);

// A browser says in `Origin` which website sent a form. curl sends none.
function fromOwnPage({ origin, host = "" }) {
  if (origin === undefined) return true;
  // A scheme, a host and perhaps a port, and nothing else.
  if (!/^https?:\/\/[^/\\?#@]+$/i.test(origin)) return false;
  try {
    const from = new URL(origin);
    // Under the same scheme, so that a default port that is written out still matches.
    return from.host === new URL(`${from.protocol}//${host}`).host;
  } catch {
    return false;
  }
}

function saveWatering({ change, today }, request, response) {
  let chunks = [];
  let size = 0;
  // What is over the limit is still read, so that the answer arrives, but none of it is kept.
  request.on("data", (chunk) => {
    if (size > BODY_LIMIT) return;
    size += chunk.length;
    if (size <= BODY_LIMIT) return chunks.push(chunk);
    chunks = [];
    say(response, 413, "The form is too large");
  });
  request.on("end", () => {
    if (size > BODY_LIMIT) return;
    // Runs after `serve` has returned, so its try/catch does not reach here.
    try {
      // Decoded in one piece, because a chunk can end in the middle of a character.
      const form = new URLSearchParams(Buffer.concat(chunks).toString());
      const encoded = form.get("exactPlant");
      const name = encoded === null ? form.get("plant") : Buffer.from(encoded, "base64url").toString();
      if (!name) return say(response, 400, "No plant was named");
      let found = false;
      change((plants) => {
        const plant = encoded === null ? named(plants, name) : plants.find((each) => each.name === name);
        found = Boolean(plant);
        if (found) return waterPlant(plants, plant.name, today(), form.get("who") ?? "");
      });
      if (!found) return say(response, 404, `There is no ${name}`);
      response.writeHead(303, { location: "/" }).end();
    } catch (error) {
      // The error can hold the path of the file or a piece of it, so only whoever runs the server gets it.
      console.error(error);
      say(response, 500, "The watering could not be saved");
    }
  });
}

function answer(plantCare, request, response) {
  const { read, photos, today } = plantCare;
  const { pathname } = new URL(request.url, "http://plant-care");
  if (pathname === "/") {
    // In a frame on another website, a visitor could be made to click a button without knowing it.
    const headers = { "content-type": "text/html", "content-security-policy": "frame-ancestors 'none'" };
    return response.writeHead(200, headers).end(page(read(), today()));
  }
  if (pathname === "/waterings" && request.method === "POST") {
    if (!fromOwnPage(request.headers)) return say(response, 403, "Sent from another website");
    return saveWatering(plantCare, request, response);
  }
  if (pathname.startsWith("/photos/")) {
    const photo = path.join(photos, decodeURIComponent(pathname.slice("/photos/".length)));
    if (existsSync(photo)) return response.writeHead(200, { "content-type": "image/jpeg" }).end(readFileSync(photo));
  }
  response.writeHead(404).end("Not found\n");
}

export function serve(plantCare) {
  return createServer((request, response) => {
    try {
      answer(plantCare, request, response);
    } catch (error) {
      fail(response, error);
    }
  });
}
