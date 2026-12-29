const DAY_MS = 24 * 60 * 60 * 1000;
// A later year is written with a sign and six digits, which no longer compares as a later date.
const LAST_DATE = "9999-12-31";

export function addPlant(plants, name, interval) {
  if (plants.some((plant) => plant.name === name)) throw new Error(`${name} is there already`);
  if (!Number.isInteger(interval) || interval < 1) throw new Error("The interval is a whole number of days, at least 1");
  return [...plants, { name, interval, lastWatered: null }];
}

function findPlant(plants, name) {
  const found = plants.find((plant) => plant.name === name);
  if (!found) throw new Error(`There is no ${name}`);
  return found;
}

function updatePlant(plants, name, change) {
  const found = findPlant(plants, name);
  return plants.map((plant) => (plant === found ? change(plant) : plant));
}

export function waterPlant(plants, name, today) {
  return updatePlant(plants, name, (plant) => {
    // Lateness is noted now: only now is it known on which day this watering was due.
    // It is taken from the plant as it was, with its snooze, which this watering ends.
    const daysLate = daysLateOn(plant, today);
    return {
      ...plant,
      lastWatered: today,
      snoozedUntil: undefined,
      daysLateBeforeSnooze: undefined,
      waterings: [...wateringsOf(plant), { date: today, daysLate }],
    };
  });
}

// The days a plant was already late when it was snoozed stay late; the days the snooze covers never are.
function daysLateOn(plant, today) {
  const sinceDue = Math.max(0, (Date.parse(today) - Date.parse(nextWatering(plant, today))) / DAY_MS);
  return (plant.daysLateBeforeSnooze ?? 0) + sinceDue;
}

function wateringsOf(plant) {
  if (plant.waterings) return plant.waterings;
  // A file from before the history knows only the last watering, and not whether it was late.
  return plant.lastWatered === null ? [] : [{ date: plant.lastWatered, daysLate: 0 }];
}

export function history(plants, name) {
  return wateringsOf(findPlant(plants, name)).toReversed();
}

export function snoozePlant(plants, name, days, today) {
  return updatePlant(plants, name, (plant) => {
    if (!Number.isInteger(days) || days < 1) throw new Error("The snooze is a whole number of days, at least 1");
    const next = nextWatering(plant, today);
    const from = next > today ? next : today;
    if (days > (Date.parse(LAST_DATE) - Date.parse(from)) / DAY_MS) throw new Error("The snooze can't go past the year 9999");
    return { ...plant, snoozedUntil: addDays(from, days), daysLateBeforeSnooze: daysLateOn(plant, today) };
  });
}

export function nextWatering(plant, today) {
  if (plant.snoozedUntil) return plant.snoozedUntil;
  if (plant.lastWatered === null) return today;
  return addDays(plant.lastWatered, plant.interval);
}

function addDays(date, days) {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
}

export function duePlants(plants, today) {
  return plants.filter((plant) => nextWatering(plant, today) <= today);
}
