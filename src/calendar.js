import { nextWatering } from "./plants.js";

const DAY_MS = 24 * 60 * 60 * 1000;

const asDate = (date) => date.toISOString().slice(0, 10).replaceAll("-", "");

const asText = (text) => text.replace(/[\\;,]/g, "\\$&").replace(/\r\n|\r|\n/g, "\\n");

function entry(plant, today, moment) {
  const start = new Date(nextWatering(plant, today));
  return [
    "BEGIN:VEVENT",
    `UID:${encodeURIComponent(plant.name)}@plant-care.example`,
    `DTSTAMP:${moment.toISOString().replace(/[-:]|\.\d{3}/g, "")}`,
    `DTSTART;VALUE=DATE:${asDate(start)}`,
    `DTEND;VALUE=DATE:${asDate(new Date(start.getTime() + DAY_MS))}`,
    `RRULE:FREQ=DAILY;INTERVAL=${plant.interval}`,
    `SUMMARY:Water ${asText(plant.name)}`,
    "TRANSP:TRANSPARENT",
    "END:VEVENT",
  ];
}

export function calendarFile(plants, today, moment) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//plant-care//plant-care//EN",
    ...plants.flatMap((plant) => entry(plant, today, moment)),
    "END:VCALENDAR",
  ];
  return lines.map((line) => `${line}\r\n`).join("");
}
