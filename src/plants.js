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
  return addDays(plant.lastWatered, plant.interval);
}

function addDays(date, days) {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
}

export function duePlants(plants, today) {
  return plants.filter((plant) => nextWatering(plant, today) <= today);
}

// Date.parse rolls a day like 2026-02-30 over, so a date has to come out as it went in.
function checkDate(date) {
  const time = Date.parse(date);
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== date) {
    throw new Error(`${date} is not a date in the form YYYY-MM-DD`);
  }
}

// The days of leaving and of return are the owner's, so the plan covers only the days in between.
export function wateringPlan(plants, from, to) {
  checkDate(from);
  checkDate(to);
  const firstDay = addDays(from, 1);
  const plan = [];
  for (const plant of plants) {
    const next = nextWatering(plant, from);
    for (let date = next < firstDay ? firstDay : next; date < to; date = addDays(date, plant.interval)) {
      plan.push({ date, name: plant.name });
    }
  }
  return plan.sort((a, b) => a.date.localeCompare(b.date));
}
