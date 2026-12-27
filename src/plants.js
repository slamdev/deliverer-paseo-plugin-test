const DAY_MS = 24 * 60 * 60 * 1000;

// What is wrong with an interval, or undefined when it is right.
export function intervalProblem(interval) {
  if (!Number.isInteger(interval) || interval < 1) return "The interval is a whole number of days, at least 1";
}

export function addPlant(plants, name, interval) {
  if (plants.some((plant) => plant.name === name)) throw new Error(`${name} is there already`);
  const problem = intervalProblem(interval);
  if (problem) throw new Error(problem);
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
