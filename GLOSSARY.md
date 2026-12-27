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

**Planned watering**:
One time a plant is expected to need water, on a date set by its **interval**. For a late plant the date can lie in the past, on the day it was due.
_Avoid_: Coming watering, expected watering

**Calendar entry**:
The one entry that a **plant** has in the calendar. It repeats at the plant's **interval**, and each repeat is a **planned watering**. It stays the same entry when the plant's name, interval or dates change.
_Avoid_: Event, appointment

**Due**:
Said of a plant whose next **planned watering** is today or was earlier. A plant that was never watered is due.
_Avoid_: Overdue, thirsty
