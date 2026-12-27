# plant-care

A small command-line tool that says which houseplants need water today. It needs Node 24 and nothing else.

```sh
node src/cli.js add Monstera 7     # water it every 7 days
node src/cli.js water Monstera     # watered today
node src/cli.js list               # all plants, with the date each needs water next
node src/cli.js due                # only those that need water today
node src/cli.js away 2026-07-01 2026-07-14   # the watering plan of a trip: the day you leave, the day you are back
node src/cli.js back 2026-07-01 2026-07-14   # back home: record the waterings of that plan
```

The plan covers only the days in between. On the day you leave and the day you return, the watering is yours: `due`
shows what needs water. A plant that needs water on the day you leave or earlier, or was never watered, is also in the
plan, on the day after you leave. On the day you return, run `back` before `due`.

`back` works the plan out again from the plants as they are when it runs. So print the plan that you send after your
last change to the plants, and run `back` before you change them again. If you water a plant on the day you leave,
record it with `water` and print the plan again.

The plants are kept in `plants.json` in the current folder, or in the file that `PLANT_CARE_FILE` names.

`npm test` runs the tests.
