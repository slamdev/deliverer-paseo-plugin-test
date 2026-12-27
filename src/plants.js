const DAY_MS = 24 * 60 * 60 * 1000;

function addDays(date, days) {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
}

function withoutSnooze({ snoozedUntil, ...plant }) {
  return plant;
}

function requirePlant(plants, name) {
  if (!plants.some((plant) => plant.name === name)) throw new Error(`There is no ${name}`);
}

export function addPlant(plants, name, interval) {
  if (plants.some((plant) => plant.name === name)) throw new Error(`${name} is there already`);
  if (!Number.isInteger(interval) || interval < 1) throw new Error("The interval is a whole number of days, at least 1");
  return [...plants, { name, interval, lastWatered: null }];
}

export function waterPlant(plants, name, today) {
  requirePlant(plants, name);
  return plants.map((plant) => (plant.name === name ? { ...withoutSnooze(plant), lastWatered: today } : plant));
}

export function snoozePlant(plants, name, days, today) {
  requirePlant(plants, name);
  if (!Number.isInteger(days) || days < 1) throw new Error("The days are a whole number, at least 1");
  return plants.map((plant) => {
    if (plant.name !== name) return plant;
    const next = nextWatering(withoutSnooze(plant), today);
    return { ...plant, snoozedUntil: addDays(next > today ? next : today, days) };
  });
}

export function wakePlant(plants, name) {
  requirePlant(plants, name);
  return plants.map((plant) => (plant.name === name ? withoutSnooze(plant) : plant));
}

export function nextWatering(plant, today) {
  if (plant.snoozedUntil) return plant.snoozedUntil;
  if (plant.lastWatered === null) return today;
  return addDays(plant.lastWatered, plant.interval);
}

export function duePlants(plants, today) {
  return plants.filter((plant) => nextWatering(plant, today) <= today);
}
