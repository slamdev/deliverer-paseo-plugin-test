# plant-care

A small command-line tool that says which houseplants need water today. It needs Node 24 and nothing else.

```sh
node src/cli.js add Monstera 7     # water it every 7 days
node src/cli.js water Monstera     # watered today
node src/cli.js list               # all plants, with the date each needs water next
node src/cli.js due                # only those that need water today
node src/cli.js export plants.ics  # write a calendar file of when each plant needs water
```

The plants are kept in `plants.json` in the current folder, or in the file that `PLANT_CARE_FILE` names.

## The plants in your phone's calendar

`export <file>` writes a calendar file, whose name ends in `.ics`. It holds one all-day entry per plant, `Water <name>`,
which starts at the plant's next watering and repeats every interval without end. An older file at that path is
overwritten.

Before you write a file, note your waterings with `water`. A plant that is still due then may not show in the calendar
until its next repetition.

### The first import

Create a separate calendar, for example "Plants", and import the file into it, never into your main calendar.

- **Google Calendar**: on the website, on a computer. Create the calendar, then import the file and choose that calendar.
  Your phone then syncs.
- **iPhone**: on the phone. Create the calendar in the Calendar app, email yourself the file, open the attachment in
  Apple's Mail app and add all entries to that calendar.

### Each later import

Delete that calendar, create it again, and import the newer file the same way. After these steps the calendar shows what
the newest file says and nothing older. If you don't replace the calendar first, nothing is promised.

Write and import a newer file after

- a plant was watered early or late,
- an interval was changed in `plants.json`, or
- a plant was added.

Until then the calendar can be wrong, while `due` and `list` are right.

These steps follow the apps' documentation and reports from others. They were not tried in the apps.

## Tests

`npm test` runs the tests.
