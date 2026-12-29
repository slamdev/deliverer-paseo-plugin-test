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
    return `<li>${photo} ${escapeHtml(plant.name)}: ${nextWatering(plant, today)}</li>`;
  });
  return layout("Plants", `<ul>\n${rows.join("\n")}\n</ul>`);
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
    send(response, 404, "text/plain; charset=utf-8", "Not found\n");
  });
}
