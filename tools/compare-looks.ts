// Compares the gallery with another commit, picture by picture (docs/LOOK_CONTRACT.md, section 10). Run it by hand when
// a change may move a look: it is not part of the tests, and its pictures never go into git.
//
//   node tools/compare-looks.ts <commit> [--styles clay,jelly] [--themes light,dark] [--only button,card] [--keep]
//                                        [--no-build]
//
// It checks the commit out beside the repository (a git worktree in the system's temporary folder), installs and builds
// it there, builds this checkout as it is, and takes a picture of every component of the gallery alone, in every style
// and in light and dark, from both. Then it compares each pair pixel by pixel and writes artifacts/looks/<commit>/:
// before/ and after/ with the pictures, diff/ with the changed pixels in magenta over a faded copy, and report.md.
// It exits with 1 when a picture differs. --keep leaves the worktree for the next run, which then skips its install, and
// --no-build skips the builds of a kept worktree and of this checkout.

import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import type { Browser, Page } from "@playwright/test";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const STYLES = ["standard", "glass", "neumorphism", "clay", "jelly", "skeuo"];
const THEMES = ["light", "dark"];
/** A channel that moves this little is the noise of drawing, not a change. */
const NOISE = 2;
const PORTS = { before: 4421, after: 4422 } as const;

function option(name: string): string[] | undefined {
  const at = process.argv.indexOf(`--${name}`);
  return at < 0 ? undefined : (process.argv[at + 1] ?? "").split(",").filter(Boolean);
}
const commit = process.argv[2];
if (!commit || commit.startsWith("--")) {
  console.error(
    "Usage: node tools/compare-looks.ts <commit> [--styles a,b] [--themes light,dark] [--only a,b] [--keep] [--no-build]",
  );
  process.exit(2);
}

const git = (...args: string[]): string => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();
const sha = git("rev-parse", "--verify", `${commit}^{commit}`);
const short = sha.slice(0, 7);
const pnpm = `pnpm@${(JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { packageManager: string }).packageManager.replace(/^pnpm@/, "")}`;
const run = (cwd: string, ...args: string[]): void => {
  console.log(`> ${args.join(" ")}  (${relative(ROOT, cwd) || "."})`);
  execFileSync("npx", ["--yes", pnpm, ...args], { cwd, stdio: "inherit", shell: process.platform === "win32" });
};
const build = (cwd: string): void => {
  run(cwd, "run", "build");
  run(cwd, "--filter", "@abgin/playground", "run", "build");
};

// The commit, beside the repository. Node removes a folder without following its links, which `git worktree remove`
// does not promise on Windows, so the folder goes first and git forgets it after.
const tree = join(tmpdir(), `abgin-looks-${short}`);
const fresh = !existsSync(join(tree, "node_modules"));
if (fresh) {
  if (existsSync(tree)) rmSync(tree, { recursive: true, force: true });
  git("worktree", "prune");
  git("worktree", "add", "--detach", tree, sha);
  run(tree, "install", "--frozen-lockfile", "--prefer-offline");
}
// --no-build takes both sides as they were built last, for a second run on a kept worktree.
if (fresh || !process.argv.includes("--no-build")) build(tree);
if (!process.argv.includes("--no-build")) build(ROOT);

/** The components each side's gallery has. */
const componentsOf = (dir: string): string[] =>
  (
    JSON.parse(readFileSync(join(dir, "packages", "css", "dist", "components.json"), "utf8")) as {
      components: { name: string }[];
    }
  ).components.map((c) => c.name);
const before = new Set(componentsOf(tree));
const after = componentsOf(ROOT);
const only = option("only");
const components = after.filter((c) => before.has(c) && (!only || only.includes(c)));
const styles = option("styles") ?? STYLES;
const themes = option("themes") ?? THEMES;

const OUT = join(ROOT, "artifacts", "looks", short);
rmSync(OUT, { recursive: true, force: true });
for (const dir of ["before", "after", "diff"]) mkdirSync(join(OUT, dir), { recursive: true });

// Each side served as the browser tests serve it: tools/serve.ts of this checkout, on the side's own folder.
const servers: ChildProcess[] = [];
const serve = (root: string, port: number): Promise<void> =>
  new Promise((resolve, reject) => {
    const server = spawn(process.execPath, [join(ROOT, "tools", "serve.ts"), String(port)], {
      env: { ...process.env, ABGIN_SERVE_ROOT: root },
      stdio: ["ignore", "pipe", "inherit"],
    });
    servers.push(server);
    server.once("error", reject);
    server.stdout.once("data", () => {
      resolve();
    });
  });

const { chromium } = createRequire(join(ROOT, "package.json"))("@playwright/test") as typeof import("@playwright/test");

