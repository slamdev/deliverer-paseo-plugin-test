import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { addNote, nextWatering, Refused, shownNote } from "./plants.js";

// Far more than a note and the name of its plant need.
const BODY_LIMIT = 64 * 1024;
const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (text) => text.replace(/[&<>"']/g, (character) => ENTITIES[character]);

function row(plant, today) {
  const photo = `/photos/${encodeURIComponent(plant.name)}.jpg`;
  const name = escapeHtml(plant.name);
  return `<li><img src="${photo}" alt=""> ${name}: ${nextWatering(plant, today)} <em>${escapeHtml(shownNote(plant, today))}</em>
<form method="post" action="/notes">
<input type="hidden" name="plant" value="${name}">
<input name="text" aria-label="Note on ${name}" required>
<button>Leave a note</button>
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

function fail(response, error) {
  response.writeHead(error instanceof Refused ? 400 : 500).end(`${error.message}\n`);
}

// A browser says in Origin which website the form is on. Other programs need not send it.
function fromElsewhere({ headers: { origin, host } }) {
  if (origin === undefined) return false;
  return !URL.canParse(origin) || new URL(origin).host !== host?.toLowerCase();
}

function saveNote({ read, write, today }, request, response) {
  let body = "";
  // What comes after the limit is read and dropped.
  request.on("data", (chunk) => {
    if (body.length < BODY_LIMIT) body = (body + chunk).slice(0, BODY_LIMIT);
  });
  request.on("end", () => {
    try {
      const form = new URLSearchParams(body);
      write(addNote(read(), form.get("plant"), form.get("text"), today()));
      response.writeHead(303, { location: "/" }).end();
    } catch (error) {
      fail(response, error);
    }
  });
}

function answer(plantCare, request, response) {
  const { read, photos, today } = plantCare;
  const { pathname } = new URL(request.url, "http://plant-care");
  if (pathname === "/") {
    return response.writeHead(200, { "content-type": "text/html" }).end(page(read(), today()));
  }
  if (pathname === "/notes" && request.method === "POST") {
    if (fromElsewhere(request)) return response.writeHead(403).end("A note is left from this page only\n");
    return saveNote(plantCare, request, response);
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
