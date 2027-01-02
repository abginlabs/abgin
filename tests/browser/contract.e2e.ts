// The component contract (COMPONENT_STANDARD.md sections 2.1, 2.2, 2.3, and 2.8), for every component in every design,
// theme, and direction. Each color, size, and variant a component claims in its metadata must change what it draws; the
// default color must look like no color class at all; the eight colors must look different from each other; and the sizes
// must grow from xs to xl. components.e2e.ts checks the same idea once, in the standard design; this file checks the
// whole grid, so a modifier that only works in light mode, or only in Standard, fails here.

import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { CSS, open } from "./helpers.ts";

interface Published {
  name: string;
  base: string;
  css: string;
  glass: string | null;
  optional?: true;
  modifiers: { color: boolean; size: string[]; variant: string[] };
  defaults: { color?: string };
}
const components = (
  JSON.parse(readFileSync(new URL("../../packages/css/dist/components.json", import.meta.url), "utf8")) as {
    components: Published[];
  }
).components;

const ROLES = ["primary", "secondary", "accent", "neutral", "info", "success", "warning", "error"];
const SIZES = ["xs", "sm", "md", "lg", "xl"];
const DIST = "/packages/css/dist";

// A color class that looks exactly like the component without one, although the default is not that color: a neutral
// toast keeps the strong border of the plain toast. The − and + of a neutral stepper take the text color, as the plain
// stepper's do: the neutral color is too faint for a symbol to read on the capsule.
// The box is the look of a field without a class.
const LOOKS_LIKE_DEFAULT = ["toast-neutral", "stepper-neutral", "field-box"];

