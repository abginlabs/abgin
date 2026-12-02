// Phase 04 optical correctness of the WebGL 2 backend against the CPU reference (packages/glass/src/optics.ts,
// the same math as the fragment shader). Method as Phase 01 E1: the `displacement` output encodes the sample
// offset as color, the `backdrop` output renders refraction without tint or lighting, and both are compared per
// pixel with the reference. Thresholds: maximum displacement error below 1 px (and within the 8-bit encoding
// step), mean channel error at most 2/255. Sources are generated in the page, so results are deterministic.

import { expect, test, type Page } from "@playwright/test";
import { glassPage } from "./glass-helpers.ts";

/** A 400 x 240 source drawn at natural size, and a 180 x 96 glass control with 24 px corners over it. */
const STAGE = (width = 400, start = 100, extra = "") => `
  <div id="wrap">
    <div id="stage" style="position: relative; width: ${width}px; height: 240px; margin: 20px; --ab-optics-blur: 0px; ${extra}">
      <img id="src" data-backdrop-source alt="" style="position: absolute; left: 0; top: 0; width: ${width}px; height: 240px; object-fit: none; object-position: 0 0">
      <div id="region" data-appearance="glass" style="position: absolute; inset-inline-start: ${start}px; top: 60px">
        <button type="button" class="btn" id="s1" style="width: 180px; height: 96px; border-radius: 24px; padding: 0"></button>
      </div>
    </div>
  </div>`;

function pageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => {
    errors.push(error.message);
  });
  return errors;
}

for (const dpr of [1, 2]) {
  test.describe(`device pixel ratio ${dpr}`, () => {
    test.use({ deviceScaleFactor: dpr });

    test("optical reference: the encoded displacement equals the CPU reference", async ({ page }) => {
      const errors = pageErrors(page);
      await glassPage(page, STAGE());
      const r = await page.evaluate(async () => {
        const h = await import("glass-harness");
        const { startGlass } = await import("@abgin/glass");
        const { readOptics, readRadii } = await import("glass-internal/optics");
        const img = document.getElementById("src") as HTMLImageElement;
        const surface = document.getElementById("s1")!;
        img.src = await h.image("rgb(90, 90, 90)", "rgb(200, 200, 200)", 400, 240);
        await img.decode();
        const { descriptor, state } = await h.webgl({ output: "displacement" });
        const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
        await h.waitFor(() => controller.inspect(surface)?.path === "layer" && state.regions.length > 0, 5000);
        await h.frames(2);
        const style = getComputedStyle(surface);
        const rect = surface.getBoundingClientRect();
        const region = h.lastRegion(state, surface)!;
        const result = await h.opticalError(surface, img, {
          mode: "displacement",
          dpr: devicePixelRatio,
          radii: readRadii(style, rect.width, rect.height),
          optics: readOptics(style),
          region,
          visible: { x: 0, y: 0, width: 400, height: 240 },
        });
        const box = img.getBoundingClientRect();
        const regionOk = h.sameRegion(region, {
          x: rect.left - box.left,
          y: rect.top - box.top,
          width: rect.width,
          height: rect.height,
        });
        const layer = h.layerPixels(surface);
        controller.stop();
        return { result, regionOk, layer: layer && [layer.width, layer.height], dpr: devicePixelRatio };
      });
      test.info().annotations.push({ type: "optical-displacement", description: JSON.stringify(r) });
      expect(r.dpr).toBe(dpr);
      expect(r.layer).toEqual([180 * dpr, 96 * dpr]);
      expect(r.regionOk).toBe(true);
      expect(r.result.pixels).toBeGreaterThan(1000);
      // Measurable refraction at the rim, bounded by max-shift.
      expect(r.result.maxDisplacement).toBeGreaterThan(3 * dpr);
      expect(r.result.maxDisplacementError).toBeLessThan(1);
      expect(r.result.maxDisplacementError).toBeLessThanOrEqual(r.result.encodingStep);
      expect(r.result.outsideNotTransparent).toBe(0);
      expect(r.result.insideNotOpaque).toBe(0);
      expect(errors).toEqual([]);
    });
  });
}

