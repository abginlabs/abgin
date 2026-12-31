// `@abgin/css/select`: which stylesheets an application needs, for build scripts (BUILD_AND_DISTRIBUTION.md section 4).
// No dependencies and no file access: callers pass the text of their templates and scripts, in any language.
//
// Every class-name-like token in the text counts as a use, whatever the syntax around it, so nothing has to be parsed and
// a comment or a string is never missed. The unit is the component: its stylesheet holds its modifiers, so modifiers may
// be assembled at runtime (`btn-${color}`). What scanning cannot see (names from a database, a CMS, or files that are not
// passed) must be named in `include`; `checkMarkup()` finds what was missed in rendered pages.
//
// Styles and themes are found the same way, by the values a page gives them: `data-style="clay"`, `data-theme="ocean"`,
// `style: "clay"` in `configure()`, or `setAttribute("data-theme", "ocean")`. Only those reach the selection; a name
// that comes from elsewhere at run time goes in `languages` or `themes`; `unread` lists the places that set one from a
// value the scan can't read, so none is left out without a word.

/**
 * A design language pack (D-113): one stylesheet scoped to `[data-style="<name>"]`, and patches for the few components
 * whose look really differs in it. The built-in packs are listed in `classes.json`; a pack from another package ships
 * the same JSON beside its stylesheet. Experimental: the format may still change in the release that introduces it.
 */
export interface DesignPack {
  readonly version: 1;
  /** The value of `data-style` that turns the pack on. */
  readonly name: string;
  /** Shown to people, for example in a design switcher. */
  readonly label: string;
  /** The pack's stylesheet, relative to the manifest. */
  readonly css: string;
  /** Component name to a patch stylesheet, selected only when the component is. */
  readonly patches?: Readonly<Record<string, string>>;
  /** A package with rendering code the pack can load, such as `@abgin/glass` for Glass. */
  readonly engine?: string;
  /**
   * The same pack baked in for an app that never switches (LOOK_CONTRACT.md section 6): its values sit on `:root` in
   * place of Standard's, with nothing to keep it to a region. See `fixed` in {@link SelectOptions}.
   */
  readonly fixed?: { readonly css: string; readonly patches?: Readonly<Record<string, string>> };
}

export interface ClassManifest {
  readonly version: 2;
  /** Component name to the classes its stylesheets define, without a prefix. */
  readonly components: Readonly<
    Record<
      string,
      {
        readonly classes: readonly string[];
        /** Components whose classes the component's JavaScript writes; they are selected with it. */
        readonly requires?: readonly string[];
      }
    >
  >;
  /** The design packs of `@abgin/css`, by name, with paths relative to the package. */
  readonly designs: Readonly<Record<string, DesignPack>>;
  /** The ready-made themes of `@abgin/css` (`themes.json`), by name, each a light and a dark one. */
  readonly themes?: Readonly<Record<string, ThemeEntry>>;
  /** Classes of `utilities.css`. */
  readonly utilities: readonly string[];
}

/**
 * A ready-made theme: `data-theme` takes its name, which follows the device, or `light` or `dark`, which hold a mode;
 * `css` holds all three, relative to @abgin/css.
 */
export interface ThemeEntry {
  readonly label: string;
  readonly light: string;
  readonly dark: string;
  readonly css: string;
}

export interface SourceText {
  /** Shown in reports, normally a path. */
  readonly name: string;
  readonly text: string;
}

export interface SelectOptions {
  /** `@abgin/css/classes.json`. */
  readonly manifest: ClassManifest;
  readonly sources: Iterable<SourceText>;
  /** Components (`button`) and classes (`btn`, `btn-primary`) to include whether or not they are found. */
  readonly include?: readonly string[];
  /**
   * The design packs to add, by name, with their patches for the selected components. Standard needs no pack, so `[]`
   * builds Standard only. Default: the packs the sources name as a style (`data-style="clay"`, `style: "clay"`).
   */
  readonly languages?: readonly string[];
  /**
   * Packs from other packages, by name, such as the styles of `@abgin/styles`, Glass among them (the `designs` of its
   * `styles.json`). Their files are full import paths. `languages` can name them; without `languages`, those the
   * sources name are added.
   */
  readonly designs?: Readonly<Record<string, DesignPack>>;
  /**
   * The ready-made themes to add, by name (`sadaf`, for `sadaf`, `sadaf-light` and `sadaf-dark`). `[]` adds none. Default: those the
   * sources name as a theme (`data-theme="sadaf-dark"`, `theme: "sadaf"`). The built-in light and dark are always in.
   */
  readonly themes?: readonly string[];
  /** The class prefix of the application, if it uses one (`ab-`). */
  readonly prefix?: string;
  /**
   * One style baked in place of Standard, for an app that never switches (`"clay"`). It is smaller: the page is the
   * style's region, so no rule needs to stay out of a region of another style. The page then needs no `data-style`,
   * and a region of another style inside it doesn't work. `languages` may name only this style.
   */
  readonly fixed?: string;
}

export interface Finding {
  readonly token: string;
  readonly source: string;
}

