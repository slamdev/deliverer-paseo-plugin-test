const DAY_MS = 24 * 60 * 60 * 1000;
// Later years have more than four digits, which the dates here can't hold.
const LAST_DATE = "9999-12-31";

function addDays(date, days) {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
}

function withoutSnooze({ snoozedUntil, ...plant }) {
  return plant;
}

function updatePlant(plants, name, change) {
  if (!plants.some((plant) => plant.name === name)) throw new Error(`There is no ${name}`);
  return plants.map((plant) => (plant.name === name ? change(plant) : plant));
}

export function addPlant(plants, name, interval) {
  if (plants.some((plant) => plant.name === name)) throw new Error(`${name} is there already`);
  if (!Number.isInteger(interval) || interval < 1) throw new Error("The interval is a whole number of days, at least 1");
  return [...plants, { name, interval, lastWatered: null }];
}

export function waterPlant(plants, name, today) {
  return updatePlant(plants, name, (plant) => ({ ...withoutSnooze(plant), lastWatered: today }));
}

export function snoozePlant(plants, name, days, today) {
  return updatePlant(plants, name, (plant) => {
    if (!Number.isInteger(days) || days < 1) throw new Error("The days are a whole number, at least 1");
    const next = nextWatering(withoutSnooze(plant), today);
    const from = next > today ? next : today;
    if (days > (Date.parse(LAST_DATE) - Date.parse(from)) / DAY_MS) throw new Error(`A snooze can't go past ${LAST_DATE}`);
    return { ...plant, snoozedUntil: addDays(from, days) };
  });
}

export function wakePlant(plants, name) {
  return updatePlant(plants, name, withoutSnooze);
}

export function nextWatering(plant, today) {
  if (plant.snoozedUntil) return plant.snoozedUntil;
  if (plant.lastWatered === null) return today;
  return addDays(plant.lastWatered, plant.interval);
}

export function duePlants(plants, today) {
  return plants.filter((plant) => nextWatering(plant, today) <= today);
}