test("optical reference: refracted backdrop over grids, lines, text, color boundaries, stripes, and gradients", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(page, STAGE());
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { readOptics, readRadii } = await import("glass-internal/optics");
    const img = document.getElementById("src") as HTMLImageElement;
    const surface = document.getElementById("s1")!;
    const draw = async (paint: (x: OffscreenCanvasRenderingContext2D) => void) => {
      const c = new OffscreenCanvas(400, 240);
      const x = c.getContext("2d")!;
      x.fillStyle = "#fff";
      x.fillRect(0, 0, 400, 240);
      paint(x);
      return URL.createObjectURL(await c.convertToBlob({ type: "image/png" }));
    };
    const patterns: Record<string, (x: OffscreenCanvasRenderingContext2D) => void> = {
      grid: (x) => {
        x.fillStyle = "#000";
        for (let i = 0; i < 400; i += 12) x.fillRect(i, 0, 1, 240);
        for (let j = 0; j < 240; j += 12) x.fillRect(0, j, 400, 1);
      },
      lines: (x) => {
        x.strokeStyle = "#000";
        x.lineWidth = 2;
        for (let i = -240; i < 400; i += 20) {
          x.beginPath();
          x.moveTo(i, 0);
          x.lineTo(i + 240, 240);
          x.stroke();
        }
      },
      text: (x) => {
        x.fillStyle = "#111";
        x.font = "bold 22px sans-serif";
        for (let j = 24; j < 240; j += 26) x.fillText("Abgin glass 0123456789 Refraction", 4, j);
      },
      boundaries: (x) => {
        x.fillStyle = "rgb(220, 30, 30)";
        x.fillRect(0, 0, 200, 120);
        x.fillStyle = "rgb(30, 160, 60)";
        x.fillRect(200, 0, 200, 120);
        x.fillStyle = "rgb(40, 60, 220)";
        x.fillRect(0, 120, 200, 120);
        x.fillStyle = "rgb(240, 200, 20)";
        x.fillRect(200, 120, 200, 120);
      },
      stripes: (x) => {
        x.fillStyle = "#000";
        for (let i = 0; i < 400; i += 4) x.fillRect(i, 0, 2, 120);
        for (let j = 120; j < 240; j += 2) x.fillRect(0, j, 400, 1);
      },
      gradients: (x) => {
        const g = x.createLinearGradient(0, 0, 400, 0);
        g.addColorStop(0, "#000");
        g.addColorStop(1, "#fff");
        x.fillStyle = g;
        x.fillRect(0, 0, 400, 120);
        const rg = x.createRadialGradient(200, 180, 10, 200, 180, 200);
        rg.addColorStop(0, "rgb(255, 80, 0)");
        rg.addColorStop(0.5, "rgb(0, 160, 255)");
        rg.addColorStop(1, "rgb(120, 0, 160)");
        x.fillStyle = rg;
        x.fillRect(0, 120, 400, 120);
      },
    };
    const { descriptor, state } = await h.webgl({ output: "backdrop" });
    img.src = await draw(patterns["grid"]!);
    await img.decode();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    const results: Record<string, unknown> = {};
    for (const [name, paint] of Object.entries(patterns)) {
      const before = controller.sources()[0]?.version ?? -1;
      if (name !== "grid") img.src = await draw(paint);
      await h.waitFor(() => {
        const source = controller.sources()[0];
        const last = h.lastRegion(state, surface);
        return (
          controller.inspect(surface)?.path === "layer" &&
          source?.state === "ready" &&
          (name === "grid" || source.version > before) &&
          last?.version === source.version
        );
      }, 5000);
      await h.frames(1);
      const style = getComputedStyle(surface);
      const rect = surface.getBoundingClientRect();
      results[name] = await h.opticalError(surface, img, {
        mode: "backdrop",
        dpr: devicePixelRatio,
        radii: readRadii(style, rect.width, rect.height),
        optics: readOptics(style),
        region: h.lastRegion(state, surface)!,
        visible: { x: 0, y: 0, width: 400, height: 240 },
      });
    }
    const textures = state.backend?.stats().textures;
    controller.stop();
    return { results, textures };
  });
  test.info().annotations.push({ type: "optical-backdrop", description: JSON.stringify(r.results) });
  for (const [name, result] of Object.entries(r.results) as [string, import("glass-harness").OpticalError][]) {
    expect(result.pixels, name).toBeGreaterThan(10000);
    expect(result.meanError, name).toBeLessThanOrEqual(2);
    expect(result.maxDisplacement, name).toBeGreaterThan(3);
    expect(result.outsideNotTransparent, name).toBe(0);
    expect(result.insideNotOpaque, name).toBe(0);
    expect(result.maxEdgeAlphaError, name).toBeLessThanOrEqual(1);
  }
  expect(r.textures).toBe(1);
  expect(errors).toEqual([]);
});

