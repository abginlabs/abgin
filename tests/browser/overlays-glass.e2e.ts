// Phase 11 and the glass engine: text on the new surfaces, which of them the engine draws, tabs and panels it moves, and that
// opening and closing leaves no layer, no frame, and no attribute.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open } from "./helpers.ts";
import { glassPage } from "./glass-helpers.ts";
import { still } from "./overlay-helpers.ts";

const ROLES = ["primary", "secondary", "accent", "neutral", "info", "success", "warning", "error"];
const TABS = (list = "", cls = "tabs-soft"): string => `<div class="tabs ${cls}" id="tabs">
  <div class="tabs-list" ${list} role="tablist" aria-label="x" id="list"><button type="button" class="tab" role="tab" id="t1" aria-controls="p1" aria-selected="true">Profile</button><button type="button" class="tab" role="tab" id="t2" aria-controls="p2" aria-selected="false">Security settings</button><button type="button" class="tab" role="tab" id="t3" aria-controls="p3" aria-selected="false">Billing</button></div>
  <div id="p1" role="tabpanel" class="tabs-panel">1</div><div id="p2" role="tabpanel" hidden class="tabs-panel">2</div><div id="p3" role="tabpanel" hidden class="tabs-panel">3</div></div>`;
const NAVBAR = (
  cls = "",
): string => `<nav class="navbar ${cls}" aria-label="Main" id="navbar"><a class="navbar-brand" href="#x" id="brand">Abgin</a>
  <ul class="navbar-items"><li><a class="navbar-link" href="#x" aria-current="page">Docs</a></li><li><a class="navbar-link" href="#x">Blog</a></li></ul>
  <div class="navbar-end"><button type="button" class="btn btn-ghost" id="login">Log in</button><button type="button" class="btn btn-primary" id="signup">Sign up</button></div></nav>`;
const TOOLBAR = (
  attributes = "",
): string => `<div class="toolbar" role="toolbar" aria-label="Tools" id="toolbar" ${attributes}>
  <button type="button" class="btn" id="a">Bold</button><button type="button" class="btn" id="b">Italic</button><button type="button" class="btn" id="c">Under</button></div>`;
const MENU = `<ul class="menu"><li><a class="menu-item" href="#a" aria-current="page">One</a></li><li><button type="button" class="menu-item">Two</button></li><li role="separator"></li><li><button type="button" class="menu-item">Three</button></li></ul>`;
const ITEMS = `<h3>Title</h3><p>Text <a class="link" href="#x">link</a></p><p class="field-hint">Hint</p><p class="field-error">Error</p>
  ${ROLES.map((r) => `<a class="link link-${r}" href="#x">${r}</a> <button type="button" class="btn btn-sm btn-outline btn-${r}">${r}</button> <button type="button" class="btn btn-sm btn-ghost btn-${r}">${r}</button> <button type="button" class="btn btn-sm btn-${r}">${r}</button>`).join(" ")}`;

