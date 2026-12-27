import type { Scope } from "@abgin/core/lifecycle";
import type { Site } from "./kit/page.ts";

/** The website in the samples: a small tea shop with one layout for a phone, one for a tablet and one for a computer. */
const shop = (dark: boolean) => `<!doctype html><html lang="en" style="color-scheme:${dark ? "dark" : "light"}">
<head><meta name="viewport" content="width=device-width"><title>Leaf and Cup</title><style>
*{box-sizing:border-box}
body{margin:0;font:16px/1.5 system-ui,sans-serif;background:light-dark(oklch(98% .012 150),oklch(20% .02 160));color:light-dark(oklch(26% .04 160),oklch(94% .02 150))}
header{position:sticky;top:0;z-index:1;display:flex;align-items:center;justify-content:space-between;padding:14px 20px;background:inherit}
body>header{background:light-dark(oklch(98% .012 150),oklch(20% .02 160))}
header b{font-size:20px;letter-spacing:-.02em}
nav{display:none;gap:28px}
i{display:block}
.menu{width:24px;height:14px;border-block:2px solid}
.hero{display:grid;gap:24px;padding:20px}
h1{margin:0;font-size:44px;line-height:1.05;letter-spacing:-.035em;text-wrap:balance}
p{margin:0}
.hero p{font-size:18px;max-width:42ch}
button{justify-self:start;padding:13px 24px;border:0;border-radius:99px;font:600 16px system-ui,sans-serif;background:oklch(48% .11 155);color:oklch(99% .01 150)}
.picture{position:relative;min-height:300px;border-radius:28px;overflow:hidden;background:radial-gradient(circle at 70% 20%,oklch(93% .1 110),transparent 45%),linear-gradient(160deg,oklch(78% .11 150),oklch(45% .1 165))}
.cup{position:absolute;left:50%;bottom:-46px;width:220px;height:200px;margin-left:-110px;border-radius:20px 20px 110px 110px;background:linear-gradient(100deg,oklch(99% .01 100),oklch(86% .03 100));box-shadow:0 30px 60px oklch(25% .06 165/.4)}
.cup::before{content:"";position:absolute;inset:-17px 0 auto;height:34px;border-radius:50%;background:oklch(62% .13 80);border:7px solid oklch(97% .01 100)}
.teas{display:grid;gap:14px;padding:20px}
.tea{display:grid;grid-template-columns:72px 1fr auto;gap:16px;align-items:center;padding:12px;border-radius:20px;background:light-dark(oklch(100% 0 0),oklch(26% .025 160))}
.tea i{height:72px;border-radius:14px}
h2{margin:0;font-size:18px}
@media(min-width:700px){nav{display:flex}.menu{display:none}header{padding:20px 40px}.hero{grid-template-columns:1fr 1fr;padding:24px 40px;gap:20px 40px}.hero>*{grid-column:1}h1{font-size:60px;align-self:end}button{align-self:start}.hero .picture{grid-area:1/2/4;min-height:460px}.teas{grid-template-columns:1fr 1fr;padding:20px 40px 40px}}
@media(min-width:1100px){header,.hero,.teas{padding-inline:72px}h1{font-size:80px}.teas{grid-template-columns:repeat(4,1fr)}.tea{grid-template-columns:1fr auto}.tea i{grid-column:1/-1;height:120px}.hero .picture{min-height:440px}}
</style></head><body><header><b>Leaf and Cup</b><nav><span>Teas</span><span>Cups</span><span>Visit us</span></nav><i class="menu"></i></header>
<section class="hero"><h1>Tea picked this spring</h1><p>Small gardens, whole leaves, and a box at your door two days after you order.</p><button type="button">Choose a tea</button><div class="picture"><i class="cup"></i></div></section>
<section class="teas">${[
  ["Mountain green", "Fresh and light", 12, "75% .13 140"],
  ["Evening black", "Dark and full", 10, "60% .13 55"],
  ["Chamomile", "Soft, no caffeine", 9, "82% .13 90"],
  ["Rose petals", "For a slow Sunday", 14, "68% .14 20"],
]
  .map(
    ([name, taste, price, color]) =>
      `<div class="tea"><i style="background:oklch(${color ?? ""})"></i><div><h2>${name ?? ""}</h2><p>${taste ?? ""}</p></div><b>€${price ?? ""}</b></div>`,
  )
  .join("")}</section></body></html>`;

/** Puts the shop into the frames, in the light of the page, and lets the first sample change with its settings. */
export function start(page: HTMLElement, scope: Scope, site: Site) {
  const frames = page.querySelectorAll<HTMLIFrameElement>("iframe[data-shop]");
  let dark: boolean | undefined;
  const fill = () => {
    if (dark === site.isDark()) return;
    dark = site.isDark();
    for (const frame of frames) {
      frame.srcdoc = shop(dark);
      frame.parentElement?.style.setProperty("--ab-mockup-page", dark ? "oklch(20% 0.02 160)" : "oklch(98% 0.012 150)");
    }
  };
  fill();
  site.onLook(scope, fill);

  const form = page.querySelector<HTMLFormElement>("#mockup-settings");
  const device = page.querySelector<HTMLElement>("#mockup-try");
  if (!form || !device) return;
  const sample = form.closest("section");
  const code = sample?.querySelector("pre code");
  const copy = sample?.querySelector<HTMLElement>("[data-docs-copy]");
  const bar = device.querySelector<HTMLElement>(".mockup-bar");
  const draw = () => {
    const data = new FormData(form);
    const value = (name: string) => {
      const entry = data.get(name);
      return typeof entry === "string" ? entry : "";
    };
    const kind = value("kind");
    const framed = kind.startsWith("mockup-window") || kind.startsWith("mockup-browser");
    // What a device doesn't have can't be chosen for it.
    const off = (name: string, isOff: boolean) => {
      for (const input of form.querySelectorAll<HTMLInputElement>(`[name="${name}"]`)) input.disabled = isOff;
    };
    off("turned", framed || kind === "mockup-laptop");
    off("bare", framed);
    off("made", framed || value("bare") !== "");
    const names = ["mockup", kind, ...["turned", "bare", "made"].map((name) => value(name))];
    const shown = new FormData(form);
    const allowed = names.filter((name, index) => name && (index < 2 || [...shown.values()].includes(name)));
    device.className = allowed.join(" ");
    device.style.setProperty("--ab-mockup-size", `${value("size")}%`);
    if (bar) {
      bar.hidden = !framed;
      bar.innerHTML = kind.startsWith("mockup-browser")
        ? '<span class="mockup-address">leaf.example</span>'
        : '<span class="mockup-title">Leaf and Cup</span>';
    }
    if (!code) return;
    const chosen = document.createElement("b");
    chosen.textContent = device.className;
    const size = document.createElement("b");
    size.textContent = `--ab-mockup-size: ${value("size")}%`;
    code.replaceChildren(
      '<div class="',
      chosen,
      '" style="',
      size,
      '">\n',
      framed && bar ? `  <div class="mockup-bar">${bar.innerHTML}</div>\n` : "",
      '  <iframe class="mockup-screen" src="/shop" title="The shop"></iframe>\n</div>',
    );
    if (copy) copy.dataset["docsCopy"] = code.textContent;
  };
  scope.listen(form, "input", draw);
  scope.listen(form, "submit", (event) => {
    event.preventDefault();
  });
  draw();
}
