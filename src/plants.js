const DAY_MS = 24 * 60 * 60 * 1000;
const NOTE_DAYS = 14;
const NOTE_LENGTH = 200;
// The control characters, and the two that separate lines and paragraphs.
const CONTROLS = /[\p{Cc}\u2028\u2029]/gu;

// A request that can't be done as asked, unlike a failure to do it.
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
  const line = text.replace(CONTROLS, " ");
  // Spread into code points, so that an emoji at the end is not cut in half.
  const note = { text: [...line].slice(0, NOTE_LENGTH).join(""), written: today };
  // Checked after the cut, which can leave nothing but spaces.
  if (!note.text.trim()) throw new Refused("A note needs a text");
  return plants.map((plant) => (plant.name === name ? { ...plant, note } : plant));
}

export function shownNote({ note }, today) {
  if (!note) return "";
  const age = (Date.parse(today) - Date.parse(note.written)) / DAY_MS;
  return age <= NOTE_DAYS ? note.text : "";
}