test.describe("text on glass, without the engine", () => {
  for (const theme of ["light", "dark"])
    test(`every kind of text of bars and overlays has 4.5:1 over black and over white (${theme})`, async ({ page }) => {
      // Pure glass (D-132) has no fill floor for text: the shade behind the letters keeps them at 4.5:1, which
      // clear-letters.e2e.ts measures on real letters.
      for (const preset of ["regular", "frosted"]) {
        await open(
          page,
          [CSS.all],
          `${still}<div data-theme="${theme}" data-style="glass" data-material="${preset}" id="root">
            ${NAVBAR()}${TOOLBAR()}${TABS()}
            <div class="dropdown-menu">${MENU}</div><div class="popover">${ITEMS}</div><span class="tooltip">Tooltip</span>
            <div class="modal-box"><h2 class="modal-title">Title</h2>${ITEMS}</div><div class="drawer" style="position: static">${ITEMS}${MENU}</div>
            ${["", "info", "success", "warning", "error"].map((c) => `<div class="toast${c ? ` toast-${c}` : ""}"><div class="toast-body"><strong>Title</strong><p>Text</p></div><button type="button" class="btn btn-outline btn-sm">Undo</button><button type="button" class="btn btn-ghost btn-sm">x</button></div>`).join("")}</div>`,
        );
        const result = await page.evaluate(() => {
          const root = document.getElementById("root")!;
          const out: { what: string; ratio: number; translucent: boolean }[] = [];
          const surfaces =
            ".navbar, .toolbar, .tabs-list, .dropdown-menu, .popover, .tooltip, .modal-box, .drawer, .toast";
          const rgba = (c: string): number[] => [...window.probe.rgba(c)];
          const add = (el: Element, color: string, own: string[], what: string): void => {
            const layers = own.map(rgba);
            for (let n: Element | null = el; n && n !== root; n = n.parentElement)
              layers.push(rgba(getComputedStyle(n).backgroundColor));
            const alpha = 1 - layers.reduce((rest, c) => rest * (1 - (c[3] ?? 0)), 1);
            const ratios = [0, 255].map((v) => {
              let bg = [v, v, v];
              for (const c of [...layers].reverse())
                bg = [0, 1, 2].map((i) => (c[i] ?? 0) * (c[3] ?? 0) + (bg[i] ?? 0) * (1 - (c[3] ?? 0)));
              return window.probe.ratio(rgba(color), bg);
            });
            out.push({ what, ratio: Math.min(...ratios), translucent: alpha < 0.999 });
          };
          for (const el of root.querySelectorAll(`:is(${surfaces}), :is(${surfaces}) *`)) {
            const style = getComputedStyle(el);
            const mark = getComputedStyle(el, "::before");
            const name = `${el.closest(surfaces)?.className ?? ""} ${el.localName}.${el.className}`;
            if (el.matches(".toast") && mark.content !== "none" && mark.content !== "normal")
              add(el, mark.color, [], `${name} mark`);
            if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim())) continue;
            const selected = el.matches(".tab[aria-selected=true]");
            add(el, style.color, selected ? [mark.backgroundColor] : [], name);
          }
          return out;
        });
        expect(result.length).toBeGreaterThan(100);
        expect(
          result.filter((t) => t.ratio < 4.5),
          preset,
        ).toEqual([]);
        // The frosted preset is opaque where any kind of text has to be legible.
        expect(result.some((t) => t.translucent)).toBe(preset !== "frosted");
      }
    });

  test("the material is a blur on bars and overlays, none inside a surface, and no more than the standard one without it", async ({
    page,
  }) => {
    const markup = `${NAVBAR()}${TOOLBAR()}<div class="popover" id="popover">x ${TOOLBAR().replaceAll('id="', 'id="in-')}</div>
      <div class="card" data-surface="overlay" id="card"><div class="popover" id="nested">x</div><div class="toolbar" id="bar-in">x</div></div>`;
    await open(page, [CSS.all], `${still}<div data-style="glass">${markup}</div>`);
    const read = (): Promise<Record<string, string>> =>
      page.evaluate(() =>
        Object.fromEntries(
          ["navbar", "toolbar", "popover", "in-toolbar", "in-a", "a", "login", "card", "nested", "bar-in"].map((id) => {
            const s = getComputedStyle(document.getElementById(id)!);
            const alpha = window.probe.rgba(s.backgroundColor)[3];
            return [
              id,
              `${s.backdropFilter === "none" ? "-" : "blur"} ${alpha === 0 ? "clear" : alpha === 1 ? "opaque" : "fill"}`,
            ];
          }),
        ),
      );
    expect(await read()).toMatchObject({
      navbar: "blur fill",
      toolbar: "blur fill",
      popover: "blur fill",
      card: "blur fill",
      "in-toolbar": "- clear",
      "in-a": "- clear",
      a: "- clear",
      login: "- clear",
      // An overlay that is not in the top layer of its own: opaque instead of glass on glass.
      nested: "- opaque",
      "bar-in": "- clear",
    });
    await open(page, [CSS.all], `${still}<div data-style="glass" data-transparency="reduced">${markup}</div>`);
    const reduced = await read();
    for (const id of ["navbar", "toolbar", "popover", "nested"]) expect(reduced[id], id).toBe("- opaque");
    await open(page, [CSS.all], `${still}<div>${markup}</div>`);
    const standard = await read();
    for (const id of ["navbar", "toolbar", "popover", "nested", "in-toolbar", "bar-in"])
      expect(standard[id], id).toBe("- opaque");
  });
});

