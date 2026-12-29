// The try page of @abgin/taste. An app takes a taste with one line, `import "@abgin/taste/nowruz"`. This page has a dock
// to choose the taste, so it imports the chosen one; the rest of the dock shows what the settings of `configure()` do.

import { wear, type Worn } from "@abgin/taste";
import { configure } from "@abgin/core/config";
import { createScope } from "@abgin/core/lifecycle";
import { autoInit } from "@abgin/ui/auto";
import { startRefresh, type RefreshDetail } from "@abgin/ui/refresh";
import { createToaster } from "@abgin/ui/toast";
import { drawHugeicons } from "./hugeicons.ts";

// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- the caller knows which element it is.
const byId = <E extends HTMLElement>(id: string): E => document.getElementById(id) as E;
const root = document.documentElement;
const asked = new URLSearchParams(location.search);

const sets = {
  nowruz: () => import("@abgin/taste/nowruz"),
  winter: () => import("@abgin/taste/winter"),
  yalda: () => import("@abgin/taste/yalda"),
  valentine: () => import("@abgin/taste/valentine"),
  midsummer: () => import("@abgin/taste/midsummer"),
  halloween: () => import("@abgin/taste/halloween"),
  orange: () => import("@abgin/taste/orange"),
};
let worn: Worn | null = null;
const set = byId<HTMLSelectElement>("set");
const dress = async (): Promise<void> => {
  worn = wear((await sets[set.value as keyof typeof sets]()).default.taste);
};
if ((asked.get("taste") ?? "") in sets) set.value = asked.get("taste") as string;
set.addEventListener("change", () => void dress());
void dress();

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
  worn?.play();
});
// An effect of its own falls in place of the one the taste brings.
const effects = {
  snow: () => import("@abgin/taste/snow"),
  rain: () => import("@abgin/taste/rain"),
  stars: () => import("@abgin/taste/stars"),
  petals: () => import("@abgin/taste/petals"),
};
let own: Worn | null = null;
const air = byId<HTMLSelectElement>("air");
air.addEventListener("change", () => {
  void (async () => {
    own?.remove();
    own = air.value ? wear((await effects[air.value as keyof typeof effects]()).default.taste) : null;
    worn?.play();
  })();
});
for (const id of ["style", "theme", "shape"] as const) {
  const select = byId<HTMLSelectElement>(id);
  const wanted = asked.get(id);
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
byId("soon").addEventListener("click", () => {
  byId("spring-begins").dataset["countdownTo"] = new Date(Date.now() + 5000).toISOString();
});
const toaster = createToaster(createScope());
byId("thank").addEventListener("click", () => {
  toaster.show({ title: "Thank you", message: "The house reads every answer.", color: "success" });
});
byId("fail").addEventListener("click", () => {
  toaster.show({ title: "Not sent", message: "There is no network. Try again later.", color: "error" });
});
byId("news").addEventListener("click", () => {
  startRefresh(byId("news-list"));
});
byId("news-list").addEventListener("abgin:refresh", (event) => {
  (event as CustomEvent<RefreshDetail>).detail.waitUntil(new Promise((done) => setTimeout(done, 2500)));
});
document.querySelector("form")?.addEventListener("submit", (event) => {
  event.preventDefault();
});

drawHugeicons();
void autoInit(createScope());
