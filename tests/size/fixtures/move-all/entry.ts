// Every part of @abgin/move with everything it exports, and its three stylesheets.
import { moveArea } from "@abgin/move";
import * as arrange from "@abgin/move/arrange";
import * as drop from "@abgin/move/drop";
import * as history from "@abgin/move/history";
import * as layout from "@abgin/move/layout";
import * as menu from "@abgin/move/menu";
import * as resize from "@abgin/move/resize";
import * as snap from "@abgin/move/snap";
import * as snapLayouts from "@abgin/move/snap-layouts";
import * as window from "@abgin/move/window";

const area = document.querySelector<HTMLElement>(".move-area");
if (area) moveArea.mount(area);
Object.assign(globalThis, { arrange, drop, history, layout, menu, resize, snap, snapLayouts, window });
