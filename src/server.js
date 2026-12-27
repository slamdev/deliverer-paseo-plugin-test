import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { addNote, Refused, nextWatering, shownNote } from "./plants.js";

// Room for a long name and a text that is well over a note's length, percent-encoded.
const BODY_BYTES = 8 * 1024;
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

// A browser names the page a form was on in Origin. curl sends none.
function isForeign({ headers: { origin, host } }) {
  if (origin === undefined) return false;
  return !URL.canParse(origin) || new URL(origin).host !== host?.toLowerCase();
}

// Only a refusal is meant for the visitor. Other messages can name paths on this computer.
function fail(response, error) {
  if (error instanceof Refused) return response.writeHead(400).end(`${error.message}\n`);
  console.error(error);
  response.writeHead(500).end("Something went wrong\n");
}

function saveNote({ read, write, today }, request, response) {
  if (isForeign(request)) return response.writeHead(403).end("Notes are left on this page only\n");
  const chunks = [];
  let size = 0;
  // What is over the limit is still read, so that the sender gets the answer, but it is not kept.
  request.on("data", (chunk) => {
    if (size > BODY_BYTES) return;
    size += chunk.length;
    if (size <= BODY_BYTES) return chunks.push(chunk);
    response.writeHead(413).end("That note is too large\n");
  });
  request.on("end", () => {
    if (size > BODY_BYTES) return;
    // Runs after serve's try has been left, so it has to catch for itself.
    try {
      const form = new URLSearchParams(String(Buffer.concat(chunks)));
      if (!form.has("plant") || !form.has("text")) throw new Refused("A note needs a plant and a text");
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
  if (pathname === "/notes" && request.method === "POST") return saveNote(plantCare, request, response);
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
