// A frame of the gallery: the component the address names (?component=tabbar&state=…), in the gallery's look, on a
// page of its own, so bars, shells and phone screens lay out the way they would in an application. Development only.

import { createScope } from "@abgin/core/lifecycle";
import { autoInit } from "@abgin/ui/auto";
import { centerAsked, watchCenter } from "./center-preview.ts";
import { focalAsked, watchFocal } from "./focal.ts";
import { applyLook, components, loadEngine, lookFrom, markup, specimenCss } from "./gallery-shared.ts";

const query = new URLSearchParams(location.search);
const look = lookFrom(location.search);
const component = components.find((c) => c.name === query.get("component"));
const stage = document.getElementById("stage");
if (!component || !stage) throw new Error("the frame needs ?component= and #stage");

applyLook(document.documentElement, look, look.theme === "dark" ? "dark" : "light");
const own = new CSSStyleSheet();
own.replaceSync(specimenCss(component));
document.adoptedStyleSheets = [...document.adoptedStyleSheets, own];
stage.append(markup(component, { state: query.get("state") ?? "", open: query.has("open") }));

if (focalAsked()) watchFocal(stage, "#stage");
if (centerAsked()) watchCenter(stage);

const scope = createScope();
scope.listen(stage, "submit", (event) => {
  event.preventDefault();
});
// The pack's own motion that needs no light (the gallery hands the light on).
void loadEngine(look.design).then((engine) => {
  engine?.watch?.(document);
});
void autoInit(scope).ready.then(() => {
  document.documentElement.dataset["ready"] = "true";
});
