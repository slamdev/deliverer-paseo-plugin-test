# plant-care

A small command-line tool that says which houseplants need water today. It needs Node 24 and nothing else.

```sh
node src/cli.js add Monstera 7                    # water it every 7 days
node src/cli.js add Fern 3 --room Kitchen         # a plant in a room
node src/cli.js add Ivy 10 --room "Living room"   # quote a room name of several words
node src/cli.js move Monstera Bedroom             # put a plant in another room, or give it one
node src/cli.js move Fern "Living room"           # quote a room name of several words
node src/cli.js water Monstera                    # watered today
node src/cli.js list                              # all plants, with the date each needs water next
node src/cli.js due                               # only those that need water today
node src/cli.js list --room Kitchen               # only the plants of one room
node src/cli.js due --room "Living room"          # only the due plants of one room
```

The plants are kept in `plants.json` in the current folder, or in the file that `PLANT_CARE_FILE` names.

`npm test` runs the tests.
