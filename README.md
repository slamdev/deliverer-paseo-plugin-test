# plant-care

A small command-line tool that says which houseplants need water today. It needs Node 24 and nothing else.

```sh
node src/cli.js add Monstera 7                        # water it every 7 days
node src/cli.js add Cactus 30 --room "Living room"    # and say which room it is in
node src/cli.js water Monstera                        # watered today
node src/cli.js move Monstera Kitchen                 # now it stands in the kitchen
node src/cli.js list                                  # all plants, with the date each needs water next, and the room
node src/cli.js due                                   # only those that need water today
node src/cli.js list --room "Living room"             # only the plants of one room
node src/cli.js due --room="Living room"              # only those of the room that need water today
```

A name with spaces needs quotes, as in `"Living room"`. Names must match exactly, including capital letters and spaces.
A word that starts with `-` is read as an option, so type such a plant name after a separate `--`, as in
`water -- -Fern`, and such a room as `--room=-x`. `move` takes the room as a plain word, so there the room goes after
the `--` too, as in `move -- Monstera -x`.

Words and options that a command does not expect are refused with the usage text.

The plants are kept in `plants.json` in the current folder, or in the file that `PLANT_CARE_FILE` names.

`npm test` runs the tests.
