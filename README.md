# plant-care

A small command-line tool that says which houseplants need water today. It needs Node 24 and nothing else.

```sh
node src/cli.js add Monstera 7     # water it every 7 days
node src/cli.js water Monstera     # watered today
node src/cli.js list               # all plants, with the date each needs water next
node src/cli.js due                # only those that need water today
node src/cli.js export waterings.ics   # write a calendar file with the waterings
```

The plants are kept in `plants.json` in the current folder, or in the file that `PLANT_CARE_FILE` names.

## Waterings in your calendar

`export <file>` writes a calendar file with one repeating all-day entry per plant, such as "Water Basil". The file's name
has to end in `.ics`, and an existing file of that name is overwritten.

### Setup, once

1. In Google Calendar, in a browser on a computer, create a calendar that is only for the waterings.
2. On the iPhone, add your Google account to the Calendar app's accounts, so that Apple Calendar shows your Google
   calendars. Check that the waterings calendar is among them.

### First import

1. Write the file: `node src/cli.js export waterings.ics`
2. In Google Calendar in the browser, import the file. Choose the waterings calendar as its destination, because Google
   preselects your primary one.

### Every newer file

1. Write the file again.
2. In Google Calendar in the browser, delete the waterings calendar.
3. Create it again.
4. Import the file into it.

There is no separate import on the iPhone.

### When a newer file is needed

- you edited an interval in `plants.json`
- you watered a plant earlier or later than the calendar said
- you added a plant

Until you have imported a newer file, the calendar is wrong and `list` is right. Watering on the day the calendar said
needs no newer file.

At every import, earlier waterings disappear from the calendar.

## Tests

`npm test` runs the tests.
