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

**Today**:
The date on the user's own clock, in their time zone.
_Avoid_: UTC date, now

**Due**:
Said of a plant whose next watering is today or was earlier. A plant that was never watered is due.
_Avoid_: Overdue, thirsty

**Calendar file**:
The file that says when each plant needs water, written to be imported into a calendar app.
_Avoid_: Export, feed, subscription

**Entry**:
What the calendar shows on the days when a plant needs water. Each plant has exactly one entry, which starts at its next
watering and repeats every interval without end.
_Avoid_: Event, appointment, task
