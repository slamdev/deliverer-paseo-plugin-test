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
      `SUMMARY:Water ${plant.name}`,
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  return lines.map((line) => `${line}\r\n`).join("");
}