/** A page with a picture as its declared backdrop; `fixed` for what is in the top layer. */
const stage = (content: string, { fixed = false, attributes = "" } = {}): string => `
  <img id="src" data-backdrop-source alt="" style="position: ${fixed ? "fixed" : "absolute"}; inset: 0; width: 1000px; height: 1400px; object-fit: cover">
  <div id="region" data-style="glass" ${attributes} style="position: relative; inline-size: 800px; padding: 16px; display: grid; gap: 12px; justify-items: start">${content}</div>`;

/** What the page keeps while a test drives it. */
async function start(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 1100 });
  await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { componentMotion } = await import("@abgin/glass/components");
    const { createScope } = await import("@abgin/core/lifecycle");
    const { tabs } = await import("@abgin/ui/tabs");
    const { dropdown } = await import("@abgin/ui/dropdown");
    const { popover } = await import("@abgin/ui/popover");
    (document.getElementById("src") as HTMLImageElement).src = await h.image("blue", "red", 1000, 1400);
    const { descriptor } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    const scope = createScope();
    componentMotion(() => controller, scope);
    dropdown.mount(document);
    popover.mount(document);
    const list = document.getElementById("tabs");
    if (list) tabs.mount(list);
    Object.assign(window, {
      glass: controller,
      end: () => {
        controller.stop();
        scope.dispose();
        dropdown.unmount(document);
        popover.unmount(document);
        if (list) tabs.unmount(list);
      },
    });
  });
}
const info = (page: Page, id: string): Promise<string> =>
  page.evaluate((id) => {
    const i = (window as unknown as { glass: import("@abgin/glass").GlassController }).glass.inspect(
      document.getElementById(id)!,
    );
    return i ? `${i.role} ${i.path}${i.path === "css" ? ` ${i.pathReason}` : ""}` : "none";
  }, id);
const layers = (page: Page): Promise<number> =>
  page.evaluate(() => document.querySelectorAll("[data-abgin-layer]").length);

