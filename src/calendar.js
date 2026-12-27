import { addDays, nextWatering } from "./plants.js";

function escapeText(text) {
  return text.replace(/[\\;,]/g, "\\$&").replace(/\r\n|\r|\n/g, "\\n");
}

function entry(plant, today, stamp) {
  const start = nextWatering(plant, today);
  return [
    "BEGIN:VEVENT",
    `UID:${plant.id}`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${toCalendarFormat(start)}`,
    `DTEND;VALUE=DATE:${toCalendarFormat(addDays(start, 1))}`,
    `RRULE:FREQ=DAILY;INTERVAL=${plant.interval}`,
    `SUMMARY:Water ${escapeText(plant.name)}`,
    `DESCRIPTION:Interval: every ${plant.interval === 1 ? "day" : `${plant.interval} days`}`,
    "TRANSP:TRANSPARENT",
    "END:VEVENT",
  ];
}

// The calendar file's form of a date or a UTC time: 2026-12-27T12:00:00.000Z is 20261227T120000Z.
function toCalendarFormat(value) {
  return value.replace(/[-:]|\.\d+/g, "");
}

export function calendarText(plants, today, now) {
  const stamp = toCalendarFormat(now.toISOString());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//plant-care//plant-care//EN",
    ...plants.flatMap((plant) => entry(plant, today, stamp)),
    "END:VCALENDAR",
  ];
  return lines.map((line) => `${line}\r\n`).join("");
}
