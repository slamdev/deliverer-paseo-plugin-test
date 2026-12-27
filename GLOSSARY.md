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

**Next watering**:
The date a **Plant** needs water next: its last **Watering** plus its **Interval**, even if that date has passed. For a
plant that was never watered it is today.
_Avoid_: Due date, deadline

**Due**:
Said of a plant whose next watering is today or was earlier. A plant that was never watered is due.
_Avoid_: Overdue, thirsty

**Calendar file**:
A file that says when each **Plant** needs water, made for the user to import into a calendar app.
_Avoid_: Export, feed, subscription

**Calendar entry**:
What stands for one **Plant** in the **Calendar file**. It starts on the plant's **Next watering** and
repeats with its **Interval**.
_Avoid_: Event, appointment
