// `@abgin/css/vite`: Abgin in a Vite project. It reads the templates and scripts, finds the components, styles and themes
// they use (`@abgin/css/select`), and gives them as one stylesheet, `virtual:abgin.css`, with the project's own theme files
// at its end. `virtual:abgin/behaviors` is the list of behaviors they need, for `autoMount()` of `@abgin/ui/auto-mount`, so
// a build holds no others. Both follow the files while the dev server runs.
//
//   // vite.config.js
//   plugins: [abgin({ theme: "brand.theme.json" })]
//   /* app.css */
//   @import "virtual:abgin.css";

import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { prefixCss, type Transform } from "./prefix.ts";
import { selectCss, type ClassManifest, type DesignPack, type Selection, type SourceText } from "./select.ts";
import { buildTheme } from "./theme-build.ts";

export interface AbginViteOptions {
  /** Theme files of your own (`brand.theme.json`), from the root of the project. They come last. */
  readonly theme?: string | readonly string[];
  /**
   * Folders and files with markup, from the root of the project. Default: all of it, without packages, builds and hidden
   * folders. Name those outside the root too, such as `"../views"`.
   */
  readonly content?: readonly string[];
  /** Components (`modal`) and classes (`btn-primary`) no file names, such as those that come from a database. */
  readonly include?: readonly string[];
  /** Components to leave out, when an ordinary word in a file reads as one. */
  readonly exclude?: readonly string[];
  /** The other sheets of @abgin/css to add: `prose`, `type`, `background`. */
  readonly add?: readonly ("prose" | "type" | "background")[];
  /** The styles to add (`glass`, `clay`), from `@abgin/styles`. Default: those the files name. */
  readonly styles?: readonly string[];
  /** The ready-made themes to add (`sadaf`). Default: those the files name. */
  readonly themes?: readonly string[];
  /** The one style of an app that never switches: smaller, and the page needs no `data-style`. */
  readonly fixed?: string;
  /** A prefix for Abgin's classes, `ab-` for `.ab-btn`, beside another library with the same names. */
  readonly prefix?: string;
}

/** The part of Vite's plugin this one has, so @abgin/css needs no types of Vite. */
export interface AbginVitePlugin {
  readonly name: "abgin";
  readonly enforce: "pre";
  config(user: { readonly build?: { readonly cssTarget?: unknown } }): object | undefined;
  configResolved(config: { readonly root: string; readonly build: { readonly outDir: string } }): void;
  buildStart(this: { addWatchFile(file: string): void }): Promise<void>;
  configureServer(server: DevServer): void;
  resolveId(id: string): string | undefined;
  load(id: string): string | undefined;
  transform(code: string, id: string): { code: string; map: null } | undefined;
}

interface DevServer {
  readonly watcher: {
    add(files: readonly string[]): unknown;
    on(event: "all", listener: (event: string, file: string) => void): unknown;
    emit(event: "change", file: string): unknown;
  };
  readonly moduleGraph: { getModuleById(id: string): object | undefined; invalidateModule(module: never): void };
  readonly ws: { send(message: { type: "full-reload" }): void };
}

