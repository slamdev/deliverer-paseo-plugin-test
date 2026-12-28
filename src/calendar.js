import { createHash } from "node:crypto";
import { nextWatering } from "./plants.js";

// Text as a property value holds it.
function escape(text) {
  return text.replace(/[\\;,]/g, "\\$&").replace(/\r\n|\r|\n/g, "\\n");
}

function entry(plant, today, stamp) {
  return [
    "BEGIN:VEVENT",
    `UID:${createHash("sha256").update(plant.name, "utf8").digest("hex")}`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${nextWatering(plant, today).replaceAll("-", "")}`,
    `RRULE:FREQ=DAILY;INTERVAL=${plant.interval}`,
    `SUMMARY:${escape(`Water ${plant.name}`)}`,
    "TRANSP:TRANSPARENT",
    "END:VEVENT",
  ];
}

// The text of a calendar file with one entry per plant. `now` is the time of writing, as a Date.
export function calendarFile(plants, today, now) {
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//plant-care//plant-care//EN",
    ...plants.flatMap((plant) => entry(plant, today, stamp)),
    "END:VCALENDAR",
  ];
  return lines.map((line) => `${line}\r\n`).join("");
}