export interface Selection {
  /** Selected components, in the order of the manifest. */
  readonly components: readonly string[];
  readonly utilities: boolean;
  /** The design packs added, by name. */
  readonly styles: readonly string[];
  /** The ready-made themes added, by name. */
  readonly themes: readonly string[];
  /** Entry points to import, in cascade order: of `@abgin/css` relative to it, of another package in full. */
  readonly files: readonly string[];
  /** Classes found, without the prefix. */
  readonly classes: readonly string[];
  /** Tokens that start like a class and are continued at runtime (`btn-`); their component is selected as a whole. */
  readonly dynamic: readonly Finding[];
  /** Tokens that look like a class of a component and are none (`btn-primry`). */
  readonly unknown: readonly Finding[];
  /**
   * Places that set a style or a theme from a value the scan can't read (`data-style="{{ $style }}"`,
   * `configure({ theme: choice })`): name the styles and themes those can take in `languages` and `themes`.
   */
  readonly unread: readonly Finding[];
}

/**
 * A value given to a style or a theme: `data-style="clay"` (with any prefix, `data-ab-style`), `style: "clay"` or
 * `theme = 'ocean'`, and `setAttribute("data-theme", "ocean")`.
 */
const SETTING = /\b(?:data-(?:[a-z][a-z0-9]*-)?)?(style|theme)["'`]?\s*[=:,]\s*\{?\s*["'`]([a-z][a-z0-9-]*)["'`]/g;

/**
 * A style or a theme set from a value that is no plain name: an attribute whose value is a template expression or a
 * binding (`data-style="{{ $style }}"`, `:data-theme="mode"`, `data-style={style}`), or a script that passes a
 * variable (`setAttribute("data-theme", mode)`, `dataset.style = choice`, `configure({ style: choice })`).
 */
const UNREAD = [
  /(?:[:@]|v-bind:)data-(?:[a-z][a-z0-9]*-)?(?:style|theme)\s*=\s*["'][^"']*["']/g,
  /\bdata-(?:[a-z][a-z0-9]*-)?(?:style|theme)\s*=\s*(?:\{(?!\s*["'`][a-z][a-z0-9-]*["'`]\s*\})[^}]*\}|["'][^"']*(?:\{\{|\{!!|<\?|\$\{|\{%|@\{|\{)[^"']*["'])/g,
  /\bsetAttribute\(\s*["'`]data-(?:[a-z][a-z0-9]*-)?(?:style|theme)["'`]\s*,(?!\s*["'`][a-z][a-z0-9-]*["'`])\s*[^)]*\)/g,
  /\bdataset(?:\.|\[["'`])(?:style|theme)(?:["'`]\])?\s*=(?!=)(?!\s*["'`][a-z][a-z0-9-]*["'`])\s*[^;\n]*/g,
  /\bconfigure\(\s*\{[^}]*?\b(?:style|theme)\s*:(?!\s*["'`][a-z][a-z0-9-]*["'`])\s*[^,}\s]+/g,
];

/** Names a class can have: a run of letters, digits, hyphens, and underscores that starts like an identifier. */
const TOKEN = /-?[_a-zA-Z][\w-]*/g;

interface Index {
  readonly byClass: ReadonlyMap<string, string>;
  readonly roots: ReadonlyMap<string, string>;
  readonly utilities: ReadonlySet<string>;
}

function indexOf(manifest: ClassManifest): Index {
  const byClass = new Map<string, string>();
  const roots = new Map<string, string>();
  for (const [name, { classes }] of Object.entries(manifest.components)) {
    for (const c of classes) byClass.set(c, name);
    // Class families start at names such as `btn`. One component can have several roots, such as Code's two styles.
    for (const c of classes) if (!classes.some((other) => other !== c && c.startsWith(`${other}-`))) roots.set(c, name);
  }
  return { byClass, roots, utilities: new Set(manifest.utilities) };
}

/** The component a token of the form `btn-...` would belong to. */
function rootOf(token: string, index: Index): string | undefined {
  for (let end = token.lastIndexOf("-"); end > 0; end = token.lastIndexOf("-", end - 1)) {
    const component = index.roots.get(token.slice(0, end));
    if (component) return component;
  }
  return undefined;
}

export function selectCss(options: SelectOptions): Selection {
  const { manifest, prefix = "" } = options;
  const index = indexOf(manifest);
  const selected = new Set<string>();
  const classes = new Set<string>();
  const dynamic = new Map<string, Finding>();
  const unknown = new Map<string, Finding>();
  const utilities = new Set<string>();
  const unread = new Map<string, Finding>();

  const use = (token: string, source: string | null): boolean => {
    const component = index.byClass.get(token);
    if (component) {
      selected.add(component);
      classes.add(token);
      return true;
    }
    if (index.utilities.has(token)) {
      utilities.add(token);
      classes.add(token);
      return true;
    }
    if (token.endsWith("-")) {
      const owners = new Set([...index.byClass].filter(([c]) => c.startsWith(token)).map(([, component]) => component));
      for (const owner of owners) selected.add(owner);
      if (owners.size && source !== null) dynamic.set(token, { token, source });
      return owners.size > 0;
    }
    if (source !== null && rootOf(token, index)) unknown.set(token, { token, source });
    return false;
  };

  for (const entry of options.include ?? []) {
    if (Object.hasOwn(manifest.components, entry)) selected.add(entry);
    else if (!use(prefix && entry.startsWith(prefix) ? entry.slice(prefix.length) : entry, null))
      throw new RangeError(`"${entry}" is neither a component nor a class of @abgin/css.`);
  }
  const named = { style: new Set<string>(), theme: new Set<string>() };
  for (const { name, text } of options.sources) {
    for (const [token] of text.matchAll(TOKEN)) {
      if (!prefix) use(token, name);
      else if (token.startsWith(prefix)) use(token.slice(prefix.length), name);
    }
    for (const [, kind, value] of text.matchAll(SETTING)) named[kind as "style" | "theme"].add(value ?? "");
    for (const pattern of UNREAD)
      for (const [token] of text.matchAll(pattern)) unread.set(`${name}\u0000${token}`, { token, source: name });
  }

  // A set grows while it is iterated, so requirements of requirements are followed.
  for (const name of selected) for (const other of manifest.components[name]?.requires ?? []) selected.add(other);
  const components = Object.keys(manifest.components).filter((name) => selected.has(name));
  const designs = { ...manifest.designs, ...options.designs };
  const { fixed } = options;
  const styles = fixed ? [fixed] : (options.languages ?? Object.keys(designs).filter((name) => named.style.has(name)));
  if (fixed && options.languages?.some((name) => name !== fixed))
    throw new RangeError(`A build with "${fixed}" fixed has no other style: ${options.languages.join(", ")}.`);
  const packs = styles.map((name) => {
    const pack = Object.hasOwn(designs, name) ? designs[name] : undefined;
    if (!pack || name === "standard")
      throw new RangeError(`"${name}" is not a design pack (known: ${Object.keys(designs).join(", ")}).`);
    if (!fixed) return pack;
    if (!pack.fixed) throw new RangeError(`"${name}" has no fixed build.`);
    return { ...pack, css: pack.fixed.css, patches: pack.fixed.patches };
  });
  const known = manifest.themes ?? {};
  const themes =
    options.themes ??
    Object.keys(known).filter(
      (name) =>
        named.theme.has(name) || named.theme.has(known[name]?.light ?? "") || named.theme.has(known[name]?.dark ?? ""),
    );
  for (const name of themes)
    if (!Object.hasOwn(known, name))
      throw new RangeError(`"${name}" is not a ready-made theme (known: ${Object.keys(known).join(", ")}).`);
  return {
    components,
    utilities: utilities.size > 0,
    files: [
      "tokens.css",
      "base.css",
      ...components.map((name) => `components/${name}.css`),
      ...(components.length
        ? packs.flatMap((pack) => [pack.css, ...components.flatMap((name) => pack.patches?.[name] ?? [])])
        : []),
      ...(utilities.size > 0 ? ["utilities.css"] : []),
      // A theme comes last: it sets the tokens the stylesheets before it read.
      ...themes.map((name) => known[name]?.css ?? ""),
    ],
    styles: [...styles],
    themes: [...themes],
    classes: [...classes].sort(),
    dynamic: [...dynamic.values()],
    unknown: [...unknown.values()],
    unread: [...unread.values()],
  };
}

/**
 * A stylesheet that imports the selection, for any bundler that follows `@import`. A file of @abgin/css is relative to
 * it; a file of a pack from another package is already a full import path. With `@abgin/abgin` as the second argument the
 * paths are those of the one package, for a project that installs nothing else.
 */
export function importCss(selection: Selection, from?: "@abgin/abgin"): string {
  return selection.files
    .map((file) => (file.startsWith("@") ? file : `@abgin/css/${file}`))
    .map((path) => `@import "${from ? path.replace("@abgin/", `${from}/`) : path}";\n`)
    .join("");
}

export interface CheckOptions {
  readonly manifest: ClassManifest;
  /** The final stylesheet of the application, after bundling. */
  readonly css: string;
  /** Rendered markup: pages or fragments as the browser gets them. */
  readonly markup: Iterable<SourceText>;
  readonly prefix?: string;
}

/**
 * Classes of Abgin that rendered markup uses and the stylesheet does not define: what a scan missed. Reads `class`
 * attributes only, so ordinary words in the text are no uses.
 */
export function checkMarkup(options: CheckOptions): Finding[] {
  const { prefix = "" } = options;
  const index = indexOf(options.manifest);
  const defined = new Set<string>();
  for (const [, name] of options.css.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) defined.add(name as string);
  const missing = new Map<string, Finding>();
  for (const { name, text } of options.markup)
    for (const [, double, single, bare] of text.matchAll(/\sclass\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi))
      for (const token of (double ?? single ?? bare ?? "").split(/\s+/)) {
        if (!token.startsWith(prefix) || defined.has(token)) continue;
        const own = token.slice(prefix.length);
        if (index.byClass.has(own) || index.utilities.has(own)) missing.set(token, { token, source: name });
      }
  return [...missing.values()];
}
