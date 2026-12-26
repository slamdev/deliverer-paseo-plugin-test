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

## Waterings in your calendar

`export` writes a calendar file that you import into Google Calendar, or into Apple Calendar on the iPhone. Each plant
gets one entry that repeats with its interval. Import it into a calendar of its own, for example "Plants", because you
delete that calendar before the next import.

**Google Calendar**, in a browser on a computer:

1. If you imported before, delete the old calendar: Settings, the calendar's name, Remove calendar, Delete, Delete
   permanently.
2. Next to "Other calendars", choose Add other calendars, then Create new calendar.
3. Under Settings, Import & export, select the file, choose the new calendar and click Import.

**Apple Calendar on the iPhone**:

1. If you imported before, delete the old calendar at icloud.com/calendar, on a computer or tablet.
2. In the Calendar app, create a new iCloud calendar with Add Calendar.
3. Send the file to yourself by email, open it in Mail on the iPhone, and choose the new calendar. If you cannot choose
   a calendar, cancel the import. Otherwise the entries may end up among your own appointments.

The calendar does not update itself. Export and import again when you watered a plant early or late, when you added,
renamed or removed a plant, or when you changed an interval. Until then the calendar shows the old days, while `list`
and `due` are right. A plant that is already overdue when you export may have no entry for today.

These steps follow Google's and Apple's documentation. They were not tried in the apps.
