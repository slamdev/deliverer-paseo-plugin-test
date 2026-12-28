import { createHash } from "node:crypto";
import { nextWatering } from "./plants.js";

const DAY_MS = 24 * 60 * 60 * 1000;

const date = (day) => day.replaceAll("-", "");
const dayAfter = (day) => new Date(Date.parse(day) + DAY_MS).toISOString().slice(0, 10);

// A TEXT value (RFC 5545, 3.3.11). It has no way to hold a carriage return or another control character but the tab.
function text(value) {
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/[\x00-\x08\x0b-\x1f\x7f]/g, "")
    .replace(/[\\;,]/g, "\\$&")
    .replaceAll("\n", "\\n");
}

function entry(plant, today, stamp) {
  const start = nextWatering(plant, today);
  return [
    "BEGIN:VEVENT",
    `UID:${createHash("sha256").update(plant.name).digest("hex")}@plant-care`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${date(start)}`,
    `DTEND;VALUE=DATE:${date(dayAfter(start))}`,
    `RRULE:FREQ=DAILY;INTERVAL=${plant.interval}`,
    `SUMMARY:${text(`Water ${plant.name}`)}`,
    "TRANSP:TRANSPARENT",
    "END:VEVENT",
  ];
}

// The text of a calendar file (RFC 5545) with every plant's waterings. `writtenAt` is a Date.
export function calendarText(plants, today, writtenAt) {
  const stamp = `${writtenAt.toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//plant-care//plant-care//EN",
    ...plants.flatMap((plant) => entry(plant, today, stamp)),
    "END:VCALENDAR",
  ];
  return lines.map((line) => `${line}\r\n`).join("");
}