test("optical reference: moving content in a canvas source follows every invalidation", async ({ page }) => {
  const errors = pageErrors(page);
  await glassPage(
    page,
    STAGE().replace(
      '<img id="src" data-backdrop-source alt="" style="position: absolute; left: 0; top: 0; width: 400px; height: 240px; object-fit: none; object-position: 0 0">',
      '<canvas id="src" data-backdrop-source width="400" height="240" style="position: absolute; left: 0; top: 0; width: 400px; height: 240px"></canvas>',
    ),
  );
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { readOptics, readRadii } = await import("glass-internal/optics");
    const canvas = document.getElementById("src") as HTMLCanvasElement;
    const surface = document.getElementById("s1")!;
    const paint = (offset: number) => {
      const x = canvas.getContext("2d")!;
      x.fillStyle = "#fff";
      x.fillRect(0, 0, 400, 240);
      x.fillStyle = "rgb(20, 20, 120)";
      for (let i = -12; i < 400; i += 12) x.fillRect(i + offset, 0, 5, 240);
    };
    paint(0);
    const { descriptor, state } = await h.webgl({ output: "backdrop" });
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    await h.waitFor(() => controller.inspect(surface)?.path === "layer" && state.regions.length > 0, 5000);
    const style = getComputedStyle(surface);
    const rect = surface.getBoundingClientRect();
    const settings = {
      mode: "backdrop" as const,
      dpr: devicePixelRatio,
      radii: readRadii(style, rect.width, rect.height),
      optics: readOptics(style),
      region: h.lastRegion(state, surface)!,
      visible: { x: 0, y: 0, width: 400, height: 240 },
    };
    const frames = [];
    for (let step = 0; step < 6; step++) {
      paint(step * 2);
      // Drawing cannot be observed; invalidateSource() redraws the dependent layers in the same task.
      controller.invalidateSource(canvas);
      frames.push(await h.opticalError(surface, canvas, settings));
      await h.frame();
    }
    const uploads = state.backend?.stats().uploads;
    controller.stop();
    return { frames, uploads };
  });
  test.info().annotations.push({ type: "optical-moving", description: JSON.stringify(r) });
  for (const [i, f] of r.frames.entries()) {
    expect(f.meanError, `frame ${i}`).toBeLessThanOrEqual(2);
    expect(f.pixels, `frame ${i}`).toBeGreaterThan(10000);
  }
  expect(r.uploads).toBeGreaterThanOrEqual(6);
  expect(errors).toEqual([]);
});

