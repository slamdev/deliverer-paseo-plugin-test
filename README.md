# plant-care

A small command-line tool that says which houseplants need water today. It needs Node 24 and nothing else.

```sh
node src/cli.js add Monstera 7     # water it every 7 days
node src/cli.js water Monstera     # watered today
node src/cli.js list               # all plants, with the date each needs water next
node src/cli.js due                # only those that need water today
node src/cli.js export plants.ics  # a calendar file of when the plants need water
```

The plants are kept in `plants.json` in the current folder, or in the file that `PLANT_CARE_FILE` names.

## The calendar file

The calendar only shows dates. Waterings are still recorded with `water`.

1. Water the plants that are due, and record each with `water`. If a plant's next watering has passed, its calendar
   entry keeps the rhythm of that date, so it would be off once you water the plant.
2. Make the file: `node src/cli.js export plants.ics`.
3. Import it into a separate calendar that holds only the plants.
   - Google Calendar: on a computer, under Settings > Import & export. Choose the plants' calendar there.
   - iPhone: send yourself the file and import the `.ics` file from Mail. Choosing the calendar during this import is
     not documented.
4. Check that a plant's second watering is there.

### Replacing it later

A new file is worth making when a plant was watered on another day than the calendar shows, when an interval was
edited, or when a plant was added, renamed or removed. You judge when the difference is worth it.

Delete the plants' calendar, create it again, then make the new file and import it as above. This also clears renamed
and removed plants. If your iPhone did not let you choose the calendar during the import, delete the old plant entries
one by one instead, before you import.

## Tests

`npm test` runs the tests.
