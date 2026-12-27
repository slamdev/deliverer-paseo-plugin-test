# plant-care

A small command-line tool that says which houseplants need water today. It needs Node 24 and nothing else.

```sh
node src/cli.js add Monstera 7                         # water it every 7 days
node src/cli.js add Cactus 30 --room "Living room"     # a plant in a room
node src/cli.js move Monstera "Living room"            # put a plant in another room
node src/cli.js water Monstera                         # watered today
node src/cli.js list                                   # all plants, with the date each needs water next
node src/cli.js due                                    # only those that need water today
node src/cli.js list --room "Living room"              # only the plants of one room
node src/cli.js due --room "Living room"               # only those of one room that need water today
```

The plants are kept in `plants.json` in the current folder, or in the file that `PLANT_CARE_FILE` names.

`npm test` runs the tests.
