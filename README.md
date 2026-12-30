# plant-care

A small command-line tool that says which houseplants need water today. It needs Node 24 and nothing else.

```sh
node src/cli.js add Monstera 7                  # water it every 7 days
node src/cli.js add Fern 3 --room "Living room"  # a plant in a room
node src/cli.js move Monstera Kitchen           # the plant now stands in the kitchen
node src/cli.js water Monstera                  # watered today
node src/cli.js list                            # all plants, with the date each needs water next
node src/cli.js due                             # only those that need water today
node src/cli.js list --room Kitchen             # only the plants in one room
node src/cli.js due --room Kitchen              # only those in one room that need water today
```

`list` and `due` show a plant's room in brackets after its name.

The plants are kept in `plants.json` in the current folder, or in the file that `PLANT_CARE_FILE` names.

`npm test` runs the tests.
