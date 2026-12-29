# plant-care

A small command-line tool that says which houseplants need water today. It needs Node 24 and nothing else.

```sh
node src/cli.js add Monstera 7     # water it every 7 days
node src/cli.js water Monstera     # watered today
node src/cli.js list               # all plants, with the date each needs water next
node src/cli.js due                # only those that need water today
```

The plants are kept in `plants.json` in the current folder, or in the file that `PLANT_CARE_FILE` names.

`npm test` runs the tests.

## Plants in your calendar

```sh
node src/cli.js export plants.ics   # write a calendar file with the coming waterings
```

Water the plants that are due, and record it with `water`, before you write the file. Otherwise their dates move as soon as you do.

1. Create a calendar only for this, such as "Plants".
2. Import the file and choose that calendar:
   - **Google Calendar**, on its website on a computer: Settings > Import & export ([help](https://support.google.com/calendar/answer/37118))
   - **Apple Calendar**, on a Mac: File > Import. Create the calendar in iCloud, so that it shows on your iPhone too ([help](https://support.apple.com/guide/calendar/import-or-export-calendars-icl1023/mac))

The dates move when you water a plant early or late, or change its interval. Then delete the "Plants" calendar, create it again, and import a new file. Without deleting it first, old dates may stay or show twice.
