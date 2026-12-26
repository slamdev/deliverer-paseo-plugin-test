# plant-care

Says which houseplants need water today.

## Language

**Plant**:
One houseplant, known by its name. No two plants share a name, even in different rooms.
_Avoid_: Flower, item

**Room**:
The place a **Plant** stands in, known by its name. A **Plant** is in one room or in none, and a room exists only while
a **Plant** is in it.
_Avoid_: Location, place, spot

**Move**:
To put a **Plant** in a **Room**, whether or not it was in one before.
_Avoid_: Assign, relocate

**Interval**:
The number of days from one watering of a plant to the next.
_Avoid_: Frequency, period

**Watering**:
One time a plant was given water, on a date.
_Avoid_: Event, care

**Due**:
Said of a plant whose next watering is today or was earlier. A plant that was never watered is due.
_Avoid_: Overdue, thirsty
