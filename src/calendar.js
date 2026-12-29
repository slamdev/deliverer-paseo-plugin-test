import { createHash } from "node:crypto";
import { nextWatering } from "./plants.js";

export function calendarFile(plants, today, now) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//plant-care//plant-care//EN",
    ...plants.flatMap((plant) => repeatingEntry(plant, today, now)),
    "END:VCALENDAR",
  ];
  return lines.map((line) => `${line}\r\n`).join("");
}

function repeatingEntry(plant, today, now) {
  return [
    "BEGIN:VEVENT",
    `UID:${createHash("sha256").update(plant.name, "utf8").digest("hex")}`,
    `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, "")}`,
    `DTSTART;VALUE=DATE:${nextWatering(plant, today).replaceAll("-", "")}`,
    `RRULE:FREQ=DAILY;INTERVAL=${plant.interval}`,
    `SUMMARY:${escapeText(`Water ${plant.name}`)}`,
    "TRANSP:TRANSPARENT",
    "END:VEVENT",
  ];
}

function escapeText(text) {
  return text.replace(/[\\;,]/g, "\\$&").replace(/\r\n|\r|\n/g, "\\n");
}
