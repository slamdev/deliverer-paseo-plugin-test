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
  return new Date(Date.parse(plant.lastWatered) + plant.interval * DAY_MS).toISOString().slice(0, 10);
}

export function duePlants(plants, today) {
  return plants.filter((plant) => nextWatering(plant, today) <= today);
}

export function wateringPlan(plants, from, to) {
  const waterings = plants.flatMap((plant) => {
    const plantWaterings = [];
    const next = nextWatering(plant, from);
    for (let date = next < from ? from : next; date <= to; date = nextWatering({ ...plant, lastWatered: date }, from)) {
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
