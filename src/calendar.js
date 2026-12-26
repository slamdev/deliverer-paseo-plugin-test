import { createHash } from "node:crypto";
import { nextWatering } from "./plants.js";

// Fixed for good: another value would change the identifier of every plant.
const UID_NAMESPACE = Buffer.from("7d0b6c1e5a3f4e8b9c2d1f6a8b4e3c70", "hex");

// A name-based UUID, version 5 of RFC 9562.
function uuidOf(name) {
  const bytes = createHash("sha1").update(UID_NAMESPACE).update(name).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return bytes.toString("hex").replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
}

// A text value as RFC 5545, 3.3.11, writes it. It cannot hold control characters other than a tab.
function escaped(text) {
  return text
    .replace(/[\\;,]/g, "\\$&")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "");
}

// Folds a line into lines of at most 75 octets, between characters. The space of a continuation counts.
function folded(line) {
  let text = "";
  let octets = 0;
  for (const character of line) {
    const size = Buffer.byteLength(character);
    if (octets + size > 75) {
      text += "\r\n ";
      octets = 1;
    }
    text += character;
    octets += size;
  }
  return text;
}

export function calendarText(plants, today, now) {
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//plant-care//EN",
    ...plants.flatMap((plant) => [
      "BEGIN:VEVENT",
      `UID:${uuidOf(plant.name)}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${nextWatering(plant, today).replaceAll("-", "")}`,
      `RRULE:FREQ=DAILY;INTERVAL=${plant.interval}`,
      `SUMMARY:Water ${escaped(plant.name)}`,
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  return lines.map((line) => `${folded(line)}\r\n`).join("");
}
