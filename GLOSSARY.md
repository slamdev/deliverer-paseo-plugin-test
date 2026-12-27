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

**Snooze**:
Putting off a plant's next watering by a number of days, leaving its interval as it is. It is over on the date it puts the watering off to. That date stays the next watering until the plant is watered or woken, which takes the snooze back.
_Avoid_: Postpone, delay, skip

**Due**:
Said of a plant whose next watering is today or was earlier. A plant that was never watered is due, unless a snooze puts its watering off to a later date.
_Avoid_: Overdue, thirsty
