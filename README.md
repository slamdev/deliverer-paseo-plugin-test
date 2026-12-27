# plant-care

A small command-line tool that says which houseplants need water today. It needs Node 24 and nothing else.

```sh
node src/cli.js add Monstera 7                      # water it every 7 days
node src/cli.js add Fern 3 --room "Living room"     # the same, and say which room it is in
node src/cli.js water Monstera                      # watered today
node src/cli.js move Monstera Kitchen               # put it in another room, or in its first one
node src/cli.js list                                # all plants, with their room and the date each needs water next
node src/cli.js due                                 # only those that need water today
node src/cli.js list --room "Living room"           # only the plants of that room
node src/cli.js due --room "Living room"            # only those of that room that need water today
```

`--room <room>` may stand anywhere after `add`, `list` or `due`. A command refuses words it does not expect, so put quotes around a
name that has spaces.

The plants are kept in `plants.json` in the current folder, or in the file that `PLANT_CARE_FILE` names.

`npm test` runs the tests.
