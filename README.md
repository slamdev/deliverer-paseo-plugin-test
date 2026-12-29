# plant-care

A small command-line tool that says which houseplants need water today. It needs Node 24 and nothing else.

```sh
node src/cli.js add Monstera 7                   # water it every 7 days
node src/cli.js add Fern 3 --room "Living room"  # in a room, which needs no setup
node src/cli.js water Monstera                   # watered today
node src/cli.js move Monstera "Living room"       # in another room, or in its first one
node src/cli.js list                             # all plants, with the date each needs water next
node src/cli.js due                              # only those that need water today
node src/cli.js list --room "Living room"        # only the plants of one room
node src/cli.js due --room "Living room"         # only those of one room that need water today
```

The plants are kept in `plants.json` in the current folder, or in the file that `PLANT_CARE_FILE` names.

`npm test` runs the tests.
