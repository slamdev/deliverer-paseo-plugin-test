import { createHash } from "node:crypto";
import { nextWatering } from "./plants.js";

const basicDate = (date) => date.replaceAll("-", "");

// Text as RFC 5545 allows it: of the control characters only tabs, and line breaks written as \n.
const text = (value) =>
  value
    .replace(/[\\;,]/g, "\\$&")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "");

// Splits a line that is over 75 octets, between characters; a continuation starts with a space, which counts too.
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

export function calendarFile(plants, today) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//plant-care//plant-care//EN",
    ...plants.flatMap((plant) => [
      "BEGIN:VEVENT",
      `UID:${createHash("sha256").update(plant.name).digest("hex")}`,
      `DTSTAMP:${basicDate(today)}T000000Z`,
      `DTSTART;VALUE=DATE:${basicDate(nextWatering(plant, today))}`,
      `RRULE:FREQ=DAILY;INTERVAL=${plant.interval}`,
      `SUMMARY:Water ${text(plant.name)}`,
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  return lines.map((line) => `${fold(line)}\r\n`).join("");
}
