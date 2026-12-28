# plant-care

A small command-line tool that says which houseplants need water today. It needs Node 24 and nothing else.

```sh
node src/cli.js add Monstera 7                  # water it every 7 days
node src/cli.js add Fern 3 --room "Living room" # the same, for a plant in a room
node src/cli.js move Monstera Kitchen           # another room, or a first one
node src/cli.js water Monstera                  # watered today
node src/cli.js list                            # all plants, with the date each needs water next
node src/cli.js due                             # only those that need water today
node src/cli.js list --room Kitchen             # only the plants in Kitchen
node src/cli.js due --room Kitchen              # only the due ones in Kitchen, names only
```

A room is optional. A room name with spaces needs quotes, and room names match exactly, including case.

The plants are kept in `plants.json` in the current folder, or in the file that `PLANT_CARE_FILE` names.

`npm test` runs the tests.