test("source coordinates: the identity mapping is exact, RTL mirrors the region, and refraction moves samples as the reference predicts", async ({
  page,
}) => {
  const errors = pageErrors(page);
  // A 256 x 240 source whose red channel is x and green channel is y.
  await glassPage(page, STAGE(256, 30, "--ab-optics-ior: 1; --ab-optics-lens: 0"));
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { displacement, readOptics, readRadii, roundedRectField } = await import("glass-internal/optics");
    const img = document.getElementById("src") as HTMLImageElement;
    const stage = document.getElementById("stage")!;
    const surface = document.getElementById("s1")!;
    const c = new OffscreenCanvas(256, 240);
    const x = c.getContext("2d")!;
    const data = x.createImageData(256, 240);
    for (let j = 0; j < 240; j++) for (let i = 0; i < 256; i++) data.data.set([i, j, 0, 255], (j * 256 + i) * 4);
    x.putImageData(data, 0, 0);
    img.src = URL.createObjectURL(await c.convertToBlob({ type: "image/png" }));
    await img.decode();
    const { descriptor, state } = await h.webgl({ output: "backdrop" });
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    const measure = async (refract: boolean) => {
      await h.waitFor(() => controller.inspect(surface)?.path === "layer" && state.regions.length > 0, 5000);
      await h.frames(2);
      const layer = h.layerPixels(surface)!;
      const style = getComputedStyle(surface);
      const rect = surface.getBoundingClientRect();
      const box = img.getBoundingClientRect();
      const region = { x: rect.left - box.left, y: rect.top - box.top, width: rect.width, height: rect.height };
      const radii = readRadii(style, rect.width, rect.height);
      const o = readOptics(style);
      let max = 0;
      let n = 0;
      for (let j = 0; j < layer.height; j++) {
        for (let i = 0; i < layer.width; i++) {
          if (roundedRectField(i + 0.5, j + 0.5, layer.width, layer.height, radii).d > -0.5) continue;
          const k = (j * layer.width + i) * 4;
          const [dx, dy] = refract ? displacement(i + 0.5, j + 0.5, layer.width, layer.height, radii, o) : [0, 0];
          // The decoded value is the interpolated texel coordinate: sample position minus half a texel.
          const ex = Math.min(255, Math.max(0, region.x + i + 0.5 + dx - 0.5));
          const ey = Math.min(239, Math.max(0, region.y + j + 0.5 + dy - 0.5));
          max = Math.max(max, Math.abs(layer.data[k]! - ex), Math.abs(layer.data[k + 1]! - ey));
          n++;
        }
      }
      return {
        region,
        captured: h.lastRegion(state, surface),
        maxError: max,
        pixels: n,
        first: [layer.data[0], layer.data[1]],
      };
    };
    const ltr = await measure(false);
    stage.dir = "rtl";
    state.regions.length = 0;
    const rtl = await measure(false);
    stage.dir = "ltr";
    stage.style.removeProperty("--ab-optics-ior");
    stage.style.removeProperty("--ab-optics-lens");
    state.regions.length = 0;
    const refracted = await measure(true);
    controller.stop();
    return { ltr, rtl, refracted };
  });
  test.info().annotations.push({ type: "source-coordinates", description: JSON.stringify(r) });
  expect(r.ltr.region).toEqual({ x: 30, y: 60, width: 180, height: 96 });
  expect(r.rtl.region).toEqual({ x: 46, y: 60, width: 180, height: 96 });
  for (const s of [r.ltr, r.rtl, r.refracted]) {
    expect(s.pixels).toBeGreaterThan(10000);
    expect(r.ltr.captured).not.toBeNull();
  }
  // Identity: exact texel values (no displacement).
  expect(r.ltr.maxError).toBe(0);
  expect(r.rtl.maxError).toBe(0);
  // Refraction: interpolated coordinates within one 8-bit level of the reference.
  expect(r.refracted.maxError).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

