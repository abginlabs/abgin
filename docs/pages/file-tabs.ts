import type { Page } from "./kit/page.ts";

const tab = (name: string, panel: string, more = "", chosen = false) =>
  `<button type="button" class="tab" role="tab" aria-selected="${String(chosen)}" aria-controls="${panel}" data-sort-id="${name}"${more}>${name}</button>`;
const panel = (id: string, words: string, hidden = true) =>
  `<div class="tabs-panel" role="tabpanel" id="${id}"${hidden ? " hidden" : ""} style="padding: 1rem">${words}</div>`;

export const page: Page = {
  since: "0.8.1",
  title: "File tabs",
  lead: "Tabs of open files. People close them, sort them, and drag one to another pane.",
  tile: {
    also: "closable tabs editor documents browser tabs drag reorder unsaved close",
    html: `<div class="tabs file-tabs tabs-sm"><div class="tabs-list" role="tablist"><span class="tab" role="tab" aria-selected="true">menu.md<span class="file-tabs-close"></span></span><span class="tab" role="tab" aria-selected="false" data-unsaved>prices.csv<span class="file-tabs-close"></span></span></div></div>`,
  },
  sheets: ["file-tabs", "sortable", "split"],
  samples: [
    {
      title: "Basic",
      note: "Close a tab with its cross, or drag it to another place. The dot means that prices.csv isn’t saved.",
      code: `<div class="tabs [[file-tabs]]" style="inline-size: 100%">
  <div class="tabs-list" role="tablist" aria-label="Open files">
    ${tab("menu.md", "file-menu", "", true)}
    ${tab("prices.csv", "file-prices", " [[data-unsaved]]")}
    ${tab("opening.txt", "file-opening")}
  </div>
  ${panel("file-menu", "Lentil soup, flatbread, and the lemon cake.", false)}
  ${panel("file-prices", "Soup 6, bread 3, cake 4.")}
  ${panel("file-opening", "From eight until the bread is gone.")}
</div>`,
    },
    {
      title: "In panes",
      note: "Drag a tab to the other pane, or to an edge of one. A new pane opens there and slides in.",
      wide: true,
      code: `<div class="[[split]] card" style="inline-size: 100%; block-size: 18rem">
  <div class="[[split-pane]]" aria-label="Left" style="--ab-split-min: 8rem">
    <div class="tabs tabs-sm [[file-tabs]]">
      <div class="tabs-list" role="tablist" aria-label="Files on the left" [[data-sort-group="files"]]>
        ${tab("wall.ts", "pane-wall", "", true)}
        ${tab("tiles.ts", "pane-tiles")}
        ${tab("colors.ts", "pane-colors", " data-unsaved")}
      </div>
      ${panel("pane-wall", "Eight rows of twelve tiles.", false)}
      ${panel("pane-tiles", "A star has eight points.")}
      ${panel("pane-colors", "Turquoise beside cobalt.")}
    </div>
  </div>
  <div class="[[split-pane]]" aria-label="Right" style="--ab-split-min: 8rem">
    <div class="tabs tabs-sm [[file-tabs]]">
      <div class="tabs-list" role="tablist" aria-label="Files on the right" [[data-sort-group="files"]]>
        ${tab("notes.md", "pane-notes", "", true)}
      </div>
      ${panel("pane-notes", "The glaze needs another night.", false)}
    </div>
  </div>
</div>`,
    },
    {
      title: "Looks and sizes",
      note: "Everything tabs can wear goes with them.",
      code: `<div class="tabs [[tabs-soft]] file-tabs">
  <div class="tabs-list" role="tablist" aria-label="Orders">
    ${tab("Order 118", "order-118", "", true)}
    ${tab("Order 121", "order-121", " data-unsaved")}
  </div>
  ${panel("order-118", "Two lamps, to be picked up.", false)}
  ${panel("order-121", "One radio, still silent.")}
</div>`,
    },
    {
      title: "Ask before it closes",
      note: "Cancel the event, and take the tab away once people have decided.",
      codeOnly: true,
      code: `document.addEventListener("[[abgin:file-close]]", (event) => {
  const { id, tab } = event.detail;
  if (!tab.hasAttribute("data-unsaved")) return;
  event.preventDefault();
  askToSave(id).then(() => tab.remove());
});`,
    },
    {
      title: "From a button or a menu",
      codeOnly: true,
      code: `import { [[closeTab]], [[splitTab]] } from "@abgin/ui/file-tabs";

closeTab(tab); // as its cross does
splitTab(tab, "end"); // a new pane beside this one: start, end, top or bottom`,
    },
    {
      title: "In React",
      note: "Cancel the events and change your state. The tabs and the panes still glide.",
      codeOnly: true,
      code: `import { useEffect, useRef } from "react";
import { [[fileTabs]] } from "@abgin/ui/file-tabs";

export function Files({ files, open, onOpen, onClose, onSort }) {
  const root = useRef(null);
  useEffect(() => {
    const element = root.current;
    const hear = (act) => (event) => {
      event.preventDefault();
      act(event.detail);
    };
    const events = {
      "abgin:file-close": hear(({ id }) => onClose(id)),
      "abgin:sort": hear(({ id, index }) => onSort(id, index)),
      "abgin:select": ({ detail }) => onOpen(detail.tab.dataset.sortId),
    };
    fileTabs.mount(element);
    for (const name in events) element.addEventListener(name, events[name]);
    return () => {
      for (const name in events) element.removeEventListener(name, events[name]);
      fileTabs.unmount(element);
    };
  }, [onOpen, onClose, onSort]);
  return (
    <div className="tabs file-tabs" ref={root}>
      <div className="tabs-list" role="tablist" aria-label="Open files">
        {files.map(({ id, saved }) => (
          <button key={id} type="button" className="tab" role="tab" data-sort-id={id}
            aria-selected={id === open} data-unsaved={saved ? undefined : ""}>{id}</button>
        ))}
      </div>
    </div>
  );
}`,
    },
  ],
  classes: [["Made by the script", "file-tabs-close"]],
  rows: [
    {
      title: "Settings",
      settings: [
        ["data-sort-id", "On a tab: its name in the events"],
        ["data-unsaved", "On a tab: a dot in the place of the cross"],
        ["data-keep", "On a tab: no cross. On the file tabs: the pane stays when it is empty"],
        ["data-sort-group", "On the list: tabs go to all lists with this name, and to the edges of their panes"],
        ["data-sort-locked", "On a tab: it keeps its place"],
        ["data-label-unsaved", "What a screen reader says of an unsaved tab"],
        ["data-label-place", "What it says after a key moved a tab"],
        ["--ab-file-tabs-close", "The size of the cross with the room around it"],
      ],
    },
    {
      title: "Events",
      settings: [
        ["abgin:file-close", "A tab is about to close"],
        ["abgin:sort", "A tab gets another place, or goes to another list"],
        ["abgin:file-split", "A tab was dropped on the edge of a pane, with its `side`"],
      ],
    },
    {
      title: "Its script",
      text: "`autoInit` finds it. It starts the tabs and the sorting of the list too. To start it yourself:",
      code: `import { fileTabs } from "@abgin/ui/file-tabs";

fileTabs.mount(document.querySelector(".file-tabs"));`,
    },
    {
      title: "Keys",
      settings: [
        ["Arrows, Home, End", "Another tab"],
        ["Delete", "Closes the tab, and the next one has the focus"],
        ["Ctrl Shift and an arrow", "Moves the tab, past the last place into the next pane"],
      ],
    },
    {
      title: "Accessibility",
      points: [
        "The cross is only for the pointer. A screen reader hears that Delete closes the tab.",
        "On a phone, offer closing in a menu of your app as well.",
        "Dragging is never the only way: give people a button for a second pane.",
      ],
    },
    {
      title: "Right-to-left",
      text: "The first tab is on the right, and `start` is the right side of a pane.",
    },
  ],
};
