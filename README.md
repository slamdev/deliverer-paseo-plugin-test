# plant-care

A small command-line tool that says which houseplants need water today. It needs Node 24 and nothing else.

```sh
node src/cli.js add Monstera 7     # water it every 7 days
node src/cli.js water Monstera     # watered today
node src/cli.js list               # all plants, with the date each needs water next
node src/cli.js due                # only those that need water today
node src/cli.js export plants.ics  # write the planned waterings to a calendar file
```

The plants are kept in `plants.json` in the current folder, or in the file that `PLANT_CARE_FILE` names.

## Planned waterings in your phone's calendar

`export` writes one calendar entry for each plant. The entry repeats at the plant's interval, and each repeat is a
planned watering. Keep these entries in a calendar of their own, here called the plant calendar.

Repeat the steps below after every change: a changed interval, watering early or late, and a plant added, renamed or
removed. The first time, there is nothing to delete: in step 2, only create the plant calendar.

| Step | Apple Calendar on the iPhone | Google Calendar, on a computer only |
|---|---|---|
| 1 | Run `node src/cli.js export plants.ics`, send the file to yourself by mail | Run `node src/cli.js export plants.ics` |
| 2 | Delete the plant calendar and create it again | Delete the plant calendar and create it again |
| 3 | Open the file in Mail and add all calendar entries to the plant calendar | Settings > Import & export, select the file, choose the plant calendar, Import |

- **Never import into a calendar that holds anything else**, because you delete that calendar before the next import.
- Delete the plant calendar before each import. Without that, old dates can stay without any sign.
- In Google Calendar, choose the plant calendar each time. Otherwise the calendar entries land in your primary calendar.
- To see a Google calendar in Apple Calendar on the iPhone, add your Google account on the iPhone. One import into
  Google Calendar then serves both.
- After creating the plant calendar again, you may have to set its colour, notifications and other settings again.
- For a late plant the calendar may show nothing today. `node src/cli.js due` tells what needs water now.

## Tests

`npm test` runs the tests.