test("optical parameters change the rendered output, and restoring them restores it exactly", async ({ page }) => {
  const errors = pageErrors(page);
  // Backdrop adaptation (Phase 05, D-75) is switched off here so each optical parameter is measured alone, as in
  // Phase 04; adaptivity has its own tests (glass-material.e2e.ts).
  await glassPage(page, STAGE(400, 100, "--ab-optics-blur: 6px; --ab-material-adaptivity: 0"));
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const img = document.getElementById("src") as HTMLImageElement;
    const region = document.getElementById("region")!;
    const surface = document.getElementById("s1")!;
    const c = new OffscreenCanvas(400, 240);
    const x = c.getContext("2d")!;
    const g = x.createLinearGradient(0, 0, 400, 240);
    g.addColorStop(0, "rgb(40, 90, 200)");
    g.addColorStop(0.5, "rgb(230, 140, 40)");
    g.addColorStop(1, "rgb(30, 160, 90)");
    x.fillStyle = g;
    x.fillRect(0, 0, 400, 240);
    x.fillStyle = "#fff";
    for (let i = 0; i < 400; i += 16) x.fillRect(i, 0, 3, 240);
    img.src = URL.createObjectURL(await c.convertToBlob({ type: "image/png" }));
    await img.decode();
    const { descriptor, state } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    const snapshot = async () => {
      const renders = state.backend?.renders ?? 0;
      await h
        .waitFor(() => controller.inspect(surface)?.path === "layer" && (state.backend?.renders ?? 0) > renders, 4000)
        .catch(() => {});
      await h.frames(2);
      return h.layerPixels(surface)!.data.slice();
    };
    await h.waitFor(() => controller.inspect(surface)?.path === "layer", 5000);
    await h.frames(3);
    const base = h.layerPixels(surface)!.data.slice();
    const changed = (a: Uint8ClampedArray, b: Uint8ClampedArray) => {
      let n = 0;
      for (let i = 0; i < a.length; i += 4)
        if (Math.max(Math.abs(a[i]! - b[i]!), Math.abs(a[i + 1]! - b[i + 1]!), Math.abs(a[i + 2]! - b[i + 2]!)) > 4)
          n++;
      return n / (a.length / 4);
    };
    const out: Record<string, { changed: number; restored: number }> = {};
    const cases: [string, string][] = [
      ["--ab-optics-ior", "1.9"],
      ["--ab-optics-bevel", "34px"],
      ["--ab-optics-thickness", "30px"],
      ["--ab-optics-lens", "0.8"],
      ["--ab-optics-blur", "20px"],
      ["--ab-optics-specular", "0"],
      ["--ab-optics-rim-light", "1"],
      ["--ab-optics-light-angle", "135deg"],
      ["--ab-optics-tint", "0"],
      ["--ab-optics-max-shift", "4px"],
    ];
    for (const [name, value] of cases) {
      region.style.setProperty(name, value);
      const after = await snapshot();
      region.style.removeProperty(name);
      const back = await snapshot();
      out[name] = { changed: changed(base, after), restored: changed(base, back) };
    }
    // Quality: ultra adds taps and dispersion through the same shader.
    region.dataset["quality"] = "ultra";
    const ultra = await snapshot();
    region.dataset["quality"] = "balanced";
    const balanced = await snapshot();
    out["data-quality=ultra"] = { changed: changed(base, ultra), restored: changed(base, balanced) };
    controller.stop();
    return out;
  });
  test.info().annotations.push({ type: "optical-parameters", description: JSON.stringify(r) });
  for (const [name, v] of Object.entries(r)) {
    expect(v.changed, name).toBeGreaterThan(0.01);
    expect(v.restored, name).toBe(0);
  }
  expect(errors).toEqual([]);
});

