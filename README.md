# plant-care

A small command-line tool that says which houseplants need water today. It needs Node 24 and nothing else.

```sh
node src/cli.js add Monstera 7     # water it every 7 days
node src/cli.js water Monstera     # watered today
node src/cli.js note Monstera "Look for pests"   # for whoever waters it next
node src/cli.js list               # all plants, with the date each needs water next
node src/cli.js due                # only those that need water today
node src/cli.js serve 8080         # all plants on a web page, for everyone at home
```

The plants are kept in `plants.json` in the current folder, or in the file that `PLANT_CARE_FILE` names.
The web page shows the photo `photos/Monstera.jpg` beside Monstera. `PLANT_CARE_PHOTOS` names another folder.

A note is shown for 14 days, in `list` and on the web page, where everyone at home can leave one too.
Watering the plant removes its note.
An empty note is refused, and the old one stays.
The text of `note` is everything after the name, with or without quotes.

`npm test` runs the tests.
