import type { Release } from "../kit/release.ts";

export const release: Release = {
  date: "2026-12-24",
  lead: "Six styles, twenty themes, and eleven new components.",
  added: "swap color-field date-field input-group chat countdown cutout data-table look-switch navbar-mega status",
  improved: [
    ["styles", "One switch for all six: `data-style`."],
    ["themes", "One small file makes a whole theme."],
    ["input-kinds", "Text fields have eight looks."],
    ["button", "Holds a second line, a count or a key, and shows how its work went."],
    ["combobox", "Chooses one, chooses many, and makes tags."],
    ["modal", "Covers the whole screen, or only on a phone."],
    ["drawer", "Comes from the top too, so from all four sides."],
    ["fab", "Opens in four more ways."],
    ["breadcrumbs", "Take icons and other separators."],
    ["spinner", "Comes in five more kinds."],
  ],
  renamed: [
    ['data-design="clay"', 'data-style="clay"'],
    ["data-ab-design", "data-ab-style"],
    ["configure({ design })", "configure({ style })"],
    ["resolve().design", "resolve().style"],
    ["@abgin/css/abgin.css", "@abgin/css/standard.css"],
    ["@abgin/css/glass.css", "@abgin/styles/glass.css"],
    ["@abgin/css/glass/menu.css", "@abgin/styles/glass/menu.css"],
    ["@abgin/styles/clay/engine", "@abgin/styles/engine"],
    ["input-outline select-outline textarea-outline file-input-outline", "field-outline"],
    ["input-ghost select-ghost textarea-ghost file-input-ghost", "field-ghost"],
    ["appbar-button", "btn btn-soft btn-circle"],
    ["sheet-button", "btn btn-soft btn-circle"],
    ["tabbar-badge", "indicator-item tabbar-badge"],
  ],
};