test.describe("surfaces", () => {
  test("bars are drawn over what they share their scroll with; what is in them, and in the top layer over it, keeps its CSS", async ({
    page,
  }) => {
    await glassPage(
      page,
      stage(`${NAVBAR()}${TOOLBAR()}${TABS()}
        <button type="button" class="btn" popovertarget="pop" id="open">Open</button><div class="popover" popover id="pop">Text</div>
        <dialog class="modal" id="modal"><div class="modal-box" id="box">Text</div></dialog>`),
    );
    await start(page);
    await expect.poll(() => info(page, "navbar"), { timeout: 8000 }).toBe("bar layer");
    await expect.poll(() => info(page, "toolbar")).toBe("bar layer");
    // A tab list without anything to scroll is drawn, too, and its mark is on it.
    await expect.poll(() => info(page, "list")).toBe("bar layer");
    for (const id of ["login", "signup", "a", "b"]) expect(await info(page, id), id).toMatch(/^control css/);
    expect(await info(page, "open")).toBe("control layer");
    const before = await layers(page);
    await page.locator("#open").click();
    await expect.poll(() => info(page, "pop")).toBe("overlay css scroll-independent");
    await page.keyboard.press("Escape");
    await page.evaluate(() => {
      (document.getElementById("modal") as HTMLDialogElement).showModal();
    });
    await expect.poll(() => info(page, "box")).toMatch(/^overlay css/);
    await page.keyboard.press("Escape");
    await expect.poll(() => layers(page)).toBe(before);
    expect(
      await page.evaluate(
        async () => (await import("glass-harness")).counts().contexts.filter((c) => c.includes("webgl2")).length,
      ),
    ).toBe(1);
    await page.evaluate(() => {
      (window as unknown as { end: () => void }).end();
    });
    expect(await layers(page)).toBe(0);
    expect(await page.locator("[data-abgin-fits], [data-abgin-motion], [data-abgin-shared]").count()).toBe(0);
    expect(await page.evaluate(async () => (await import("glass-harness")).counts().observers)).toEqual({
      MutationObserver: 0,
      IntersectionObserver: 0,
      ResizeObserver: 0,
    });
  });

  test("what is drawn stays drawn behind a modal dialog, also when the page is measured again, and goes with its source", async ({
    page,
  }) => {
    await glassPage(
      page,
      stage(`${NAVBAR()}${TOOLBAR('data-surface="container" data-glass-group="tools"')}
        <dialog class="modal" id="modal"><div class="modal-box" id="box">Text</div></dialog>`),
    );
    await start(page);
    const all = async (): Promise<string[]> => [
      await info(page, "navbar"),
      await info(page, "a"),
      await info(page, "c"),
    ];
    const drawn = ["bar layer", "control group", "control group"];
    await expect.poll(all, { timeout: 8000 }).toEqual(drawn);
    const seen = await page.evaluate(async () => {
      const h = await import("glass-harness");
      const { glass } = window as unknown as { glass: import("@abgin/glass").GlassController };
      const navbar = document.getElementById("navbar")!;
      const paths = new Set<string>();
      (document.getElementById("modal") as HTMLDialogElement).showModal();
      for (let i = 0; i < 20; i++) {
        await h.frame();
        paths.add(glass.inspect(navbar)?.path ?? "none");
      }
      return [...paths];
    });
    expect(seen).toEqual(["layer"]);
    expect(await all()).toEqual(drawn);
    // The layout changes behind the dialog: measured again, still over its source.
    await page.evaluate(() => {
      document.getElementById("navbar")!.style.inlineSize = "520px";
    });
    await page.waitForTimeout(300);
    expect(await all()).toEqual(drawn);
    expect(
      await page.evaluate(() => {
        const host = document.getElementById("navbar")!.getBoundingClientRect();
        const layer = document.querySelector("#navbar > [data-abgin-layer]")!.getBoundingClientRect();
        return Math.abs(layer.left + layer.width / 2 - host.left - host.width / 2);
      }),
    ).toBeLessThan(2);
    // Out of the picture: no longer over it.
    await page.evaluate(() => {
      document.getElementById("toolbar")!.style.marginInlineStart = "1050px";
    });
    await expect.poll(() => info(page, "c")).toMatch(/^control css/);
    // The source goes: nothing is left to draw.
    await page.evaluate(() => {
      document.getElementById("src")!.remove();
    });
    await expect.poll(() => info(page, "navbar")).toMatch(/^bar css/);
    await page.keyboard.press("Escape");
    await expect.poll(() => layers(page)).toBe(0);
  });

  test("a sticky bar keeps its CSS material: it does not move with the picture", async ({ page }) => {
    await glassPage(page, `${stage(NAVBAR("navbar-sticky"))}<div style="block-size: 3000px"></div>`);
    await start(page);
    await expect.poll(() => info(page, "navbar"), { timeout: 8000 }).toMatch(/^bar css/);
    expect(await page.locator("#navbar").evaluate((el) => getComputedStyle(el).backdropFilter)).toContain("blur");
  });

  test("a toolbar that is a glass group merges its buttons, and a tab list with data-surface=container gives its material to the mark", async ({
    page,
  }) => {
    await glassPage(
      page,
      stage(`${TOOLBAR('data-surface="container" data-glass-group="tools"')}${TABS('data-surface="container"')}`),
    );
    await start(page);
    for (const id of ["a", "b", "c"]) await expect.poll(() => info(page, id), { timeout: 8000 }).toBe("control group");
    expect(await info(page, "toolbar")).toMatch(/^container css/);
    expect(await info(page, "list")).toMatch(/^container css/);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const mark = document.querySelector(".tabs-indicator")!;
          const i = (window as unknown as { glass: import("@abgin/glass").GlassController }).glass.inspect(mark);
          return `${i?.role ?? ""} ${i?.path ?? ""}`;
        }),
      )
      .toBe("control layer");
    // The roving keyboard and the selection know nothing of it.
    await page.locator("#t2").click();
    await expect(page.locator("#p2")).toBeVisible();
  });

  test("the layer moves no content: boxes inside drawn bars, panels, cards, and lists stay where they are", async ({
    page,
  }) => {
    const markup = `${NAVBAR()}${TOOLBAR()}${TABS()}
      <div class="popover" data-surface="overlay" id="panel"><p>First</p><p>Last</p></div>
      <article class="card" data-surface="overlay" id="card"><img class="card-media" alt="" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='40'/%3E"><div class="card-body"><p>Text</p></div></article>
      <div class="dropdown-menu" id="menu">${MENU}</div>`;
    const boxes = (): Promise<string[]> =>
      page.evaluate(() =>
        [...document.querySelectorAll("#region *")]
          .filter((el) => !el.closest("[data-abgin-layer], [hidden]"))
          .map((el) => {
            const r = el.getBoundingClientRect();
            return `${el.localName}.${el.className} ${[r.left, r.top, r.width, r.height].map((v) => v.toFixed(1)).join(" ")}`;
          }),
      );
    await glassPage(page, stage(markup));
    await page.evaluate(async () => {
      const { tabs } = await import("@abgin/ui/tabs");
      tabs.mount(document.getElementById("tabs")!);
    });
    const before = await boxes();
    await start(page);
    for (const id of ["navbar", "panel", "card", "menu", "list"])
      await expect.poll(() => info(page, id), { timeout: 8000 }).toMatch(/layer$/);
    expect(await boxes()).toEqual(before);
  });
});

