import { classesOf, colors, type Page } from "./kit/page.ts";

export const page: Page = {
  since: "0.8.1",
  title: "Calendar",
  lead: "A month of days to pick a date from.",
  tile: {
    also: "date picker range month",
    size: "mini",
  },
  sheets: ["calendar"],
  samples: [
    {
      title: "Basic",
      code: `<div class="[[calendar]]">
  <input type="date" value="2027-03-16" aria-label="Check-in" />
</div>`,
    },
    {
      title: "Colors",
      note: "Two of the eight. The others are in the list of classes.",
      columns: true,
      code: `<div class="calendar [[calendar-secondary]]">
  <input type="date" value="2027-03-16" aria-label="Rehearsal" />
</div>
<div class="calendar [[calendar-success]]">
  <input type="date" value="2027-03-16" aria-label="Harvest" />
</div>`,
    },
    {
      title: "From and to",
      formerly: ["a-range"],
      note: 'The first press is the start, the second one the end. With data-months="2" two months stand beside each other.',
      code: `<div class="calendar">
  [[<input type="date" value="2027-03-16" aria-label="Arrival" />]]
  [[<input type="date" value="2027-03-21" aria-label="Departure" />]]
</div>`,
    },
    {
      title: "Days nobody can pick",
      formerly: ["days-you-cannot-pick"],
      code: `<div class="calendar" [[data-disabled-days="weekend"]] [[data-disabled-dates="2027-03-25 2027-03-26"]]>
  <input type="date" [[min="2027-03-10"]] value="2027-03-16" aria-label="Delivery" />
</div>`,
    },
    {
      title: "Dots on days",
      note: "Up to three on a day, in the color of the calendar or one of the theme. A screen reader hears how many there are.",
      code: `<div
  class="calendar"
  [[data-marks="2027-03-09 2027-03-16:info 2027-03-16:success 2027-03-24:accent 2027-03-24:warning 2027-03-24:error"]]
  [[data-marks-label="appointments: {count}"]]
>
  <input type="date" value="2027-03-16" aria-label="Day" />
</div>`,
    },
    {
      title: "Persian calendar",
      formerly: ["languages-and-calendars"],
      note: "The calendar follows the language around it. The form still gets an ordinary date, such as 2027-03-21.",
      code: `<div class="calendar" [[lang="fa" dir="rtl"]]>
  <input type="date" value="2027-03-21" aria-label="تاریخ سفر" />
</div>`,
    },
  ],
  classes: [
    ["Color", classesOf("calendar", colors)],
    [
      "Drawn by the script",
      "calendar-header calendar-title calendar-button calendar-grid calendar-week calendar-weekday calendar-weeks calendar-day calendar-marks",
    ],
  ],
  rows: [
    {
      title: "Read and set the date",
      text: "The input keeps the date. When your script sets it, tell the calendar with a change event.",
      code: `input.addEventListener("change", () => console.log(input.value));

input.value = "2027-03-05";
input.dispatchEvent(new Event("change", { bubbles: true }));`,
    },
    {
      title: "Dots with colors of your own",
      text: "The word after the date is a color of the theme. Any name works that your styles give a color. The dots follow when the attribute changes, and a date field takes them too.",
      code: `:root {
  --ab-color-family: oklch(62% 0.17 320);
}

calendar.dataset.marks = "2027-03-09:family 2027-03-16:family";`,
    },
    {
      title: "Customize",
      settings: [
        ["--ab-calendar-color", "The color of today and the chosen day"],
        ["--ab-calendar-content", "The text on that color"],
        ["--ab-calendar-day", "The size of a day, and so of the calendar"],
        ["--ab-calendar-max", "The widest it gets in a form"],
        ["--ab-calendar-gap", "The space between the month and the days"],
        ["--ab-calendar-chevron", "The size of the arrows"],
      ],
    },
    {
      title: "Accessibility",
      points: [
        "Give the input a name with aria-label. The calendar takes it.",
        "Each day says its full date, and whether it is today or chosen.",
        "The arrow keys move a day or a week, Page Up and Page Down a month, with Shift a year.",
        "Without the script people get the date field of their browser.",
      ],
    },
    {
      title: "Right-to-left",
      text: "The week runs from right to left and the arrows trade places.",
    },
  ],
};