test("legibility: interior pixels keep 4.5:1 against the label in light and dark themes over bright, dark, and high-contrast backdrops", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(
    page,
    STAGE(400, 30, "--ab-optics-blur: 6px").replace(
      '<button type="button" class="btn" id="s1" style="width: 180px; height: 96px; border-radius: 24px; padding: 0"></button>',
      '<button type="button" class="btn" id="s1" style="width: 150px; height: 80px">Label</button> <button type="button" class="btn btn-primary" id="s2" style="width: 150px; height: 80px">Primary</button>',
    ),
  );
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { contrast, luminance, readOptics, readRadii, roundedRectField } = await import("glass-internal/optics");
    const img = document.getElementById("src") as HTMLImageElement;
    const wrap = document.getElementById("wrap")!;
    const surfaces = [document.getElementById("s1")!, document.getElementById("s2")!];
    const backdrop = async (paint: (x: OffscreenCanvasRenderingContext2D) => void) => {
      const c = new OffscreenCanvas(400, 240);
      const x = c.getContext("2d")!;
      paint(x);
      return URL.createObjectURL(await c.convertToBlob({ type: "image/png" }));
    };
    const backdrops: Record<string, string> = {
      white: await backdrop((x) => {
        x.fillStyle = "#fff";
        x.fillRect(0, 0, 400, 240);
      }),
      black: await backdrop((x) => {
        x.fillStyle = "#000";
        x.fillRect(0, 0, 400, 240);
      }),
      stripes: await backdrop((x) => {
        x.fillStyle = "#fff";
        x.fillRect(0, 0, 400, 240);
        x.fillStyle = "#000";
        for (let i = 0; i < 400; i += 6) x.fillRect(i, 0, 3, 240);
      }),
      bright: await backdrop((x) => {
        const g = x.createLinearGradient(0, 0, 400, 240);
        g.addColorStop(0, "rgb(255, 230, 120)");
        g.addColorStop(0.5, "rgb(120, 220, 255)");
        g.addColorStop(1, "rgb(255, 160, 200)");
        x.fillStyle = g;
        x.fillRect(0, 0, 400, 240);
      }),
    };
    img.src = backdrops["white"]!;
    await img.decode();
    const { descriptor, state } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    const out: Record<string, { min: number; samples: number; below: number }> = {};
    for (const theme of ["light", "dark"]) {
      wrap.dataset["theme"] = theme;
      for (const [name, url] of Object.entries(backdrops)) {
        if (img.src !== url) img.src = url;
        // A theme change runs the buttons' color transitions, during which the CSS material shows (D-61): wait
        // for them to end, then for both layers to be drawn from the current source.
        await h.frames(2);
        await h.waitFor(() => document.getAnimations().length === 0, 3000).catch(() => {});
        await h.waitFor(() => {
          const source = controller.sources()[0];
          return (
            source?.state === "ready" &&
            surfaces.every((s) => controller.inspect(s)?.path === "layer" && h.layerPixels(s) !== null) &&
            surfaces.every((s) => h.lastRegion(state, s)?.version === source.version)
          );
        }, 6000);
        await h.frames(2);
        for (const [i, s] of surfaces.entries()) {
          const layer = h.layerPixels(s)!;
          const style = getComputedStyle(s);
          const rect = s.getBoundingClientRect();
          const radii = readRadii(style, rect.width, rect.height).map((v) => v * devicePixelRatio) as [
            number,
            number,
            number,
            number,
          ];
          const edge = readOptics(style).edgeWidth * devicePixelRatio + 2;
          const label = h.rgb(style.color);
          const lumLabel = luminance(label[0]! / 255, label[1]! / 255, label[2]! / 255);
          let min = Infinity;
          let samples = 0;
          let below = 0;
          for (let y = 0; y < layer.height; y++) {
            for (let x = 0; x < layer.width; x++) {
              if (-roundedRectField(x + 0.5, y + 0.5, layer.width, layer.height, radii).d <= edge) continue;
              const k = (y * layer.width + x) * 4;
              const c = contrast(
                luminance(layer.data[k]! / 255, layer.data[k + 1]! / 255, layer.data[k + 2]! / 255),
                lumLabel,
              );
              min = Math.min(min, c);
              samples++;
              if (c < 4.5) below++;
            }
          }
          out[`${theme}/${name}/${i ? "primary" : "neutral"}`] = { min: Math.round(min * 100) / 100, samples, below };
        }
      }
    }
    controller.stop();
    return out;
  });
  test.info().annotations.push({ type: "legibility", description: JSON.stringify(r) });
  expect(Object.keys(r)).toHaveLength(16);
  for (const [name, v] of Object.entries(r)) {
    expect(v.samples, name).toBeGreaterThan(5000);
    expect(v.below, name).toBe(0);
    expect(v.min, name).toBeGreaterThanOrEqual(4.5);
  }
  expect(errors).toEqual([]);
});

