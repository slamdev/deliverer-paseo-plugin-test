import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { nextWatering } from "./plants.js";

const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

const escapeHtml = (text) => text.replace(/[&<>"']/g, (character) => ENTITIES[character]);

const layout = (title, body) => `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>${title}</title></head>
<body>
<h1>${title}</h1>
${body}
</body>
</html>
`;

function listPage(plants, today) {
  const rows = plants.map((plant) => {
    const photo = `<img src="/photos/${encodeURIComponent(plant.name)}.jpg" alt="" width="80">`;
    const link = `<a href="/plants/${encodeURIComponent(plant.name)}">${escapeHtml(plant.name)}</a>`;
    return `<li>${photo} ${link}: ${nextWatering(plant, today)}</li>`;
  });
  return layout("Plants", `<ul>\n${rows.join("\n")}\n</ul>`);
}

function plantPage(plant, today) {
  const note = plant.note ? `<p style="white-space: pre-wrap; overflow-wrap: anywhere">${escapeHtml(plant.note)}</p>` : "<p>No note yet.</p>";
  return layout(escapeHtml(plant.name), `<p>Next watering: ${nextWatering(plant, today)}</p>\n${note}`);
}

function send(response, status, type, body) {
  response.writeHead(status, { "content-type": type });
  response.end(body);
}

function decode(address) {
  try {
    return decodeURIComponent(address);
  } catch {
    return "";
  }
}

/** The web page. `read` returns the plants as they are now, and `photos` is the folder with their photos. */
export function createWeb({ read, today, photos }) {
  return createServer((request, response) => {
    const address = decode(request.url);
    if (address === "/") return send(response, 200, "text/html; charset=utf-8", listPage(read(), today));
    if (address.startsWith("/photos/")) {
      const file = path.join(photos, address.slice("/photos/".length));
      if (existsSync(file) && statSync(file).isFile()) return send(response, 200, "image/jpeg", readFileSync(file));
    }
    if (address.startsWith("/plants/")) {
      const plant = read().find(({ name }) => name === address.slice("/plants/".length));
      if (plant) return send(response, 200, "text/html; charset=utf-8", plantPage(plant, today));
    }
    send(response, 404, "text/plain; charset=utf-8", "Not found\n");
  });
}
