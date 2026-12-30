# plant-care

A small command-line tool that says which houseplants need water today. It needs Node 24 and nothing else.

```sh
node src/cli.js add Monstera 7                        # water it every 7 days
node src/cli.js add Fern 3 --room "Living room"       # the same, and say which room it is in
node src/cli.js move Monstera Kitchen                 # it stands in another room now
node src/cli.js water Monstera                        # watered today
node src/cli.js list                                  # all plants: date each needs water next, and room if it has one
node src/cli.js list --room "Living room"             # only the plants in that room
node src/cli.js due                                   # only those that need water today
node src/cli.js due --room "Living room"              # of those, only the ones in that room
```

The plants are kept in `plants.json` in the current folder, or in the file that `PLANT_CARE_FILE` names.

`npm test` runs the tests.
