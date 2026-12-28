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
A file that says when each plant needs water, for all plants, made to be imported into a calendar app.
_Avoid_: Feed, subscription

**Entry**:
What stands in the calendar to say that one plant needs water on a date. Two plants that need water on the same date have
an entry each.
_Avoid_: Event, appointment, reminder
