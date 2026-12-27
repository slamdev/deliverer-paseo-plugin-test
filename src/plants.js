const DAY_MS = 24 * 60 * 60 * 1000;
const NOTE_DAYS = 14;
const NOTE_LENGTH = 200;

// Thrown when what was asked for is at fault, and not the program or its files.
export class Refused extends Error {}

export function addPlant(plants, name, interval) {
  if (plants.some((plant) => plant.name === name)) throw new Error(`${name} is there already`);
  if (!Number.isInteger(interval) || interval < 1) throw new Error("The interval is a whole number of days, at least 1");
  return [...plants, { name, interval, lastWatered: null }];
}

export function waterPlant(plants, name, today) {
  if (!plants.some((plant) => plant.name === name)) throw new Error(`There is no ${name}`);
  return plants.map((plant) => (plant.name === name ? { name, interval: plant.interval, lastWatered: today } : plant));
}

export function nextWatering(plant, today) {
  if (plant.lastWatered === null) return today;
  return new Date(Date.parse(plant.lastWatered) + plant.interval * DAY_MS).toISOString().slice(0, 10);
}

export function duePlants(plants, today) {
  return plants.filter((plant) => nextWatering(plant, today) <= today);
}

export function addNote(plants, name, text, today) {
  if (!plants.some((plant) => plant.name === name)) throw new Refused(`There is no ${name}`);
  // Control characters could steer the terminal of whoever runs list, and these others turn the text around.
  // Spread into code points, so that no character is cut in half.
  const characters = [...(text ?? "").replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, " ")];
  const note = { text: characters.slice(0, NOTE_LENGTH).join(""), written: today };
  // Format characters are invisible, so they alone are no text.
  if (!note.text.replace(/\p{Cf}/gu, "").trim()) throw new Refused("A note needs a text");
  return plants.map((plant) => (plant.name === name ? { ...plant, note } : plant));
}

export function shownNote({ note }, today) {
  if (!note) return "";
  const age = (Date.parse(today) - Date.parse(note.written)) / DAY_MS;
  return age < NOTE_DAYS ? note.text : "";
}
