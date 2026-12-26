// The try page of @abgin/taste. The app takes a taste with one line, the import below; everything else here is the dock,
// which shows what the settings of `configure()` do.

import nowruz from "@abgin/taste/nowruz";
import { configure } from "@abgin/core/config";
import { createScope } from "@abgin/core/lifecycle";
import { autoInit } from "@abgin/ui/auto";
import { drawHugeicons } from "./hugeicons.ts";

// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- the caller knows which element it is.
const byId = <E extends HTMLElement>(id: string): E => document.getElementById(id) as E;
const root = document.documentElement;

for (const [id, setting] of [
  ["taste", "taste"],
  ["template", "tasteTemplate"],
  ["effect", "tasteEffect"],
] as const) {
  const input = byId<HTMLInputElement>(id);
  input.addEventListener("change", () => {
    configure({ [setting]: input.checked ? null : "off" });
  });
}
byId("play").addEventListener("click", () => {
  nowruz.play();
});
for (const id of ["style", "theme", "shape"] as const) {
  const select = byId<HTMLSelectElement>(id);
  const wanted = new URLSearchParams(location.search).get(id);
  if (wanted) root.setAttribute(`data-${id}`, wanted);
  select.value = root.getAttribute(`data-${id}`) ?? select.value;
  select.addEventListener("change", () => {
    configure({ [id]: select.value });
  });
}

const warm = byId<HTMLInputElement>("warm");
warm.addEventListener("input", () => {
  byId("degrees").textContent = `${warm.value} °C`;
});
document.querySelector("form")?.addEventListener("submit", (event) => {
  event.preventDefault();
});

drawHugeicons();
void autoInit(createScope());
