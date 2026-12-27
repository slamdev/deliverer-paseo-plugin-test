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

The plants are kept in `plants.json` in the current folder, or in the file that `PLANT_CARE_FILE` names.

`npm test` runs the tests.
