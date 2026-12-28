const DAY_MS = 24 * 60 * 60 * 1000;
const SHOWN_DAYS = 7;
const NAME_LENGTH = 30;

export function addPlant(plants, name, interval) {
  if (plants.some((plant) => plant.name === name)) throw new Error(`${name} is there already`);
  if (!Number.isInteger(interval) || interval < 1) throw new Error("The interval is a whole number of days, at least 1");
  return [...plants, { name, interval, lastWatered: null }];
}

export function waterPlant(plants, name, today, who = "") {
  if (!plants.some((plant) => plant.name === name)) throw new Error(`There is no ${name}`);
  const wateredBy = [...who.replace(/\p{Cc}/gu, " ").trim()].slice(0, NAME_LENGTH).join("");
  return plants.map((plant) => (plant.name === name ? { ...plant, lastWatered: today, wateredBy } : plant));
}

export function nextWatering(plant, today) {
  if (plant.lastWatered === null) return today;
  return new Date(Date.parse(plant.lastWatered) + plant.interval * DAY_MS).toISOString().slice(0, 10);
}

export function duePlants(plants, today) {
  return plants.filter((plant) => nextWatering(plant, today) <= today);
}

export function shownWho({ lastWatered, wateredBy }, today) {
  if (!wateredBy) return "";
  const age = (Date.parse(today) - Date.parse(lastWatered)) / DAY_MS;
  return age <= SHOWN_DAYS ? wateredBy : "";
}
