# plant-care

A small command-line tool that says which houseplants need water today. It needs Node 24 and nothing else.

```sh
node src/cli.js add Monstera 7     # water it every 7 days
node src/cli.js water Monstera     # watered today
node src/cli.js list               # all plants, with the date each needs water next
node src/cli.js due                # only those that need water today
node src/cli.js away 2026-07-01 2026-07-14   # the watering plan of a trip, from the day you leave to the day you are back
node src/cli.js back 2026-07-01 2026-07-14   # back home: record the waterings of that plan
```

`back` works the plan out again from the plants as they are when it runs. So print the plan that you send after your
last change to the plants, and run `back` before you change them again.

The plants are kept in `plants.json` in the current folder, or in the file that `PLANT_CARE_FILE` names.

`npm test` runs the tests.
