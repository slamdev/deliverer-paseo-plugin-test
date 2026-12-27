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

**Room**:
The place at home where a **Plant** stands, known by its name. A plant is in one room at most, and a room exists only as long as a plant is in it.
_Avoid_: Location, place, area

**Move**:
To put a **Plant** in another **Room**, or in its first one.
_Avoid_: Relocate, assign
