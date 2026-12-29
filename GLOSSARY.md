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
A file that says when each plant needs water next and later, made to be imported into a calendar app.
_Avoid_: Export, feed, subscription

**Entry**:
What a calendar shows, on one date, to say that one plant needs water. Two plants on the same date are two entries.
_Avoid_: Event, appointment

**Repeating entry**:
What the calendar file holds for one plant: an entry on its next watering and again after every interval, without an end.
_Avoid_: Series, recurring event