test.describe("motion the engine drives", () => {
  for (const dir of ["ltr", "rtl"])
    test(`the mark of the tabs moves from the previous to the selected tab on the GPU and rests there (${dir})`, async ({
      page,
    }) => {
      await glassPage(
        page,
        stage(TABS('data-surface="container"'), { attributes: `data-glass-motion="snappy" dir="${dir}"` }),
      );
      await start(page);
      const result = await page.evaluate(async () => {
        const h = await import("glass-harness");
        const { glass } = window as unknown as { glass: import("@abgin/glass").GlassController };
        const mark = document.querySelector(".tabs-indicator")!;
        await h.waitFor(() => glass.inspect(mark)?.path === "layer", 8000);
        await new Promise((r) => setTimeout(r, 300));
        const from = document.getElementById("t1")!.getBoundingClientRect();
        const to = document.getElementById("t3")!.getBoundingClientRect();
        document.getElementById("t3")!.click();
        const path: number[] = [];
        const kinds = new Set<string>();
        for (let i = 0; i < 40; i++) {
          await h.frame();
          path.push(mark.getBoundingClientRect().left);
          kinds.add(glass.inspect(mark)?.path ?? "none");
        }
        await h.waitFor(() => !glass.motion.inspect(mark)?.moving, 4000);
        await new Promise((r) => setTimeout(r, 400));
        const before = glass.stats();
        await new Promise((r) => setTimeout(r, 500));
        const after = glass.stats();
        const end = mark.getBoundingClientRect();
        return {
          from: from.left,
          to: to.left,
          first: path[0] ?? 0,
          between: path.filter((x) => Math.abs(x - from.left) > 4 && Math.abs(x - to.left) > 4).length,
          end: Math.abs(end.left - to.left) + Math.abs(end.width - to.width),
          kinds: [...kinds],
          frames: after.framesRequested - before.framesRequested,
          selected: document.querySelector('[aria-selected="true"]')?.id,
        };
      });
      const label = JSON.stringify(result);
      // It starts near where it was, whatever the first frame shows, and is seen on its way.
      expect(Math.abs(result.first - result.from), label).toBeLessThan(Math.abs(result.to - result.from) * 0.6);
      expect(result.between, label).toBeGreaterThan(2);
      expect(result.end, label).toBeLessThan(1.5);
      expect(result.kinds, label).toEqual(["layer"]);
      expect(result.frames, label).toBe(0);
      expect(result.selected).toBe("t3");
    });

  test("with reduced motion, without the engine, and for tabs that are gone, the mark is at its place at once", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await glassPage(page, stage(TABS('data-surface="container"'), { attributes: 'data-glass-motion="snappy"' }));
    await start(page);
    const gap = (): Promise<number> =>
      page.evaluate(() => {
        const mark = document.querySelector(".tabs-indicator")!.getBoundingClientRect();
        const tab = document.querySelector('[aria-selected="true"]')!.getBoundingClientRect();
        return Math.abs(mark.left - tab.left) + Math.abs(mark.width - tab.width);
      });
    await page.waitForTimeout(500);
    await page.evaluate(() => {
      document.getElementById("t3")!.click();
    });
    await page.evaluate(() => new Promise(requestAnimationFrame));
    expect(await gap()).toBeLessThan(1.5);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.evaluate(() => {
      document.getElementById("t3")!.remove();
    });
    await expect.poll(gap).toBeLessThan(1.5);
    await page.evaluate(() => {
      (window as unknown as { glass: { stop(): void } }).glass.stop();
      document.getElementById("t1")!.click();
    });
    await expect.poll(gap).toBeLessThan(1.5);
  });

  const PANEL = `<div class="dropdown"><button type="button" class="btn" popovertarget="m" id="open">Menu</button>
      <div class="dropdown-menu" id="m" popover data-glass-morph="rect" style="--ab-glass-morph-width: 80px; --ab-glass-morph-height: 40px; --ab-glass-morph-align: start top">${MENU}</div></div>
    <button type="button" class="btn" popovertarget="long" id="open2" style="justify-self: end">Long</button>
    <div class="popover" id="long" popover data-glass-morph="rect" style="max-block-size: 120px">${"<p>Text</p>".repeat(12)}</div>`;

  test("a panel over a fixed picture grows out of its origin shape with its content, and leaves nothing when it closes", async ({
    page,
  }) => {
    await glassPage(page, stage(PANEL, { fixed: true, attributes: 'data-glass-motion="smooth"' }));
    await start(page);
    const result = await page.evaluate(async () => {
      const h = await import("glass-harness");
      const { glass } = window as unknown as { glass: import("@abgin/glass").GlassController };
      const panel = document.getElementById("m")!;
      const open = document.getElementById("open")!;
      // The backend starts with the first surface it draws.
      open.click();
      await h.waitFor(() => glass.inspect(panel)?.path === "layer", 8000);
      await new Promise((r) => setTimeout(r, 400));
      panel.hidePopover();
      await h.waitFor(() => !panel.querySelector("[data-abgin-layer]"), 4000);
      open.click();
      const seen: { path: string; morph: number; content: number }[] = [];
      for (let i = 0; i < 70; i++) {
        await h.frame();
        seen.push({
          path: glass.inspect(panel)?.path ?? "none",
          morph: glass.inspect(panel)?.shape.morph ?? -1,
          content: Number(getComputedStyle(panel.querySelector(".menu")!).opacity),
        });
      }
      await h.waitFor(() => !glass.motion.inspect(panel)?.moving, 4000);
      await new Promise((r) => setTimeout(r, 300));
      const before = glass.stats().framesRequested;
      await new Promise((r) => setTimeout(r, 400));
      const rest = {
        frames: glass.stats().framesRequested - before,
        morph: glass.inspect(panel)?.shape.morph,
        content: getComputedStyle(panel.querySelector(".menu")!).opacity,
        style: panel.style.transitionProperty,
        scrolls: panel.scrollHeight > panel.clientHeight + 2 && getComputedStyle(panel).overflowY !== "clip",
        fits: panel.hasAttribute("data-abgin-fits"),
      };
      panel.hidePopover();
      await h.waitFor(() => !panel.querySelector("[data-abgin-layer]"), 4000);
      await new Promise((r) => setTimeout(r, 300));
      const closed = {
        layers: panel.querySelectorAll("[data-abgin-layer]").length,
        fits: panel.hasAttribute("data-abgin-fits"),
        morph: glass.motion.inspect(panel)?.morph ?? null,
      };
      return { seen, rest, closed };
    });
    const drawn = result.seen.filter((s) => s.path === "layer");
    const label = JSON.stringify(result.seen.slice(0, 20));
    expect(drawn.length, label).toBeGreaterThan(20);
    expect(drawn[0]?.morph, label).toBeLessThan(0.5);
    expect(drawn.at(-1)?.morph, label).toBeGreaterThan(0.98);
    // Content is seen when most of its surface is there.
    for (const s of drawn) if (s.morph < 0.35) expect(s.content, label).toBeLessThan(0.5);
    expect(result.rest).toEqual({ frames: 0, morph: 1, content: "1", style: "", scrolls: false, fits: true });
    expect(result.closed).toMatchObject({ layers: 0, fits: false });
  });

  test("a panel with more than it can show keeps its CSS material and scrolls", async ({ page }) => {
    await glassPage(page, stage(PANEL, { fixed: true }));
    await start(page);
    await page.locator("#open2").click();
    await expect.poll(() => info(page, "long"), { timeout: 8000 }).toBe("overlay css surface-scrolls");
    expect(
      await page.locator("#long").evaluate((el) => {
        el.scrollTop = 60;
        return el.scrollTop;
      }),
    ).toBe(60);
    await page.keyboard.press("Escape");
    // Now it fits: the same panel is drawn. And with more content it is not any more.
    await page.evaluate(() => {
      document.getElementById("long")!.replaceChildren(document.createElement("hr"));
    });
    await page.locator("#open2").click();
    await expect.poll(() => info(page, "long"), { timeout: 8000 }).toBe("overlay layer");
    await page.evaluate(() => {
      document.getElementById("long")!.insertAdjacentHTML("beforeend", "<p>Text</p>".repeat(12));
    });
    await expect.poll(() => info(page, "long")).toBe("overlay css surface-scrolls");
    expect(await page.locator("#long[data-abgin-fits]").count()).toBe(0);
  });

  test("opening, closing, replacing, and removing panels many times leaves no layer, no attribute, and no frame", async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await glassPage(page, stage(PANEL, { fixed: true, attributes: 'data-glass-motion="snappy"' }));
    await start(page);
    await expect.poll(() => info(page, "open"), { timeout: 8000 }).toBe("control css scroll-independent");
    const base = await layers(page);
    expect(base).toBe(0);
    for (let i = 0; i < 6; i++) {
      await page.evaluate(
        (wait) => {
          document.getElementById("open")!.click();
          return new Promise((r) => setTimeout(r, wait));
        },
        20 + i * 60,
      );
      await page.evaluate(() => {
        document.getElementById("m")!.hidePopover();
      });
    }
    await expect.poll(() => layers(page)).toBe(base);
    // Nothing inline but what the page wrote.
    await expect.poll(() => page.evaluate(() => document.getElementById("m")!.style.transitionProperty)).toBe("");
    // Removed in the middle of its expansion, and another one in its place.
    for (let i = 0; i < 3; i++) {
      await page.evaluate(async () => {
        const h = await import("glass-harness");
        document.getElementById("open")!.click();
        await h.frames(6);
        const old = document.getElementById("m")!;
        const copy = old.cloneNode(true) as HTMLElement;
        for (const layer of copy.querySelectorAll("[data-abgin-layer]")) layer.remove();
        old.replaceWith(copy);
      });
    }
    await expect.poll(() => layers(page)).toBe(base);
    const frames = await page.evaluate(async () => {
      const { glass } = window as unknown as { glass: import("@abgin/glass").GlassController };
      await new Promise((r) => setTimeout(r, 600));
      const before = glass.stats().framesRequested;
      await new Promise((r) => setTimeout(r, 500));
      return glass.stats().framesRequested - before;
    });
    expect(frames).toBe(0);
    await page.evaluate(() => {
      (window as unknown as { end: () => void }).end();
    });
    expect(await layers(page)).toBe(0);
    expect(errors).toEqual([]);
  });

  test("design changes while a panel is open: the material goes, the panel stays", async ({ page }) => {
    await glassPage(page, stage(PANEL, { fixed: true }));
    await start(page);
    await page.locator("#open").click();
    await expect.poll(() => info(page, "m"), { timeout: 8000 }).toBe("overlay layer");
    await page.evaluate(() => {
      document.getElementById("region")!.dataset["style"] = "standard";
    });
    await expect.poll(() => layers(page)).toBe(0);
    expect(await page.locator("#m").evaluate((el) => el.matches(":popover-open"))).toBe(true);
    expect(await page.locator("#m").evaluate((el) => window.probe.rgba(getComputedStyle(el).backgroundColor)[3])).toBe(
      1,
    );
    await page.evaluate(() => {
      document.getElementById("region")!.dataset["style"] = "glass";
    });
    await expect.poll(() => info(page, "m")).toBe("overlay layer");
  });
});
