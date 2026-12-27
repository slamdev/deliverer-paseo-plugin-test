const DAY_MS = 24 * 60 * 60 * 1000;

function addDays(date, days) {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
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

// The owner waters on the days of departure and return, so the plan has only the days in between.
export function wateringPlan(plants, from, to) {
  const firstDay = addDays(from, 1);
  const waterings = plants.flatMap((plant) => {
    const plantWaterings = [];
    // A plant that was never watered needs water before any trip starts.
    let date = plant.lastWatered === null ? firstDay : nextWatering(plant, from);
    if (date < from) date = firstDay;
    else if (date === from) date = addDays(from, plant.interval);
    for (; date < to; date = addDays(date, plant.interval)) {
      plantWaterings.push({ date, name: plant.name });
    }
    return plantWaterings;
  });
  return waterings.sort((a, b) => a.date.localeCompare(b.date));
}

export function recordPlan(plants, from, to) {
  const plan = wateringPlan(plants, from, to);
  return plants.map((plant) => {
    const last = plan.findLast((watering) => watering.name === plant.name);
    return last ? { ...plant, lastWatered: last.date } : plant;
  });
}