const SHEET = "virtual:abgin.css";
const BEHAVIORS = "virtual:abgin/behaviors";
const INNER = `\0${BEHAVIORS}`;
/** `@import "virtual:abgin.css"` in a stylesheet, with what may follow, such as a layer. */
const IMPORT = /@import\s+(?:url\(\s*)?["']?virtual:abgin\.css["']?\s*\)?([^;]*);/g;
/** The browsers with `light-dark()`: with older ones the build rewrites it, and a dark part would come out light. */
const CSS_TARGET = ["chrome123", "edge123", "firefox120", "safari17.5", "ios17.5"];

const MARKUP =
  /\.(?:html?|php|vue|svelte|astro|[cm]?[jt]sx?|mdx?|twig|liquid|njk|hbs|ejs|erb|haml|slim|pug|cshtml|razor|templ|jinja2?|rs|go|ex|heex)$/;
const CLOSED = new Set([
  "node_modules",
  "bower_components",
  "vendor",
  "storage",
  "dist",
  "build",
  "coverage",
  "target",
]);
const LARGEST = 1_000_000;

const HERE = dirname(dirname(fileURLToPath(import.meta.url)));
const json = (file: string): unknown => JSON.parse(readFileSync(file, "utf8"));
const list = <T>(value: T | readonly T[] | undefined): readonly T[] =>
  value === undefined ? [] : Array.isArray(value) ? (value as readonly T[]) : [value as T];
const slashes = (path: string): string => path.split(sep).join("/");

/**
 * A file's text without the words that can't be classes: names of tags, calls and members, paths of imports, and plain text
 * between tags. A scan reads what is left, so `<table>` or `import list from "./list"` add nothing to the build.
 */
export function classText(text: string): string {
  return text
    .replace(/<\/?[a-zA-Z][\w.:-]*/g, "<")
    .replace(/>(?:[^<>{}"'`=()[\]@$]|(?<=\p{L})'(?=\p{L}))*(?=<)/gu, "> ")
    .replace(/\b(?:(?:import|export)\b[^"'`;=()]*?\bfrom|import|require\()\s*(["'])[^"'\n]*\1/g, " ")
    .replace(
      /\s(?:type|name|rel|href|src|srcset|for|role|alt|title|placeholder|method|action|viewBox|d)=(["'])[^"']*\1/g,
      " ",
    )
    .replace(/(?<=[\w)\]])\??\.[a-zA-Z_$][\w$]*/g, " ")
    .replace(/(?<![\w"'`.-])[a-zA-Z_$][\w$]*(?=\s*\()/g, " ");
}

export default function abgin(options: AbginViteOptions = {}): AbginVitePlugin {
  const { prefix = "" } = options;
  let root = process.cwd();
  let out = "";
  let cache = "";
  let sheet = "";
  let behaviors = "export default [];";
  let last = "";
  const texts = new Map<string, string>();
  const manifest = json(join(HERE, "dist", "classes.json")) as ClassManifest;

  const themes = (): string[] => list(options.theme).map((file) => resolve(root, file));
  const places = (): string[] => (options.content ?? ["."]).map((place) => resolve(root, place));

  /** Whether a file is one that is read: markup or a script in a place that was given, and not in a closed folder. */
  const counts = (file: string): boolean =>
    MARKUP.test(file) &&
    !/\.(?:min|d)\.[cm]?[jt]s$/.test(file) &&
    !file.startsWith(out + sep) &&
    places().some((place) => {
      if (file === place) return true;
      if (!file.startsWith(place + sep)) return false;
      const folders = relative(place, file).split(sep).slice(0, -1);
      return !folders.some((folder) => folder.startsWith(".") || CLOSED.has(folder));
    });
  const read = (file: string): void => {
    if (statSync(file).size > LARGEST) return;
    texts.set(file, classText(readFileSync(file, "utf8")));
  };
  const walk = (place: string): void => {
    if (!existsSync(place)) throw new Error(`Abgin: "${place}" in \`content\` does not exist.`);
    if (statSync(place).isFile()) {
      read(place);
      return;
    }
    for (const entry of readdirSync(place, { withFileTypes: true })) {
      const path = join(place, entry.name);
      if (entry.isDirectory()) {
        if (!entry.name.startsWith(".") && !CLOSED.has(entry.name) && path !== out) walk(path);
      } else if (entry.isFile() && counts(path)) read(path);
    }
  };

  const resolveFrom = (from: string, name: string): string | undefined => {
    try {
      return createRequire(from).resolve(name);
    } catch {
      return undefined;
    }
  };
  /** A module of another package, as the project has it, by itself or inside `@abgin/abgin`. */
  const find = (name: string): string | undefined => {
    const project = join(root, "package.json");
    const whole = resolveFrom(project, "@abgin/abgin/package.json");
    return (
      resolveFrom(project, name) ?? resolveFrom(join(HERE, "package.json"), name) ?? (whole && resolveFrom(whole, name))
    );
  };
  /** The name the project can import it by: pnpm shows a project with `@abgin/abgin` alone no other package. */
  const nameOf = (name: string): string => {
    const project = join(root, "package.json");
    const inWhole = name.replace(/^@abgin\//, "@abgin/abgin/");
    return !resolveFrom(project, name) && resolveFrom(project, inWhole) ? inWhole : name;
  };
  const lightning = async (): Promise<Transform> => {
    const vite = find("vite/package.json");
    const file = find("lightningcss") ?? (vite && createRequire(vite).resolve("lightningcss"));
    if (!file) throw new Error('Abgin: `prefix` needs Lightning CSS: "npm install -D lightningcss".');
    return ((await import(pathToFileURL(file).href)) as { transform: Transform }).transform;
  };

  /** What the files use now. */
  const select = (): Selection => {
    const styles = find("@abgin/styles/styles.json");
    const designs = styles ? (json(styles) as { designs: Record<string, DesignPack> }).designs : {};
    const sources: SourceText[] = [...texts].map(([file, text]) => ({ name: slashes(relative(root, file)), text }));
    const left = new Set(options.exclude);
    const known = Object.fromEntries(Object.entries(manifest.components).filter(([name]) => !left.has(name)));
    return selectCss({
      manifest: { ...manifest, components: known },
      sources,
      designs,
      prefix,
      ...(options.include && { include: options.include }),
      ...(options.styles && { languages: options.styles }),
      ...(options.themes && { themes: options.themes }),
      ...(options.fixed && { fixed: options.fixed }),
    });
  };

  /** The behaviors the files need, each loaded the first time a page does. */
  const mounts = async (selection: Selection): Promise<string> => {
    const file = find("@abgin/ui/auto-where");
    if (!file) return "export default [];";
    const { PARTS, PAGES } = (await import(pathToFileURL(file).href)) as Record<string, Record<string, string>>;
    const classes = new Set(selection.components.flatMap((name) => manifest.components[name]?.classes ?? []));
    const all = [...texts.values()].join("\n");
    const needed = Object.entries({ ...PARTS, ...PAGES }).filter(([, at]) =>
      at.split(",").some((one) => {
        const attribute = /^\[data-([\w-]+)/.exec(one)?.[1];
        return attribute
          ? all.includes(`data-${prefix}${attribute}`) || all.includes(camel(attribute))
          : classes.has(one);
      }),
    );
    return `export default [\n${needed
      .map(
        ([name]) =>
          `  ["${name}", async () => (await import(${JSON.stringify(nameOf(`@abgin/ui/${name}`))})).${camel(name)}],\n`,
      )
      .join("")}];\n`;
  };

  /** Writes the stylesheet, if it changed. */
  const write = async (): Promise<boolean> => {
    const selection = select();
    const files = [...selection.files, ...(options.add ?? []).map((name) => `${name}.css`)];
    let css = "";
    if (prefix) {
      const transform = await lightning();
      for (const file of files) {
        const path = file.startsWith("@") ? find(file) : join(HERE, "dist", file);
        if (!path) throw new Error(`Abgin: ${file} was not found. Install the package.`);
        const own = readFileSync(path, "utf8").replace(
          /url\((["']?)(\.[^"')]+)\1\)/g,
          (_, quote: string, url: string) =>
            `url(${quote}${slashes(relative(cache, resolve(dirname(path), url)))}${quote})`,
        );
        css += `${prefixCss(own, prefix, transform, basename(path))}\n`;
      }
      for (const file of themes()) css += `${prefixCss(buildTheme(file), prefix, transform, basename(file))}\n`;
    } else {
      css = files.map((file) => `@import "${nameOf(file.startsWith("@") ? file : `@abgin/css/${file}`)}";\n`).join("");
      for (const file of themes()) {
        const name = `${basename(file, extname(file)).replace(/\.theme$/, "")}.css`;
        writeFileSync(join(cache, name), buildTheme(file));
        css += `@import "./${name}";\n`;
      }
    }
    const list = await mounts(selection);
    const now = `${css}\n${themes()
      .map((file) => readFileSync(file, "utf8"))
      .join("\n")}\n${list}`;
    if (now === last) return false;
    last = now;
    behaviors = list;
    writeFileSync(sheet, css);
    for (const { token, source } of selection.unread)
      console.warn(
        `Abgin: ${source} sets a style or a theme with ${token}. Name those it can be in \`styles\` or \`themes\`.`,
      );
    return true;
  };

  return {
    name: "abgin",
    enforce: "pre",
    config(user) {
      return user.build?.cssTarget ? undefined : { build: { cssTarget: CSS_TARGET } };
    },
    configResolved(config) {
      root = resolve(config.root);
      out = isAbsolute(config.build.outDir) ? config.build.outDir : join(root, config.build.outDir);
      const packages = existsSync(join(root, "node_modules")) ? join(root, "node_modules") : root;
      cache = join(packages, ".abgin");
      sheet = join(cache, "abgin.css");
      mkdirSync(cache, { recursive: true });
    },
    async buildStart() {
      texts.clear();
      for (const place of places()) walk(place);
      await write();
      for (const file of [...texts.keys(), ...themes()]) this.addWatchFile(file);
    },
    configureServer(server) {
      server.watcher.add([...places(), ...themes()]);
      const changed = new Set<string>();
      let soon: ReturnType<typeof setTimeout> | undefined;
      let work = Promise.resolve();
      const update = async (): Promise<void> => {
        // Read now and not when the editor began to write, or half a file would count.
        for (const file of changed) {
          changed.delete(file);
          if (existsSync(file)) read(file);
          else texts.delete(file);
        }
        const before = behaviors;
        if (!(await write())) return;
        // Vite doesn't look into node_modules, so it hears of the new sheet from here.
        server.watcher.emit("change", sheet);
        const module = server.moduleGraph.getModuleById(INNER);
        if (!module || behaviors === before) return;
        server.moduleGraph.invalidateModule(module as never);
        server.ws.send({ type: "full-reload" });
      };
      server.watcher.on("all", (event, path) => {
        const file = resolve(path);
        if (!/^(?:add|change|unlink)$/.test(event)) return;
        if (counts(file)) changed.add(file);
        else if (!themes().includes(file)) return;
        clearTimeout(soon);
        soon = setTimeout(() => {
          // One after another: an older sheet must never be written over a newer one.
          work = work.then(update).catch((error: unknown) => {
            console.error(error instanceof Error ? error.message : error);
          });
        }, 50);
      });
    },
    resolveId(id) {
      return id === SHEET ? slashes(sheet) : id === BEHAVIORS ? INNER : undefined;
    },
    load(id) {
      return id === INNER ? behaviors : undefined;
    },
    transform(code, id) {
      const file = id.split("?")[0] ?? id;
      if (!/\.(?:css|scss|sass|less|styl|stylus|pcss|postcss)$/.test(file) || !code.includes(SHEET)) return undefined;
      const path = slashes(relative(dirname(file), sheet));
      return {
        code: code.replace(
          IMPORT,
          (_, after: string) => `@import "${path.startsWith(".") ? path : `./${path}`}"${after};`,
        ),
        map: null,
      };
    },
  };
}

/** `to-top` as `toTop`: how a behavior's module names it. */
function camel(name: string): string {
  return name.replace(/-(\w)/g, (_, letter: string) => letter.toUpperCase());
}
