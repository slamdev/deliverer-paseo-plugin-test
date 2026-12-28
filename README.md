# plant-care

A small command-line tool that says which houseplants need water today. It needs Node 24 and nothing else.

```sh
node src/cli.js add Monstera 7                    # water it every 7 days
node src/cli.js add Fern 3 --room "Living room"   # a plant in a room
node src/cli.js water Monstera                    # watered today
node src/cli.js move Monstera Kitchen             # now in another room, or in its first
node src/cli.js list                              # all plants, with the date each needs water next
node src/cli.js due                               # only those that need water today
node src/cli.js list --room Kitchen               # only the plants in a room
node src/cli.js due --room Kitchen                # only the plants in a room that need water today
```

The plants are kept in `plants.json` in the current folder, or in the file that `PLANT_CARE_FILE` names.

A plant or room name that begins with a dash goes after `--`, as in `water -- -x`, or for the option is written `--room=-x`. `--room` goes before the `--`: `add --room Kitchen -- -x 7`.

`npm test` runs the tests.
