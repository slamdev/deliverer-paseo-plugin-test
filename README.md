# plant-care

A small command-line tool that says which houseplants need water today. It needs Node 24 and nothing else.

```sh
node src/cli.js add Monstera 7     # water it every 7 days
node src/cli.js water Monstera     # watered today
node src/cli.js note Monstera "Turn it every week"   # shown on its web page
node src/cli.js list               # all plants, with the date each needs water next
node src/cli.js due                # only those that need water today
node src/cli.js serve              # a web page with all plants, on http://127.0.0.1:8080/
```

The plants are kept in `plants.json` in the current folder, or in the file that `PLANT_CARE_FILE` names.

The web page shows the photo `photos/<name>.jpg` beside `plants.json` for each plant that has one. `serve 9000` takes another
port. Each plant has a page of its own there, with its note.

`npm test` runs the tests.
