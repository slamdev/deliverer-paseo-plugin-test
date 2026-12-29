const DAY_MS = 24 * 60 * 60 * 1000;
const NOTE_LENGTH = 200;

export function addPlant(plants, name, interval) {
  if (plants.some((plant) => plant.name === name)) throw new Error(`${name} is there already`);
  if (!Number.isInteger(interval) || interval < 1) throw new Error("The interval is a whole number of days, at least 1");
  return [...plants, { name, interval, lastWatered: null }];
}

export function waterPlant(plants, name, today) {
  if (!plants.some((plant) => plant.name === name)) throw new Error(`There is no ${name}`);
  return plants.map((plant) => (plant.name === name ? { ...plant, lastWatered: today } : plant));
}

export function notePlant(plants, name, note) {
  if (!plants.some((plant) => plant.name === name)) throw new Error(`There is no ${name}`);
  return plants.map((plant) => (plant.name === name ? { ...plant, note: firstCharacters(note, NOTE_LENGTH) } : plant));
}

// A character is what a reader sees as one, such as a flag made of two code points.
function firstCharacters(text, count) {
  return Array.from(new Intl.Segmenter().segment(text), ({ segment }) => segment).slice(0, count).join("");
}

export function nextWatering(plant, today) {
  if (plant.lastWatered === null) return today;
  return new Date(Date.parse(plant.lastWatered) + plant.interval * DAY_MS).toISOString().slice(0, 10);
}

export function duePlants(plants, today) {
  return plants.filter((plant) => nextWatering(plant, today) <= today);
}
