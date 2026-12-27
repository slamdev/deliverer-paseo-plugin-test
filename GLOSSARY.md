# plant-care

Says which houseplants need water today.

## Language

**Plant**:
One houseplant, known by its name.
_Avoid_: Flower, item

**Room**:
The place a **Plant** is in, known by its name. A plant is in one room or in none.
_Avoid_: Location, place, area

**Move**:
To say that a **Plant** is now in another **Room**, or in a room for the first time.
_Avoid_: Assign, transfer

**Interval**:
The number of days from one watering of a plant to the next.
_Avoid_: Frequency, period

**Watering**:
One time a plant was given water, on a date.
_Avoid_: Event, care

**Due**:
Said of a plant whose next watering is today or was earlier. A plant that was never watered is due.
_Avoid_: Overdue, thirsty
