# plant-care

A small command-line tool that says which houseplants need water today. It needs Node 24 and nothing else.

```sh
node src/cli.js add Monstera 7     # water it every 7 days
node src/cli.js water Monstera     # watered today
node src/cli.js water Monstera Kim # watered today, by Kim
node src/cli.js list               # all plants, with the date each needs water next
node src/cli.js due                # only those that need water today
node src/cli.js serve 8080         # all plants on a web page, for everyone at home
```

The plants are kept in `plants.json` in the current folder, or in the file that `PLANT_CARE_FILE` names.
The empty `plants.json.lock` beside it keeps two changes from getting in each other's way, but not in every case.
Two changes made at the same moment can lose one or damage `plants.json` if they reach it by paths with different lock files,
such as a hard link or a container that has only `plants.json` mounted, or in a folder that you can't write, with no lock file there yet.
The web page shows the photo `photos/Monstera.jpg` beside Monstera. `PLANT_CARE_PHOTOS` names another folder.

Who watered a plant is shown for 7 days, in `list` and on the web page, where everyone at home can note a watering too.

`npm test` runs the tests.
