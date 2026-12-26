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
A file with the coming waterings of all plants, which the user imports into a calendar app. To export is to write this
file; the file itself is never called an export.
_Avoid_: Export, feed, subscription

**Entry**:
What a calendar app shows, after an import, for one plant. It starts on the day of the plant's next watering and repeats
with its interval. Two plants on the same day are two entries.
_Avoid_: Event, appointment