test("preferences: reduced motion renders the same pixels; reduced transparency and forced colors keep the CSS material; the focus halo stays outside the layer", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(page, STAGE(400, 100, "--ab-optics-blur: 6px"));
  const read = () =>
    page.evaluate(async () => {
      const h = await import("glass-harness");
      const surface = document.getElementById("s1")!;
      const controller = (
        document as unknown as Record<
          symbol,
          { inspect(e: Element): { path: string; pathReason: string } | null } | undefined
        >
      )[Symbol.for("abgin.glass")];
      await h.frames(3);
      const layer = surface.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]");
      // Keep the browser's automatic readback optimization off the live layer.
      const pixels = layer?.width ? h.sourcePixels(layer) : null;
      let hash = 0;
      if (pixels) for (let i = 0; i < pixels.data.length; i++) hash = (hash * 31 + pixels.data[i]!) | 0;
      return { path: controller?.inspect(surface)?.path, reason: controller?.inspect(surface)?.pathReason, hash };
    });
  await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const img = document.getElementById("src") as HTMLImageElement;
    img.src = await h.image("rgb(40, 120, 200)", "rgb(240, 240, 240)", 400, 240);
    await img.decode();
    const { descriptor } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    await h.waitFor(() => controller.inspect(document.getElementById("s1")!)?.path === "layer", 5000);
    await h.waitFor(() => document.getAnimations().length === 0, 3000).catch(() => {});
  });
  const base = await read();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForTimeout(300);
  const reducedMotion = await read();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  // Keyboard focus: the halo is a box-shadow outside the border box; the layer covers only the border box.
  await page.keyboard.press("Tab");
  await page.waitForTimeout(400);
  const focus = await page.evaluate(() => {
    const surface = document.getElementById("s1")!;
    const layer = surface.querySelector(":scope > canvas[data-abgin-layer]");
    const a = surface.getBoundingClientRect();
    const b = layer?.getBoundingClientRect();
    return {
      focused: document.activeElement === surface && surface.matches(":focus-visible"),
      shadow: getComputedStyle(surface).boxShadow,
      layerInside: b
        ? b.left >= a.left - 0.5 && b.top >= a.top - 0.5 && b.right <= a.right + 0.5 && b.bottom <= a.bottom + 0.5
        : null,
    };
  });
  const focused = await read();
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    document.getElementById("region")!.dataset["transparency"] = "reduced";
  });
  await page.waitForTimeout(400);
  const reducedTransparency = await read();
  await page.evaluate(() => {
    delete document.getElementById("region")!.dataset["transparency"];
  });
  await page.emulateMedia({ forcedColors: "active" });
  await page.waitForTimeout(400);
  const forced = await read();
  await page.emulateMedia({ forcedColors: "none" });
  test.info().annotations.push({
    type: "preferences",
    description: JSON.stringify({ base, reducedMotion, focus, focused, reducedTransparency, forced }),
  });
  expect(base.path).toBe("layer");
  expect(reducedMotion).toEqual(base);
  expect(focus.focused).toBe(true);
  expect(focus.shadow).not.toBe("none");
  expect(focused.path).toBe("layer");
  expect(focus.layerInside).toBe(true);
  expect(reducedTransparency.path).toBe("css");
  expect(forced.path).toBe("css");
  expect(errors).toEqual([]);
});
