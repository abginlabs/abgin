// Core components page. The component registry of `@abgin/css` decides what can be chosen; the preview shows real
// components with their behaviors, and the glass loader draws them when the glass appearance asks for it. Public API only. The
// page itself always has the standard appearance. `?software` accepts software WebGL renderers (CI).

import { configure, type Direction } from "@abgin/core/config";
import { createScope } from "@abgin/core/lifecycle";
import registry from "@abgin/css/components.json" with { type: "json" };
import surfaces from "@abgin/css/surfaces.json" with { type: "json" };
import type { SurfaceManifest } from "@abgin/glass";
import { componentMotion } from "@abgin/glass/components";
import { createGlassLoader } from "@abgin/glass/loader";
import { createWebGLDescriptor } from "@abgin/glass/webgl";
import { autoInit } from "@abgin/ui/auto";
import { mountClipboard } from "@abgin/ui/clipboard";
import { createToaster, type ToastColor, type Toaster } from "@abgin/ui/toast";
import { NOTES, PLACEMENTS, ROLES, specimen, STATES, type Choice, type Component } from "./component-specimens.ts";

const scope = createScope();
const find = (id: string): HTMLElement => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`missing #${id}`);
  return element;
};
const components = registry.components as readonly Component[];
const loader = createGlassLoader({
  surfaces: (surfaces as SurfaceManifest).surfaces,
  backends: [createWebGLDescriptor({ allowSoftware: new URLSearchParams(location.search).has("software") })],
});

componentMotion(() => loader.controller, scope);

const form = find("controls") as HTMLFormElement;
const picker = find("component") as HTMLSelectElement;
const preview = find("preview");
const gallery = find("gallery");

function value(name: string): string {
  const entry = new FormData(form).get(name);
  return typeof entry === "string" ? entry : "";
}

function options(select: HTMLSelectElement, values: readonly string[], none: string): void {
  const before = select.value;
  select.replaceChildren(...[none, ...values].map((v, i) => new Option(v, i ? v : "")));
  select.value = values.includes(before) ? before : "";
}

const current = (): Component => {
  const found = components.find((c) => c.name === picker.value) ?? components[0];
  if (!found) throw new Error("the registry is empty");
  return found;
};

/** Shows the controls of the families the component has, and only those. */
function families(c: Component): void {
  const m = c.modifiers;
  const sets: Readonly<Record<string, readonly string[]>> = {
    color: m.color ? ROLES : [],
    variant: m.variant,
    size: m.size,
    shape: m.shape,
    state: STATES[c.name] ?? [],
    placement: PLACEMENTS[c.name] ?? [],
  };
  for (const [family, values] of Object.entries(sets)) {
    options(find(family) as HTMLSelectElement, values, family === "size" ? "md (default)" : "Default");
    form.querySelector<HTMLElement>(`[data-family="${family}"]`)?.toggleAttribute("hidden", values.length === 0);
  }
  find("extras").replaceChildren(
    ...[...m.layout, ...m.own].map((word) => {
      const label = document.createElement("label");
      label.className = "field field-inline field-sm";
      const input = Object.assign(document.createElement("input"), { type: "checkbox", name: "extra", value: word });
      input.className = "checkbox checkbox-sm";
      const text = Object.assign(document.createElement("span"), {
        className: "field-label",
        textContent: `${c.base}-${word}`,
      });
      label.append(input, text);
      return label;
    }),
  );
}

const choice = (): Choice => ({
  color: value("color"),
  variant: value("variant"),
  size: value("size"),
  shape: value("shape"),
  state: value("state"),
  placement: value("placement"),
  extras: new FormData(form).getAll("extra").filter((e): e is string => typeof e === "string"),
});

/** The states that are no attributes. */
function applyState(root: HTMLElement): void {
  for (const input of root.querySelectorAll<HTMLInputElement>("input[type=checkbox]"))
    input.indeterminate = value("state") === "indeterminate";
}

