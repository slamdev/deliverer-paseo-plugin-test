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
What stands in the calendar to say when one plant needs water: on its next date, and again after every interval. Each
plant has one entry, also when several need water on the same date.
_Avoid_: Event, appointment, reminder

**Plant calendar**:
A calendar of its own in the calendar app that holds only the entries, so that it can be deleted and made again without
touching anything else.
_Avoid_: Calendar file
