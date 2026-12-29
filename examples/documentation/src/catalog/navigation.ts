import { createScope } from "@abgin/core/lifecycle";
import { carousel } from "@abgin/ui/carousel";
import { dock, DOCK_EVENT, type DockDetail } from "@abgin/ui/dock";
import { dropdown } from "@abgin/ui/dropdown";
import { ICON_GRID_EVENT, iconGrid, type IconGridDetail } from "@abgin/ui/icon-grid";
import { fileTabs } from "@abgin/ui/file-tabs";
import { menubar } from "@abgin/ui/menubar";
import { modal } from "@abgin/ui/modal";
import { pageControl } from "@abgin/ui/page-control";
import { popover } from "@abgin/ui/popover";
import { tabs } from "@abgin/ui/tabs";
import { toTop } from "@abgin/ui/to-top";
import { toolbar } from "@abgin/ui/toolbar";
import { tree } from "@abgin/ui/tree";
import { drawIcons } from "./icons.ts";

const scope = createScope();
const tabSet = document.querySelector<HTMLElement>("#tabs")!;
const commandBar = document.querySelector<HTMLElement>("#toolbar")!;
const openFiles = document.querySelector<HTMLElement>("#file-tabs")!;
const noteMenus = document.querySelector<HTMLElement>("#menubar")!;
const dots = document.querySelector<HTMLElement>("#page-control")!;
const highlights = document.querySelector<HTMLElement>("#carousel")!;
const reviewMenu = document.querySelector<HTMLElement>("#review-menu")!;
const reset = document.querySelector<HTMLDialogElement>("#modal")!;
const status = document.querySelector<HTMLElement>("#review-status")!;

dropdown.mount(document);
popover.mount(document);
modal.mount(document);
tabs.mount(tabSet);
toolbar.mount(commandBar);
fileTabs.mount(openFiles);
menubar.mount(noteMenus);
pageControl.mount(dots);
carousel.mount(highlights);
scope.onDispose(() => dropdown.unmount(document));
scope.onDispose(() => popover.unmount(document));
scope.onDispose(() => modal.unmount(document));
scope.onDispose(() => tabs.unmount(tabSet));
scope.onDispose(() => toolbar.unmount(commandBar));
scope.onDispose(() => fileTabs.unmount(openFiles));
scope.onDispose(() => menubar.unmount(noteMenus));
scope.onDispose(() => pageControl.unmount(dots));
scope.onDispose(() => carousel.unmount(highlights));

// The tree needs no script to open folders; this adds its arrow keys, and shows which file was picked.
const files = document.querySelector<HTMLElement>("#tree")!;
const filesStatus = document.querySelector<HTMLElement>("#tree-status")!;
tree.mount(files);
scope.onDispose(() => tree.unmount(files));
scope.listen(files, "click", (event) => {
  const file = event.target instanceof Element ? event.target.closest<HTMLButtonElement>("button.tree-item") : null;
  if (!file) return;
  for (const other of files.querySelectorAll("button.tree-item[aria-current]")) other.removeAttribute("aria-current");
  file.setAttribute("aria-current", "true");
  const folders = [...files.querySelectorAll("details")]
    .filter((folder) => folder.contains(file))
    .map((folder) => folder.querySelector(":scope > summary")?.textContent ?? "");
  filesStatus.textContent = `Showing ${[...folders, file.textContent].join("/")}`;
});

// Steps need no script; this one only moves aria-current with Back and Next.
const steps = [...document.querySelectorAll<HTMLElement>("#steps > li")];
const stepsStatus = document.querySelector<HTMLElement>("#steps-status")!;
const back = document.querySelector<HTMLButtonElement>("#steps-back")!;
const next = document.querySelector<HTMLButtonElement>("#steps-next")!;
function goTo(index: number): void {
  for (const [i, step] of steps.entries())
    if (i === index) step.setAttribute("aria-current", "step");
    else step.removeAttribute("aria-current");
  back.disabled = index === 0;
  next.disabled = index === steps.length - 1;
  stepsStatus.textContent = `Step ${String(index + 1)} of ${String(steps.length)}: ${steps[index]?.textContent ?? ""}`;
}
const current = (): number => steps.findIndex((step) => step.hasAttribute("aria-current"));
scope.listen(back, "click", () => {
  goTo(Math.max(0, current() - 1));
});
scope.listen(next, "click", () => {
  goTo(Math.min(steps.length - 1, current() + 1));
});

// The button in the release notes comes after a few of them, and moves only their box.
const notes = document.querySelector<HTMLElement>("#to-top")!;
toTop.mount(notes);
scope.onDispose(() => toTop.unmount(notes));

// A folder is open while the page shows what is in it.
const folder = document.querySelector<HTMLElement>("#shelf-folder")!;
const drafts = document.querySelector<HTMLElement>("#shelf-files")!;
folder.addEventListener("click", () => {
  drafts.hidden = !drafts.hidden;
  folder.setAttribute("aria-expanded", String(!drafts.hidden));
});

// The home screen: what changed is saved here, and said in words.
const home = document.querySelector<HTMLElement>("#icon-grid")!;
const homeStatus = document.querySelector<HTMLElement>("#icon-grid-status")!;
iconGrid.mount(home);
scope.onDispose(() => iconGrid.unmount(home));
scope.listen(home, ICON_GRID_EVENT, (event) => {
  const { action, ids, index } = (event as CustomEvent<IconGridDetail>).detail;
  homeStatus.textContent =
    action === "move" ? `${ids.join(", ")} is at place ${index + 1}.` : `${ids.join(", ")} is in a folder.`;
});

// The dock says which app was pressed. Here an app needs a moment to start; then it is in front.
const apps = document.querySelector<HTMLElement>("#dock")!;
const appsStatus = document.querySelector<HTMLElement>("#dock-status")!;
drawIcons();
toolbar.mount(apps);
dock.mount(apps);
scope.onDispose(() => toolbar.unmount(apps));
scope.onDispose(() => dock.unmount(apps));
scope.listen(apps, DOCK_EVENT, (event) => {
  const { app, running, waitUntil } = (event as CustomEvent<DockDetail>).detail;
  const icon = event.target as HTMLElement;
  const front = (): void => {
    for (const other of apps.querySelectorAll("[aria-current]")) other.removeAttribute("aria-current");
    icon.setAttribute("aria-current", "true");
    icon.setAttribute("data-running", "");
    appsStatus.textContent = `${app} is in front.`;
  };
  if (running) front();
  else waitUntil(new Promise((done) => setTimeout(done, 900)).then(front));
});

scope.listen(reviewMenu, "click", (event) => {
  const command = (event.target as Element).closest("[role=menuitem]");
  if (command) status.textContent = `Status: ${command.textContent}`;
});
scope.listen(reset, "close", () => {
  if (reset.returnValue === "reset") status.textContent = "Status: Draft";
  reset.returnValue = "";
});
window.addEventListener(
  "pagehide",
  (event) => {
    if (!event.persisted) scope.dispose();
  },
  { signal: scope.signal },
);
