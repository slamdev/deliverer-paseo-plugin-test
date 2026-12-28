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

## Plants in your calendar

`export` writes a calendar file with all plants. Import it into a calendar of its own, for example "Plants", so that you can delete it later without touching anything else.

- **Apple Calendar on the iPhone**: add the calendar in the Calendar app. Then mail the file to yourself, open it in Mail, add all entries and choose that calendar.
- **Google Calendar**: this works only in a browser on a computer. Create the calendar, then import the file under Settings > Import & export and choose that calendar there, because Google otherwise takes your main one. The entries then show on your phone too.

If your Google account is also set up on the iPhone, import only into Google. Apple Calendar shows those entries as well.

The entries repeat, so as long as you water each plant on its day, there is nothing to do. Import again when:

- you watered a plant earlier or later than its entry says
- you added or renamed a plant, or changed its interval

First delete the whole plant calendar, not its entries one by one, and make it again. Then run `export` and import the new file. Importing over the old entries can leave old dates in the calendar.
