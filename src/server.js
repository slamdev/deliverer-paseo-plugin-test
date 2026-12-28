import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { nextWatering } from "./plants.js";

const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (text) => text.replace(/[&<>"']/g, (character) => ENTITIES[character]);

function row(plant, today) {
  const photo = `/photos/${encodeURIComponent(plant.name)}.jpg`;
  return `<li><img src="${photo}" alt=""> ${escapeHtml(plant.name)}: ${nextWatering(plant, today)}</li>`;
}

const page = (plants, today) => `<!doctype html>
<meta charset="utf-8">
<title>plant-care</title>
<h1>Plants</h1>
<ul>
${plants.map((plant) => row(plant, today)).join("\n")}
</ul>
`;

function answer({ read, photos, today }, request, response) {
  const { pathname } = new URL(request.url, "http://plant-care");
  if (pathname === "/") {
    return response.writeHead(200, { "content-type": "text/html" }).end(page(read(), today()));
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
      response.writeHead(500).end(`${error.message}\n`);
    }
  });
}
