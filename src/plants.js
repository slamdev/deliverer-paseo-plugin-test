function addDays(date, days) {
  const day = new Date(date);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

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
  return addDays(plant.lastWatered, plant.interval);
}

export function duePlants(plants, today) {
  return plants.filter((plant) => nextWatering(plant, today) <= today);
}

/** Every watering from today on, for this number of days, in the order of their dates. */
export function upcomingWaterings(plants, today, days) {
  const end = addDays(today, days);
  const waterings = [];
  for (const plant of plants) {
    const next = nextWatering(plant, today);
    for (let date = next < today ? today : next; date < end; date = addDays(date, plant.interval)) {
      waterings.push({ date, name: plant.name });
    }
  }
  return waterings.sort((one, other) => one.date.localeCompare(other.date));
}
