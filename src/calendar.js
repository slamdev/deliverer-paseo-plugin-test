import { createHash } from "node:crypto";
import { nextWatering } from "./plants.js";

function compact(date) {
  return date.replaceAll("-", "");
}

function escape(text) {
  return text.replace(/[\\;,]/g, "\\$&");
}

// A line holds at most 75 octets; the rest goes on lines that start with a space, which counts too.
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
    `UID:${createHash("sha256").update(plant.name, "utf8").digest("hex")}@plant-care`,
    `DTSTAMP:${compact(today)}T000000Z`,
    `DTSTART;VALUE=DATE:${compact(nextWatering(plant, today))}`,
    `RRULE:FREQ=DAILY;INTERVAL=${plant.interval}`,
    `SUMMARY:Water ${escape(plant.name)}`,
    "TRANSP:TRANSPARENT",
    "END:VEVENT",
  ];
}

export function calendar(plants, today) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//plant-care//EN",
    ...plants.flatMap((plant) => entry(plant, today)),
    "END:VCALENDAR",
  ];
  return lines.map((line) => `${fold(line)}\r\n`).join("");
}