function drawGallery(c: Component): void {
  const m = c.modifiers;
  const rows: [string, string[]][] = [];
  const size = value("size");
  const variants = ["", ...m.variant];
  let n = 0;
  const item = (over: Choice, label = ""): string => specimen(c, { size, ...over }, `g${String(n++)}`, label);
  if (m.color)
    for (const variant of variants)
      rows.push([variant || "solid", ["", ...ROLES].map((color) => item({ variant, color }, color ? "" : "Default"))]);
  else if (m.variant.length)
    rows.push(["variants", variants.map((variant) => item({ variant }, variant || "Default"))]);
  if (m.size.length) rows.push(["sizes", m.size.map((s) => item({ size: s }, s))]);
  if (m.shape.length) rows.push(["shapes", m.shape.map((shape) => item({ shape }, shape))]);
  if (STATES[c.name]?.length) rows.push(["states", (STATES[c.name] ?? []).map((state) => item({ state }, state))]);
  const extras = [...m.layout, ...m.own];
  if (extras.length) rows.push(["more", extras.map((word) => item({ extras: [word] }, word))]);
  if (!rows.length) rows.push(["default", [item({})]]);
  const photo = (find("photo") as HTMLImageElement).cloneNode() as HTMLImageElement;
  photo.removeAttribute("id");
  gallery.replaceChildren(
    photo,
    ...rows.map(([title, items]) => {
      const row = document.createElement("div");
      row.className = `gallery-row gallery-${c.name}`;
      row.dataset["row"] = title;
      const heading = Object.assign(document.createElement("h3"), { textContent: title });
      row.append(heading);
      row.insertAdjacentHTML("beforeend", items.map((html) => `<div class="cell">${html}</div>`).join(""));
      return row;
    }),
  );
  for (const input of gallery.querySelectorAll<HTMLInputElement>(".gallery-checkbox input"))
    input.indeterminate = input.closest("label")?.textContent.includes("indeterminate") ?? false;
}

function draw(): void {
  const c = current();
  const markup = specimen(c, choice());
  const root = find("specimen");
  root.className = `specimen specimen-${c.name}`;
  root.innerHTML = markup;
  applyState(root);
  find("markup").textContent = markup;
  find("copied").textContent = "";
  const script = c.module ? ` JavaScript: ${c.javascript} (${c.module}).` : "";
  find("notes").textContent = `${c.native}. ${NOTES[c.name] ?? ""}${script}`;
  find("try").hidden = c.name !== "toast";
  drawGallery(c);
  describe();
}

function configurePreview(): void {
  const appearance = value("appearance");
  for (const region of [preview, gallery]) {
    configure(
      {
        appearance: appearance === "standard" ? "standard" : "glass",
        quality:
          appearance === "lite"
            ? "lite"
            : value("quality") === "auto"
              ? null
              : (value("quality") as "balanced" | "ultra"),
        theme: value("theme"),
        direction: value("direction") as Direction,
        material: value("material"),
      },
      { root: region },
    );
    region.classList.toggle("plain", !(find("backdrop") as HTMLInputElement).checked);
  }
}

let lastEvent = "none";
for (const type of ["toggle", "close", "abgin:select", "focusin"])
  scope.listen(
    document,
    type,
    (event) => {
      const target = event.target as HTMLElement;
      if (type !== "focusin")
        lastEvent = `${type} ${"newState" in event ? String(event.newState) : ""} ${target.id || target.className}`;
      describe();
    },
    true,
  );

let toaster: { readonly placement: string; readonly toaster: Toaster } | null = null;
scope.listen(find("toast"), "click", () => {
  const placement = value("placement") || "block-end end";
  if (toaster?.placement !== placement) {
    toaster?.toaster.clear();
    // Inside the preview, so that it has the configuration of the preview.
    toaster = { placement, toaster: createToaster(scope, { placement, container: preview }) };
  }
  const color = value("color");
  toaster.toaster.show({
    message: "The draft is saved.",
    ...(value("state") === "title" ? { title: "Draft" } : {}),
    ...(value("state") === "action" ? { action: { label: "Undo", onClick: () => undefined } } : {}),
    ...(["info", "success", "warning", "error"].includes(color) ? { color: color as ToastColor } : {}),
  });
});

