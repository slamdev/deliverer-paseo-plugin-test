# plant-care

A small command-line tool that says which houseplants need water today. It needs Node 24 and nothing else.

```sh
node src/cli.js add Monstera 7     # water it every 7 days
node src/cli.js water Monstera     # watered today
node src/cli.js list               # all plants, with the date each needs water next
node src/cli.js due                # only those that need water today
node src/cli.js export plants.ics  # write all plants to a calendar file
```

The plants are kept in `plants.json` in the current folder, or in the file that `PLANT_CARE_FILE` names.

## The plants in your calendar

`export` writes a calendar file, with one calendar entry for each plant that repeats with the plant's interval. Import it
into a plant calendar: a calendar in Google Calendar or Apple Calendar that holds these entries and nothing else.

### Google Calendar

Do all of this on a computer. The plant calendar then shows in the Google Calendar app on your phone too.

First import:

1. Write the calendar file: `node src/cli.js export plants.ics`
2. Create the plant calendar: in Google Calendar in a browser, on the left next to "Other calendars", click
   Add other calendars > Create new calendar. Enter a name, for example `Plants`, and a description, then click
   Create calendar ([Google's steps](https://support.google.com/calendar/answer/37095?hl=en&co=GENIE.Platform%3DDesktop)).
3. Open Settings > Import & export, select `plants.ics`, choose the plant calendar and click Import
   ([Google's steps](https://support.google.com/calendar/answer/37118?hl=en&co=GENIE.Platform%3DDesktop)). Your main
   calendar is preselected, so do not skip the choice.

Each later import:

1. Write a new calendar file, as above.
2. Delete the plant calendar: in Settings, select it, then Remove calendar > Delete > Delete permanently
   ([Google's steps](https://support.google.com/calendar/answer/37188?hl=en)).
3. Create the plant calendar again and import the new file into it, as in steps 2 and 3 above.

### Apple Calendar

Do all of this on a Mac. The plant calendar has to be an iCloud calendar; it then shows on your iPhone too.

First import:

1. Write the calendar file: `node src/cli.js export plants.ics`
2. Create the plant calendar in your iCloud account: in Calendar on the Mac, choose File > New Calendar, type a name,
   for example `Plants`, then press Return
   ([Apple's steps](https://support.apple.com/guide/calendar/add-calendars-and-calendar-accounts-icl4308d6701/mac)).
   That page does not say how to choose the account, so check that the new calendar is listed under iCloud.
3. In Calendar on the Mac, choose File > Import, select `plants.ics` and then the plant calendar
   ([Apple's steps](https://support.apple.com/guide/calendar/import-or-export-calendars-icl1023/mac)).

Each later import:

1. Write a new calendar file, as above.
2. In Calendar on the Mac, select the plant calendar and choose Edit > Delete
   ([Apple's steps](https://support.apple.com/guide/calendar/delete-or-remove-calendars-icl1005/mac)). Apple does not let
   you delete an account's last calendar.
3. Create the plant calendar again and import the new file into it, as in steps 2 and 3 above.

On the iPhone alone, Apple mentions that you can
[import a calendar file from Mail](https://support.apple.com/guide/iphone/set-up-mail-contacts-and-calendar-accounts-ipha0d932e96/ios),
but does not document whether you can choose the calendar.

> **Warning:** never use a calendar that holds anything else as the plant calendar. Deleting a calendar deletes
> everything in it.

### Check the repeating entries

Neither Google nor Apple promises that an import keeps repeating entries. After each import, look a few weeks ahead in
your calendar and check that the plants come back.

### When you need a new file

The calendar does not follow plant-care by itself. Write and import a new calendar file:

- after every watering that was early or late,
- after an interval changes,
- after you add or rename a plant.

A watering on the day the calendar shows needs no new file. Until the new import, the calendar shows the old dates, and
`list` has the right ones.

Keep recording each watering with `water`; the calendar only shows them. A plant that has been due since an earlier day
shows on that day, not on today. `due` says what needs water today.

## Development

`npm test` runs the tests.
