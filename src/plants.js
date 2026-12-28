const DAY_MS = 24 * 60 * 60 * 1000;

export function addPlant(plants, name, interval) {
  if (plants.some((plant) => plant.name === name)) throw new Error(`${name} is there already`);
  if (!Number.isInteger(interval) || interval < 1) throw new Error("The interval is a whole number of days, at least 1");
  return [...plants, { name, interval, lastWatered: null }];
}

export function waterPlant(plants, name, today) {
  if (!plants.some((plant) => plant.name === name)) throw new Error(`There is no ${name}`);
  return plants.map((plant) => (plant.name === name ? { ...plant, lastWatered: today } : plant));
}

export function nextWatering(plant, today) {
  if (plant.lastWatered === null) return today;
  const day = new Date(`${plant.lastWatered}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + plant.interval);
  return day.toISOString().slice(0, 10);
}

export function weekdayOf(date) {
  return new Date(date).toLocaleDateString("en", { weekday: "short", timeZone: "UTC" });
}

/** When a plant needs water next, seen from today: "today", "in 3 days" or "2 days late". */
export function untilWatering(plant, today) {
  const days = Math.round((Date.parse(nextWatering(plant, today)) - Date.parse(today)) / DAY_MS);
  if (days === 0) return "today";
  const count = Math.abs(days) === 1 ? "1 day" : `${Math.abs(days)} days`;
  return days > 0 ? `in ${count}` : `${count} late`;
}

export function duePlants(plants, today) {
  return plants.filter((plant) => nextWatering(plant, today) <= today);
}
