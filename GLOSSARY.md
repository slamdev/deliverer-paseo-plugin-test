# plant-care

Says which houseplants need water today.

## Language

**Plant**:
One houseplant, known by its name.
_Avoid_: Flower, item

**Interval**:
The number of days from one watering of a plant to the next.
_Avoid_: Frequency, period

**Watering**:
One time a plant was given water, on a date.
_Avoid_: Event, care

**Due**:
Said of a plant whose next watering is today or was earlier. A plant that was never watered is due.
_Avoid_: Overdue, thirsty

**Calendar file**:
The file with all plants that the user imports into a calendar app.
_Avoid_: Export, feed

**Calendar entry**:
What stands for one plant in the calendar. It repeats with the plant's interval; a single watering has no entry of its own.
_Avoid_: Event, appointment, reminder

**Plant calendar**:
The calendar in the user's calendar app that holds the calendar entries and nothing else.
_Avoid_: Separate calendar, watering calendar
