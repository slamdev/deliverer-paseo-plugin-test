import { createHash } from "node:crypto";
import { nextWatering } from "./plants.js";

const compact = (date) => date.replaceAll("-", "");

// Leaves out the control characters that the standard forbids, escapes the rest as it asks. A tab stays.
function escapeText(text) {
  return text
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "")
    .replace(/[\\;,]/g, "\\$&")
    .replace(/\r\n|\r|\n/g, "\\n");
}

// A line holds at most 75 octets; the rest goes on further lines, each of which starts with a space.
function fold(line) {
  let folded = "";
  let octets = 0;
  for (const character of line) {
    const size = Buffer.byteLength(character);
    if (octets + size > 75) {
      folded += "\r\n ";
      octets = 1;
    }
    folded += character;
    octets += size;
  }
  return folded;
}

function entry(plant, today) {
  return [
    "BEGIN:VEVENT",
    `UID:${createHash("sha256").update(plant.name).digest("hex")}`,
    `DTSTAMP:${compact(today)}T000000Z`,
    `DTSTART;VALUE=DATE:${compact(nextWatering(plant, today))}`,
    `RRULE:FREQ=DAILY;INTERVAL=${plant.interval}`,
    `SUMMARY:Water ${escapeText(plant.name)}`,
    "TRANSP:TRANSPARENT",
    "END:VEVENT",
  ];
}

export function calendarFile(plants, today) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//plant-care//plant-care//EN",
    ...plants.flatMap((plant) => entry(plant, today)),
    "END:VCALENDAR",
  ];
  return lines.map((line) => `${fold(line)}\r\n`).join("");
}
