# plant-care

A small command-line tool that says which houseplants need water today. It needs Node 24 and nothing else.

```sh
node src/cli.js add Monstera 7                    # water it every 7 days
node src/cli.js add Fern 3 --room "Living Room"   # with the room it stands in
node src/cli.js move Monstera Bath                # it stands in another room now
node src/cli.js water Monstera                    # watered today
node src/cli.js list                              # all plants, with the date each needs water next
node src/cli.js due                               # only those that need water today
node src/cli.js list --room "Living Room"         # only the plants of that room
node src/cli.js due --room "Living Room"          # of those, only the ones that need water today
```

The plants are kept in `plants.json` in the current folder, or in the file that `PLANT_CARE_FILE` names.

`npm test` runs the tests.
