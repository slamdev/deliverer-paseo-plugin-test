# plant-care

A small command-line tool that says which houseplants need water today. It needs Node 24 and nothing else.

```sh
node src/cli.js add Monstera 7                          # water it every 7 days
node src/cli.js add Cactus 30 --room "Living room"      # the same, for a plant in a room
node src/cli.js water Monstera                          # watered today
node src/cli.js move Monstera Kitchen                   # to another room, or into its first one
node src/cli.js list                                    # all plants, with the date each needs water next, and the room
node src/cli.js list --room "Living room"               # only the plants in that room
node src/cli.js due                                     # only those that need water today
node src/cli.js due --room "Living room"                # only those in that room that need water today
```

The room is optional. A plant or room name that starts with `-` needs `--` before it, except with `water`:
`node src/cli.js add -- -Fern 7`. After `--`, every word is a name or a value, so `--room` goes before it. A room name
that starts with `-` is given as `--room=-Name`.

The plants are kept in `plants.json` in the current folder, or in the file that `PLANT_CARE_FILE` names.

`npm test` runs the tests.