/** Markup of one component with the given classes. Elements marked `probe` are read along with the root. */
function markup(c: Published, cls: string): string {
  switch (c.base) {
    case "checkbox":
      return `<input class="${cls}" type="checkbox" checked aria-label="x">`;
    case "toggle":
      return `<input class="${cls}" type="checkbox" role="switch" switch checked aria-label="x">`;
    case "radio":
      return `<input class="${cls}" type="radio" checked aria-label="x">`;
    case "range":
      return `<input class="${cls}" type="range" aria-label="x">`;
    case "input":
      return `<input class="${cls}" aria-label="x" value="x">`;
    case "select":
      return `<select class="${cls}" aria-label="x"><option>x</option></select>`;
    case "textarea":
      return `<textarea class="${cls}" aria-label="x">x</textarea>`;
    case "meter":
      return `<meter class="${cls}" value="0.5" aria-label="x"></meter>`;
    case "code-entry":
      // The field is probed: the size shows in its font.
      return `<div class="${cls}"><input class="probe" maxlength="6" aria-label="x" value="12"></div>`;
    case "color-well":
      // A chosen swatch: the color shows in its ring and its fill.
      return `<input class="${cls}" type="radio" checked aria-label="x">`;
    case "knob":
      // A dial, as @abgin/ui/knob makes it, half turned: the color shows in its arc and its needle.
      return `<div class="${cls}" data-abgin-knob style="--ab-knob-value: 0.5"><input class="knob-input probe" type="range" aria-label="x"></div>`;
    case "fab":
      return `<button type="button" class="btn ${cls}" aria-label="x">+</button>`;
    case "footer":
      // A column of links is probed: the size shows in its text, and in the room above and below the footer.
      return `<footer class="${cls}"><nav class="footer-nav" aria-label="x"><div><h2 class="footer-title probe">x</h2></div></nav></footer>`;
    case "hero":
      // The title is probed: the size shows in its font, and in the room above and below.
      return `<section class="${cls}"><h2 class="hero-title probe">x</h2></section>`;
    case "stack":
      // Two things one under the other: the space between them shows in the height.
      return `<div class="${cls}"><span>x</span><span>y</span></div>`;
    case "chart":
      // One bar: the color shows in the words of its light edge, the size in the height of the picture.
      return `<div class="${cls} chart-bars" role="list" aria-label="x"><i class="probe" role="listitem" style="--ab-chart-value: 1"><span>x</span><b>1</b></i></div>`;
    case "countdown":
      // One tile with its digit, as the docs write it: the size shows in the digit and the tile around it.
      return `<div class="${cls}" role="timer" aria-label="x"><span class="countdown-unit"><span class="countdown-value probe"><span class="countdown-digit" style="--ab-countdown-digit: 5"></span><span class="countdown-text">5</span></span><span class="countdown-label">days</span></span></div>`;
    case "stat":
      return `<dl class="${cls}"><div><dt>x</dt><dd>1</dd></div></dl>`;
    case "timeline":
      // The first event is probed: the color shows in its dot.
      return `<ol class="${cls}"><li class="probe"><time>x</time>y</li><li>z</li></ol>`;
    case "tree":
      // An open folder with the current file in it: the size shows in the rows, the color in the current one, and the
      // guide line beside the folder's rows.
      return `<ul class="${cls}"><li><details open><summary class="tree-item probe">x</summary><ul class="probe"><li><a class="tree-item probe" href="#x" aria-current="page">y</a></li></ul></details></li></ul>`;
    case "progress":
      return `<progress class="${cls}" value="1" max="2" aria-label="x"></progress>`;
    case "btn":
      return `<button type="button" class="${cls}">Save</button>`;
    case "link":
      return `<a class="${cls}" href="#x">Read more</a>`;
    case "icon":
      return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="1.5"/></svg>`;
    case "kbd":
      return `<kbd class="${cls}">K</kbd>`;
    case "badge":
      return `<span class="${cls}">New</span>`;
    case "alert":
      return `<div class="${cls}" role="status"><span>Saved</span></div>`;
    case "toast":
      return `<div class="${cls}" role="status"><span>Saved</span></div>`;
    case "stepper":
      return `<div class="${cls}"><button type="button" class="stepper-button probe" aria-label="Less">−</button><input class="stepper-input probe" type="number" value="1" aria-label="x"><button type="button" class="stepper-button" aria-label="More">+</button></div>`;
    case "spinner":
      return `<span class="${cls}" aria-hidden="true"></span>`;
    case "search":
      return `<form class="${cls}" role="search"><input class="search-input probe" type="search" aria-label="Search" value="x"></form>`;
    case "segmented":
      return `<fieldset class="${cls}" aria-label="x"><label class="segmented-item probe"><input type="radio" name="s" checked>One</label><label class="segmented-item probe"><input type="radio" name="s">Two</label></fieldset>`;
    case "sidebar":
      return `<nav class="${cls}" aria-label="x"><ul class="sidebar-menu"><li><a class="sidebar-item probe" href="#x" aria-current="page"><span class="sidebar-label">One</span></a></li><li><a class="sidebar-item probe" href="#y"><span class="sidebar-label">Two</span></a></li></ul></nav>`;
    case "data-table": {
      // Its colors go on rows and cells.
      const color = ROLES.find((role) => cls.split(" ").includes(`data-table-${role}`));
      const row = color ? ` class="data-table-${color}"` : "";
      return `<section class="data-table" aria-label="x"><table class="table"><tbody><tr${row}><td class="probe">x</td></tr></tbody></table></section>`;
    }
    case "table":
      return `<table class="${cls}"><tbody><tr><td>x</td></tr><tr><td class="probe">x</td></tr></tbody></table>`;
    case "accordion":
      return `<div class="${cls}"><details class="accordion-item"><summary class="probe">x</summary></details></div>`;
    case "input-group":
      return `<div class="input ${cls}"><span class="input-addon probe">https://</span><input class="probe" aria-label="x" value="x"></div>`;
    case "join":
      return `<div class="${cls}"><button type="button" class="btn join-item probe">x</button><button type="button" class="btn join-item">y</button></div>`;
    case "field":
      // A look changes the control in the field: it is read too.
      return `<div class="${cls}"><label class="field-label probe" for="x">x</label><input class="input probe" id="x"></div>`;
    case "card":
      return `<div class="${cls}"><div class="card-body probe"><h3 class="card-title probe">x</h3></div></div>`;
    case "menu":
      return `<ul class="${cls}"><li><a class="menu-item probe" href="#x" aria-current="page">x</a></li><li><a class="menu-item" href="#y">y</a></li></ul>`;
    case "tabbar":
      return `<nav class="${cls}" aria-label="x"><a class="tabbar-item probe" href="#x" aria-current="page"><span class="tabbar-label">x</span></a><a class="tabbar-item" href="#y"><span class="tabbar-label">y</span></a></nav>`;
    case "list":
      return `<ul class="${cls}"><li><div class="list-row probe"><span class="list-leading probe"></span><span class="list-content"><span class="list-title">x</span></span></div></li></ul>`;
    case "dropdown":
      return `<div class="${cls}"><button type="button" class="btn probe">x</button><div class="dropdown-menu"><ul class="menu"><li><button type="button" class="menu-item probe">x</button></li></ul></div></div>`;
    case "mockup":
      return `<div class="${cls}"><div class="mockup-screen probe">x</div></div>`;
    case "cropper":
      return `<div class="${cls}"><div class="cropper-stage probe"><div class="cropper-frame"></div></div></div>`;
    case "masonry":
      return `<div class="${cls}"><div class="probe">x</div></div>`;
    case "gallery":
      return `<div class="${cls}"><a class="probe" href="#x">x</a></div>`;
    case "app-icon":
      return `<button type="button" class="${cls} probe"><span class="app-icon-face probe">M</span><span class="app-icon-label probe">Mail</span></button>`;
    case "icon-grid":
      return `<ul class="${cls}"><li class="probe"><button type="button" class="app-icon"><span class="app-icon-face">M</span></button></li></ul>`;
    case "window-bar":
      return `<header class="${cls}"><h2 class="window-bar-title probe">x</h2><div class="window-bar-buttons"><button type="button" class="btn btn-circle window-bar-close probe" aria-label="x"></button></div></header>`;
    case "voice":
      return `<div class="${cls}" data-abgin-voice="paused"><button type="button" class="btn btn-primary btn-circle voice-play probe" aria-label="x"><span class="voice-sign probe"></span></button><span class="voice-bars probe"></span><span class="voice-time probe">0:07</span></div>`;
    case "fog":
      return `<div class="${cls} probe"><img src="data:," alt=""><p class="fog-words probe">x</p><div class="fog-clear"></div></div>`;
    case "beads":
      return `<ul class="${cls}"><li class="probe"><button type="button" class="btn btn-circle" aria-label="x">x</button><span class="beads-label probe">x</span></li></ul>`;
    case "composer":
      return `<form class="${cls}"><div class="input input-group input-group-grow"><textarea rows="1" aria-label="x"></textarea><div class="input-bar"><button type="button" class="btn btn-circle composer-send probe" aria-label="x">x</button></div></div></form>`;
    case "split":
      return `<div class="${cls}"><div class="split-pane probe">x</div></div>`;
    case "sortable":
      return `<ul class="${cls}"><li class="probe">x</li></ul>`;
    case "tour":
      return `<div class="${cls}" popover="manual"><div><p class="probe">x</p></div></div>`;
    case "loader":
      return `<div class="${cls}" role="status"><span class="probe">x</span></div>`;
    case "toc":
      return `<nav class="${cls}" aria-label="x"><p class="toc-title probe">x</p><ol class="toc-list"><li><a class="toc-part probe" href="#x" aria-current="location">x</a></li><li><a class="toc-part probe" href="#y">y</a></li></ol></nav>`;
    case "to-top":
      return `<div class="${cls}" data-abgin-to-top data-seen="true"><a class="btn probe" href="#x">x</a></div>`;
    case "dock":
      return `<div class="toolbar ${cls}"><button type="button" class="btn dock-item probe" aria-current="true">x<span class="dock-label probe">x</span></button></div>`;
    case "navbar":
    case "file-tabs":
      return `<div class="tabs ${cls}"><div class="tabs-list" role="tablist"><button type="button" class="tab probe" role="tab" aria-selected="true">x<span class="file-tabs-close probe"></span></button></div></div>`;
    case "menubar":
      return `<div class="${cls}" role="menubar"><button type="button" class="btn btn-ghost probe" role="menuitem">x</button></div>`;
    case "toolbar":
      return `<div class="${cls}"><button type="button" class="btn probe">x</button></div>`;
    case "tabs":
      return `<div class="${cls}"><div class="tabs-list probe" role="tablist"><button type="button" class="tab probe" role="tab" aria-selected="true">x</button><button type="button" class="tab probe" role="tab" aria-selected="false">y</button></div></div>`;
    case "calendar":
      // What @abgin/ui/calendar draws: an arrow, a chosen day, and today chosen.
      return `<div class="${cls}"><div class="calendar-header"><span class="calendar-title">x</span><span><button type="button" class="calendar-button btn btn-ghost btn-circle probe" aria-label="x"></button></span></div><div class="calendar-grid" role="grid"><div class="calendar-weeks" role="rowgroup"><div class="calendar-week" role="row"><span role="gridcell" aria-selected="true"><button type="button" class="calendar-day probe">1</button></span><span role="gridcell" aria-selected="true"><button type="button" class="calendar-day probe" aria-current="date">2</button></span></div></div></div></div>`;
    case "chip":
      // On, so that it shows its color.
      return `<label class="${cls}"><input type="checkbox" checked>On</label>`;
    case "indicator":
      // Without a host it has no box of its own, so its size shows in the item.
      return `<span class="${cls}"><span class="indicator-item probe">3</span></span>`;
    case "rating":
      // Two stars of five chosen, so the color shows; the second star is probed for the size.
      return `<fieldset class="${cls}"><legend>x</legend><input type="radio" name="r" aria-label="1"><input class="probe" type="radio" name="r" aria-label="2" checked><input type="radio" name="r" aria-label="3"></fieldset>`;
    case "steps":
      // A done step and the current one, so the color shows; the current step is probed for the size.
      return `<ol class="${cls}"><li>x</li><li class="probe" aria-current="step">y</li><li>z</li></ol>`;
    case "file-input":
      return `<input type="file" class="${cls}" aria-label="x">`;
    case "skeleton":
      return `<div class="${cls}" aria-hidden="true"></div>`;
    case "avatar":
      return `<span class="${cls}" role="img" aria-label="x">AB</span>`;
    case "page-control":
      return `<nav class="${cls}" aria-label="x"><a class="page-control-dot probe" href="#x" aria-current="true" aria-label="1"></a><a class="page-control-dot probe" href="#y" aria-label="2"></a></nav>`;
    case "breadcrumbs":
    case "pagination":
      return `<nav class="${cls}"><ol><li><a href="#x">x</a></li><li class="probe"><a class="probe" href="#x" aria-current="page">y</a></li></ol></nav>`;
    default:
      return `<div class="${cls}">x</div>`;
  }
}

