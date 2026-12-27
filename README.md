# plant-care

A small command-line tool that says which houseplants need water today. It needs Node 24 and nothing else.

It was written for houseplants, and works for a balcony too.

```sh
node src/cli.js add Monstera 7     # water it every 7 days
node src/cli.js water Monstera     # watered today
node src/cli.js list               # all plants, with the date each needs water next
node src/cli.js due                # only those that need water today
node src/cli.js away 2026-07-01 2026-07-14   # the watering plan of a trip, to send to a neighbour
node src/cli.js back 2026-07-01 2026-07-14   # home again: record the waterings of that trip
```

The plan of a trip from `<from>` to `<to>` covers only the days in between. On the day you leave, you water what `due`
shows, except the plants that were due before that day or were never watered: those are your neighbour's, from the next
day on. On the day you return, run `back` first and then water what `due` shows.

The plants are kept in `plants.json` in the current folder, or in the file that `PLANT_CARE_FILE` names.

`npm test` runs the tests.
