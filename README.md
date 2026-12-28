# plant-care

A small command-line tool that says which houseplants need water today. It needs Node 24 and nothing else.

```sh
node src/cli.js add Monstera 7                  # water it every 7 days
node src/cli.js add Fern 3 --room "Living Room" # the same for a plant in a room
node src/cli.js water Monstera                  # watered today
node src/cli.js move Monstera Bedroom           # it stands in another room now
node src/cli.js list                            # all plants, with the date each needs water next
node src/cli.js due                             # only those that need water today
node src/cli.js list --room "Living Room"       # only the plants of that room
node src/cli.js due --room "Living Room"        # only those of that room that need water today
```

Room names match exactly, including case, and any name but `--room` will do. `list` shows the room of a plant after its
name:

```
2026-05-02  Fern (Living Room)
2026-05-31  Cactus
```

The plants are kept in `plants.json` in the current folder, or in the file that `PLANT_CARE_FILE` names.

`npm test` runs the tests.