/** What each markup draws: the computed styles of the root, its probes, and their generated boxes, and the root's size. */
async function draw(
  page: import("@playwright/test").Page,
  items: string[],
): Promise<{ look: string; width: number; height: number }[]> {
  return page.evaluate((list) => {
    const PROPS = [
      "color",
      "background-color",
      "background-image",
      "border-top-color",
      "border-bottom-color",
      "border-left-color",
      "border-right-color",
      "border-top-width",
      "outline-color",
      "box-shadow",
      "fill",
      "stroke",
      "width",
      "height",
      "padding-top",
      "padding-left",
      "font-size",
      "font-weight",
      "text-decoration-line",
      "border-top-left-radius",
      "backdrop-filter",
      "opacity",
    ];
    const host = document.getElementById("host") as HTMLElement;
    return list.map((html) => {
      host.innerHTML = html;
      const root = host.firstElementChild as HTMLElement;
      const parts = [root, ...root.querySelectorAll(".probe")];
      const look = parts
        .flatMap((el) =>
          [null, "::before", "::after"].map((pseudo) => {
            const style = getComputedStyle(el, pseudo);
            return PROPS.map((p) => style.getPropertyValue(p)).join(";");
          }),
        )
        // The parts of range, progress, and meter are not computable; their tokens are, resolved by an element of the
        // same class.
        .concat(
          (() => {
            const probe = document.createElement("i");
            probe.className = root.getAttribute("class") ?? "";
            probe.style.cssText =
              "display: block; color: var(--ab-range-color, var(--ab-progress-color, var(--ab-meter-color))); inline-size: var(--ab-range-size, var(--ab-meter-size, 0px))";
            host.append(probe);
            const { color, width } = getComputedStyle(probe);
            probe.remove();
            return [color, width];
          })(),
        )
        .join("/");
      const box = root.getBoundingClientRect();
      return { look, width: box.width, height: box.height };
    });
  }, items);
}