/** The state of the engine and the path of every surface in the preview. */
function describe(): void {
  const controller = loader.controller;
  const c = current();
  const rows: [string, string][] = [
    ["Surface", c.surfaces.map((s) => `${s.role}${s.layer === false ? " (CSS only)" : ""}`).join(", ") || "none"],
    ["Loader", loader.state],
    ["Backend", controller ? `${controller.stats().backend.name} (${controller.stats().backend.state})` : "not loaded"],
    ["Layers on the page", String(document.querySelectorAll("[data-abgin-layer]").length)],
  ];
  // Focus and what is open, for trying keyboards.
  const focus = document.activeElement;
  rows.push(
    [
      "Focus",
      focus ? `${focus.localName}${focus.id ? `#${focus.id}` : ""} ${focus.getAttribute("role") ?? ""}`.trim() : "none",
    ],
    [
      "Open",
      [...document.querySelectorAll(":popover-open, dialog[open]")].map((el) => el.id || el.className).join(", ") ||
        "nothing",
    ],
    ["Last event", lastEvent],
  );
  for (const el of find("specimen").querySelectorAll<HTMLElement>("*")) {
    const info = controller?.inspect(el);
    if (info) rows.push([el.className, `${info.role}: ${info.path} (${info.pathReason})`]);
  }
  const body = find("engine");
  const text = JSON.stringify(rows);
  if (body.dataset["rows"] === text) return;
  body.dataset["rows"] = text;
  body.replaceChildren(
    ...rows.map(([name, state]) => {
      const row = document.createElement("tr");
      const head = Object.assign(document.createElement("th"), { scope: "row", textContent: name });
      const cell = Object.assign(document.createElement("td"), { textContent: state });
      row.append(head, cell);
      return row;
    }),
  );
}

options(picker, [], "");
picker.replaceChildren(...components.map((c) => new Option(c.name, c.name)));
const wanted = location.hash.slice(1);
picker.value = components.some((c) => c.name === wanted) ? wanted : "button";
families(current());

scope.listen(form, "change", (event) => {
  if (event.target === picker) {
    families(current());
    history.replaceState(null, "", `#${picker.value}`);
  }
  configurePreview();
  draw();
});
scope.listen(form, "submit", (event) => {
  event.preventDefault();
});
mountClipboard(document, scope);

/** A picture that is drawn here, so the page needs no file. */
async function photo(): Promise<string> {
  const canvas = Object.assign(document.createElement("canvas"), { width: 1200, height: 600 });
  const x = canvas.getContext("2d");
  if (!x) return "";
  const gradient = x.createLinearGradient(0, 0, 1200, 600);
  gradient.addColorStop(0, "oklch(82% 0.11 70)");
  gradient.addColorStop(0.5, "oklch(62% 0.14 250)");
  gradient.addColorStop(1, "oklch(45% 0.13 330)");
  x.fillStyle = gradient;
  x.fillRect(0, 0, 1200, 600);
  x.fillStyle = "rgb(255 255 255 / 0.4)";
  for (let i = 0; i < 1200; i += 48) x.fillRect(i, 0, 4, 600);
  x.beginPath();
  x.arc(880, 200, 130, 0, Math.PI * 2);
  x.fill();
  return new Promise((done) => {
    canvas.toBlob((blob) => {
      done(blob ? URL.createObjectURL(blob) : "");
    });
  });
}

void (async () => {
  const image = find("photo") as HTMLImageElement;
  image.src = await photo();
  await image.decode().catch(() => {});
  configurePreview();
  draw();
  // Behaviors are loaded for what the page shows, when it shows it; the page is ready with those of the first preview.
  await autoInit(scope).ready;
  setInterval(describe, 500);
  document.documentElement.dataset["ready"] = "true";
})();
