# plant-care

A small command-line tool that says which houseplants need water today. It needs Node 24 and nothing else.

```sh
node src/cli.js add Monstera 7     # water it every 7 days
node src/cli.js water Monstera     # watered today
node src/cli.js list               # all plants, with the date each needs water next
node src/cli.js due                # only those that need water today
node src/cli.js export plants.ics  # write a calendar file with all plants
```

The plants are kept in `plants.json` in the current folder, or in the file that `PLANT_CARE_FILE` names.

`npm test` runs the tests.

## Importing the calendar file

- Import into a calendar used only for plant-care, and empty it before each new import.
- Google Calendar: on a computer, delete that calendar and create it again.
- iPhone: if it offers no choice of calendar on import, delete each plant's repeating entry.
- After the first import, check that a plant also shows on its second date.
- Write and import a new file after changing an interval or watering early or late.