for (const design of ["standard", "glass"] as const)
  for (const theme of ["light", "dark"] as const)
    for (const dir of ["ltr", "rtl"] as const)
      test(`every color, size, and variant works (${design}, ${theme}, ${dir})`, async ({ page }) => {
        // Optional components are not in the bundles: each brings its own stylesheet, and a glass one if it has surfaces.
        const optional = components.filter((c) => c.optional);
        const sheets =
          design === "standard"
            ? [CSS.standard, ...optional.map((c) => `${DIST}/${c.css}`)]
            : [CSS.all, ...optional.flatMap((c) => [`${DIST}/${c.css}`, ...(c.glass ? [`${DIST}/${c.glass}`] : [])])];
        await open(
          page,
          sheets,
          `<style>*, *::before, *::after { transition: none !important; animation: none !important }</style>
           <div data-style="${design}" data-theme="${theme}" dir="${dir}" style="padding: 1rem">
             <div id="host" style="inline-size: 40rem"></div>
           </div>`,
        );
        const problems: string[] = [];
        let checked = 0;
        for (const c of components) {
          const m = c.modifiers;
          const plain = markup(c, c.base);
          const colors = m.color ? ROLES : [];
          const words = [...colors, ...m.size, ...m.variant];
          if (!words.length) continue;
          const [base, ...drawn] = await draw(page, [
            plain,
            ...words.map((w) => markup(c, `${c.base} ${c.base}-${w}`)),
          ]);
          if (!base) continue;
          const of = (word: string): { look: string; width: number; height: number } =>
            drawn[words.indexOf(word)] ?? { look: "", width: 0, height: 0 };

          for (const word of words) {
            checked++;
            const name = `${c.base}-${word}`;
            const same = of(word).look === base.look;
            // md is the default size. The default color looks like no color class in the standard design; glass may
            // tint a named color where the plain component stays clear.
            if (word === "md") {
              if (!same) problems.push(`${name} should look like ${c.base}`);
            } else if (word === c.defaults.color) {
              if (design === "standard" && !same)
                problems.push(`${name} is the default and should look like ${c.base}`);
            } else if (same && !LOOKS_LIKE_DEFAULT.includes(name)) problems.push(`${name} changes nothing`);
          }

          // Eight colors, eight looks.
          const looks = new Map<string, string>();
          for (const role of colors) {
            const other = looks.get(of(role).look);
            if (other) problems.push(`${c.base}-${role} looks like ${c.base}-${other}`);
            looks.set(of(role).look, role);
          }

          // Sizes grow: never smaller than the size before, and xl larger than xs. Hidden overlays have no size to grow.
          if (m.size.length === SIZES.length && base.height > 0) {
            const boxes = SIZES.map((s) => of(s));
            for (let i = 1; i < boxes.length; i++) {
              const [a, b] = [boxes[i - 1], boxes[i]];
              if (a && b && (b.height < a.height - 0.5 || b.width < a.width - 0.5))
                problems.push(`${c.base}-${SIZES[i] ?? ""} is smaller than ${c.base}-${SIZES[i - 1] ?? ""}`);
            }
            const [xs, xl] = [boxes[0], boxes[4]];
            if (xs && xl && xl.height <= xs.height && xl.width <= xs.width)
              problems.push(`${c.base}-xl is not larger than ${c.base}-xs`);
          }
        }
        expect(checked).toBeGreaterThan(200);
        expect(problems).toEqual([]);
      });

test("the hidden attribute hides every component, also one that sets its own display", async ({ page }) => {
  const sheets = components.flatMap((c) =>
    c.optional ? [`${DIST}/${c.css}`, ...(c.glass ? [`${DIST}/${c.glass}`] : [])] : [],
  );
  await open(page, [CSS.all, ...sheets], '<div id="host"></div>');
  const shown = await page.evaluate(
    (list) => {
      const host = document.getElementById("host") as HTMLElement;
      return list
        .filter(([, html]) => {
          host.innerHTML = html;
          const root = host.firstElementChild as Element;
          root.setAttribute("hidden", "");
          return getComputedStyle(root).display !== "none";
        })
        .map(([name]) => name);
    },
    components.map((c) => [c.base, markup(c, c.base)] as const),
  );
  expect(shown).toEqual([]);

  // hidden="until-found" keeps the browser's own way of hiding, so find in page can still open it.
  const found = await page.evaluate(() => {
    const host = document.getElementById("host") as HTMLElement;
    host.innerHTML = '<div class="card" hidden="until-found">x</div>';
    return "onbeforematch" in host ? getComputedStyle(host.firstElementChild as Element).display : "flex";
  });
  expect(found).toBe("flex");
});