async function shoot(browser: Browser, side: keyof typeof PORTS): Promise<void> {
  const shots = styles.flatMap((style) => themes.flatMap((theme) => components.map((c) => ({ style, theme, c }))));
  const pages: Page[] = [];
  for (let i = 0; i < 4; i++)
    pages.push(await browser.newPage({ viewport: { width: 1200, height: 900 }, reducedMotion: "reduce" }));
  let next = 0;
  await Promise.all(
    pages.map(async (page) => {
      for (let shot = shots[next++]; shot; shot = shots[next++]) {
        const { style, theme, c } = shot;
        const url = `http://127.0.0.1:${String(PORTS[side])}/apps/playground/dist/gallery.html?design=${style}&theme=${theme}&only=${c}`;
        await page.goto(url, { waitUntil: "networkidle" });
        // A style with a motion engine loads it after the page: the gallery shows its light switch once it runs, and
        // the engine sets its light. Wait for it, or the picture shows the page half done. Standard and Glass have none.
        if (style !== "standard" && style !== "glass")
          await page
            .waitForFunction(
              () => {
                const dial = document.querySelector('[name="light"]')?.closest("label");
                return !dial || !(dial as HTMLElement).hidden;
              },
              undefined,
              { timeout: 10_000 },
            )
            .catch(() => undefined);
        await page.evaluate(async () => {
          await document.fonts.ready;
          if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
          // A full-page picture starts at the top: the sticky header is where it is with nothing scrolled.
          history.scrollRestoration = "manual";
          scrollTo(0, 0);
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        });
        await page.mouse.move(0, 0);
        await page.addStyleTag({ content: "#to-top { display: none !important }" });
        await page.screenshot({
          path: join(OUT, side, `${style}-${theme}-${c}.png`),
          fullPage: true,
          animations: "disabled",
          caret: "hide",
        });
      }
    }),
  );
  await Promise.all(pages.map((p) => p.close()));
}

/** Pixels that differ by more than the noise, the largest difference, and a picture of where, for each pair. */
async function compare(page: Page, name: string): Promise<string | null> {
  const read = (side: string): string => readFileSync(join(OUT, side, name)).toString("base64");
  const result = await page.evaluate(
    async ([a, b, noise]) => {
      const load = async (data: string): Promise<HTMLImageElement> => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        return image;
      };
      const [x, y] = await Promise.all([load(a), load(b)]);
      if (x.width !== y.width || x.height !== y.height)
        return {
          text: `size ${String(x.width)}×${String(x.height)} → ${String(y.width)}×${String(y.height)}`,
          png: "",
        };
      const pixels = (image: HTMLImageElement): ImageData => {
        const canvas = new OffscreenCanvas(image.width, image.height);
        const context = canvas.getContext("2d")!;
        context.drawImage(image, 0, 0);
        return context.getImageData(0, 0, image.width, image.height);
      };
      const [p, q] = [pixels(x), pixels(y)];
      const out = new ImageData(q.width, q.height);
      let changed = 0;
      let most = 0;
      for (let i = 0; i < p.data.length; i += 4) {
        const d = Math.max(...[0, 1, 2, 3].map((k) => Math.abs(p.data[i + k]! - q.data[i + k]!)));
        most = Math.max(most, d);
        const grey = 255 - (255 - (q.data[i]! + q.data[i + 1]! + q.data[i + 2]!) / 3) * 0.25;
        const hit = d > noise;
        if (hit) changed++;
        out.data.set(hit ? [255, 0, 200, 255] : [grey, grey, grey, 255], i);
      }
      if (!changed) return null;
      const canvas = new OffscreenCanvas(q.width, q.height);
      canvas.getContext("2d")!.putImageData(out, 0, 0);
      const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: "image/png" })).arrayBuffer());
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return { text: `${String(changed)} px (largest change ${String(most)})`, png: btoa(binary) };
    },
    [read("before"), read("after"), NOISE] as const,
  );
  if (!result) return null;
  if (result.png) writeFileSync(join(OUT, "diff", name), Buffer.from(result.png, "base64"));
  return result.text;
}

try {
  await serve(tree, PORTS.before);
  await serve(ROOT, PORTS.after);
  // Grey text edges, so the colored fringes of subpixel text, which shift between runs, are no difference.
  const browser = await chromium.launch({
    channel: process.env["CI"] ? "chromium" : "chrome",
    args: ["--disable-lcd-text", "--font-render-hinting=none"],
  });
  try {
    console.log(`Pictures: ${String(styles.length * themes.length * components.length)} on each side`);
    await shoot(browser, "before");
    await shoot(browser, "after");
    const page = await browser.newPage();
    const rows: string[] = [];
    for (const style of styles)
      for (const theme of themes)
        for (const c of components) {
          const name = `${style}-${theme}-${c}.png`;
          const found = await compare(page, name);
          if (found) rows.push(`| ${style} | ${theme} | ${c} | ${found} | diff/${name} |`);
        }
    const added = after.filter((c) => !before.has(c));
    const removed = [...before].filter((c) => !after.includes(c));
    const report = [
      `# The gallery against ${short}`,
      "",
      `This checkout (${git("rev-parse", "--short", "HEAD")}${git("status", "--porcelain") ? " with changes" : ""}) against ${sha}.`,
      `Styles: ${styles.join(", ")}. Themes: ${themes.join(", ")}. Components: ${String(components.length)}.`,
      added.length ? `New since then, not compared: ${added.join(", ")}.` : "",
      removed.length ? `Gone since then: ${removed.join(", ")}.` : "",
      "",
      rows.length
        ? ["| Style | Theme | Component | Changed | Where |", "|---|---|---|---|---|", ...rows].join("\n")
        : "No picture differs.",
      "",
    ].join("\n");
    writeFileSync(join(OUT, "report.md"), report);
    console.log(report);
    console.log(`Pictures and report: ${relative(ROOT, OUT).replaceAll("\\", "/")}/`);
    process.exitCode = rows.length ? 1 : 0;
  } finally {
    await browser.close();
  }
} finally {
  for (const server of servers) server.kill();
  if (!process.argv.includes("--keep")) {
    rmSync(tree, { recursive: true, force: true });
    git("worktree", "prune");
  }
}
