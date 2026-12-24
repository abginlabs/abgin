// The gallery's own markup for three cards, drawn with Hugeicons. The documentation playground draws only the icons of
// examples/documentation/src/catalog/icons.ts, as the docs website takes nothing else, so its swap, speed dial and look
// switcher use those. The gallery draws Hugeicons through @abgin/icons (hugeicons.ts), and keeps these cards with them.

import type { Specimen } from "../../../examples/documentation/src/catalog/playground-specimens.ts";

export const HUGEICON_CARDS: Readonly<Record<string, Pick<Specimen, "html" | "css" | "hint">>> = {
  swap: {
    html: `<div role="group" aria-label="Swaps">
  <label class="btn btn-circle btn-ghost">
    <input type="checkbox" data-theme-switch aria-label="Dark theme" />
    <span class="swap swap-theme" aria-hidden="true"><span data-icon="sun-03"></span><span data-icon="moon-02"></span></span>
  </label>
  <button type="button" class="btn btn-circle btn-ghost" data-theme-switch aria-label="Theme: System">
    <span class="swap swap-theme" aria-hidden="true"><span data-icon="sun-03"></span><span data-icon="moon-02"></span><span data-icon="computer"></span></span>
  </button>
  <div class="dropdown">
    <button type="button" class="btn btn-circle btn-ghost" popovertarget="swap-menu" aria-haspopup="menu" aria-label="Menu">
      <span class="swap" aria-hidden="true"><span data-icon="menu-01"></span><span data-icon="cancel-01"></span></span>
    </button>
    <div class="dropdown-menu" popover id="swap-menu" role="menu" aria-label="Menu">
      <ul class="menu" role="none">
        <li role="none"><button type="button" class="menu-item" role="menuitem">Profile</button></li>
        <li role="none"><button type="button" class="menu-item" role="menuitem">Settings</button></li>
      </ul>
    </div>
  </div>
  <label class="btn btn-circle btn-ghost">
    <input type="checkbox" aria-label="Play" />
    <span class="swap" aria-hidden="true"><span data-icon="play"></span><span data-icon="pause"></span></span>
  </label>
  <label class="btn btn-circle btn-ghost">
    <input type="checkbox" aria-label="Sound" checked />
    <span class="swap" aria-hidden="true"><span data-icon="volume-mute-02"></span><span data-icon="volume-high"></span></span>
  </label>
  <label class="btn btn-circle btn-ghost">
    <input type="checkbox" aria-label="Like" />
    <span class="swap" aria-hidden="true"><span data-icon="favourite"></span><span data-icon="favourite"></span></span>
  </label>
  <label class="btn btn-primary">
    <input type="checkbox" aria-label="Follow" />
    <span class="swap" aria-hidden="true"><span>Follow</span><span>Following</span></span>
  </label>
</div>`,
    css: `[aria-label="Swaps"] {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ab-gap-related);
}
/* The free set draws outlines: the heart that is on is filled in. */
[aria-label="Like"] + .swap > :last-child path {
  fill: currentcolor;
}`,
    hint: "Press each one, twice quickly too. The sun and the moon switch the theme of this side; the one with a screen goes on to the device's setting too; the menu opens and closes; the others are checkboxes.",
  },
  fab: {
    html: `<ul class="list" aria-label="Notes">
  <li><a class="list-item" href="#"><span class="list-content"><span class="list-title">Groceries</span></span></a></li>
  <li><a class="list-item" href="#"><span class="list-content"><span class="list-title">Trip to Shiraz</span></span></a></li>
  <li><a class="list-item" href="#"><span class="list-content"><span class="list-title">Book club</span></span></a></li>
</ul>
<button type="button" class="btn btn-primary btn-circle btn-xl fab" popovertarget="new-note" aria-label="New note">
  <span class="fab-icon" data-icon="plus-sign" aria-hidden="true"></span>
</button>
<div class="fab-dial" popover id="new-note" role="group" aria-label="New note">
  <button type="button" class="btn fab-action" popovertarget="new-note" popovertargetaction="hide"><span data-icon="note-edit" aria-hidden="true"></span> Text</button>
  <button type="button" class="btn fab-action" popovertarget="new-note" popovertargetaction="hide"><span data-icon="camera-01" aria-hidden="true"></span> Photo</button>
  <button type="button" class="btn fab-action" popovertarget="new-note" popovertargetaction="hide"><span data-icon="mic-01" aria-hidden="true"></span> Voice</button>
</div>`,
    hint: "It floats in the bottom corner. Press it: three more actions rise out of it, and the plus turns into a cross. Pick start for the other corner.",
  },
  "look-switch": {
    html: `<form class="look-switch" data-look-switch aria-label="Look">
  <fieldset class="field" data-look="style">
    <legend class="field-label">Style</legend>
    <div class="chip-group">
      <label class="chip"><input type="radio" name="style" value="standard" /> Standard</label>
      <label class="chip"><input type="radio" name="style" value="glass" /> Glass</label>
      <label class="chip"><input type="radio" name="style" value="neumorphism" /> Neumorphism</label>
      <label class="chip"><input type="radio" name="style" value="clay" /> Clay</label>
      <label class="chip"><input type="radio" name="style" value="jelly" /> Jelly</label>
      <label class="chip"><input type="radio" name="style" value="skeuo" /> Skeuo</label>
    </div>
  </fieldset>
  <fieldset class="field" data-look="colors">
    <legend class="field-label">Colors</legend>
    <div class="chip-group">
      <label class="chip"><input type="radio" name="colors" value="own" /> <span class="look-switch-swatch"></span> <span>The style's own</span></label>
      <label class="chip"><input type="radio" name="colors" value="sadaf" /> <span class="look-switch-swatch"></span> <span>Sadaf</span></label>
      <label class="chip"><input type="radio" name="colors" value="nilufar" /> <span class="look-switch-swatch"></span> <span>Nilufar</span></label>
      <label class="chip"><input type="radio" name="colors" value="simin" /> <span class="look-switch-swatch"></span> <span>Simin</span></label>
    </div>
  </fieldset>
  <fieldset class="field">
    <legend class="field-label">Light or dark</legend>
    <div class="look-switch-mode">
      <button type="button" class="btn btn-circle btn-ghost" aria-label="Theme: System" data-look="dark">
        <span class="swap swap-theme" aria-hidden="true"><span data-icon="sun-03"></span><span data-icon="moon-02"></span><span data-icon="computer"></span></span>
      </button>
      <label class="field-inline"><input class="toggle" type="checkbox" role="switch" switch data-look="system" /><span class="field-label">Same as the device</span></label>
    </div>
  </fieldset>
</form>`,
    hint: "Choose a style, colors, and light or dark: this side of the card changes. The sun goes to the moon, then to the screen, which follows the device, as the switch does. Only the styles and colors the page has are offered.",
  },
};
