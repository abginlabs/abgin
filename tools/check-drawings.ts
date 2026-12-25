// A component uses the components Abgin already has, and takes a mark it can't get from one from the shared drawings
// in packages/css/src/shared (AGENTS.md, "Components inside components"). This check reads the stylesheets of the
// components and the styles, and refuses a mark drawn by hand in them: a picture in a data: URL, a shape cut with
// clip-path: polygon(), a ring turned with ab-spin, a chevron made of two borders, or a badge, key or dot painted as a
// pill. A drawing that truly belongs to its part goes on the list in tools/drawing-exceptions.json, with the reason;
// anything else fails, and so does an exception that excuses nothing any more.
//
//   node tools/check-drawings.ts       lists each hand drawing, and fails if there is one

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

interface Exception {
  /** The stylesheet, from the root of the repository. */
  path: string;
  /** Only drawings whose rule (its selector and what it sets) matches this. */
  match: string;
  why: string;
}
const EXCEPTIONS = (JSON.parse(readFileSync("tools/drawing-exceptions.json", "utf8")) as { exceptions: Exception[] })
  .exceptions;

// The shared drawings are where marks belong; everything else is held to the rule.
const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { encoding: "utf8" })
  .split("\n")
  .filter((file) => /^packages\/(css\/src\/components|styles\/src|widgets\/src|move\/src)\/.+\.css$/.test(file));

interface Kind {
  name: string;
  test: (rule: string) => boolean;
}
const KINDS: Kind[] = [
  { name: "a picture drawn in a data: URL", test: (rule) => /url\(\s*["']?data:image\/svg\+xml/.test(rule) },
  { name: "a shape cut with clip-path: polygon()", test: (rule) => /\bpolygon\(/.test(rule) },
  {
    name: "a busy ring of its own (use shared/busy-ring.css or a spinner)",
    test: (rule) => /animation(-name)?\s*:[^;]*\bab-spin\b/.test(rule),
  },
  {
    name: "a chevron made of two borders (use shared/chevron.css)",
    test: (rule) =>
      /border(-[a-z]+)*-width\s*:\s*0\b|border-width\s*:[^;]*\b0\s*;/.test(rule) &&
      /rotate[:(]\s*-?(45|135|225|315)deg/.test(rule),
  },
  {
    name: "a badge, a key or a dot painted by hand (use badge, kbd or indicator-item)",
    test: (rule) => {
      const selector = rule.slice(0, rule.indexOf("{"));
      if (!/[a-z]-(badge|kbd|key|keys|dot|count)\b/.test(selector)) return false;
      if (/\.(badge|kbd|indicator-item)\b/.test(selector)) return false;
      return /\bbackground(-color)?\s*:/.test(rule) && /border-radius\s*:\s*var\(--ab-radius-pill\)/.test(rule);
    },
  },
];

/** The innermost rules of a stylesheet, the ones that set something, as "selector { declarations", without comments. */
function rules(css: string): { text: string; line: number }[] {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, " "));
  const found: { text: string; line: number }[] = [];
  const open: number[] = [];
  let start = 0;
  for (let index = 0; index < clean.length; index++) {
    if (clean[index] === "{") {
      open.push(start);
      start = index + 1;
    } else if (clean[index] === "}") {
      const from = open.pop() ?? 0;
      const text = clean.slice(from, index);
      const first = from + text.search(/\S/);
      if (!text.slice(text.indexOf("{") + 1).includes("{"))
        found.push({ text: text.trim(), line: clean.slice(0, first).split("\n").length });
      start = index + 1;
    }
  }
  return found;
}

const used = new Set<Exception>();
const found: string[] = [];
for (const file of files) {
  for (const rule of rules(readFileSync(file, "utf8"))) {
    for (const kind of KINDS) {
      if (!kind.test(rule.text)) continue;
      const excuse = EXCEPTIONS.find((e) => e.path === file && new RegExp(e.match).test(rule.text));
      if (excuse) used.add(excuse);
      else
        found.push(
          `${file}:${String(rule.line)}  ${kind.name}  ${rule.text.slice(0, rule.text.indexOf("{")).replace(/\s+/g, " ").trim().slice(0, 90)}`,
        );
    }
  }
}
const stale = EXCEPTIONS.filter((e) => !used.has(e));

if (found.length || stale.length) {
  if (found.length) {
    console.error(
      `${String(found.length)} marks are drawn by hand in a component. Use the component Abgin has (a btn, an indicator-item, a kbd, a badge, a spinner) or a drawing from packages/css/src/shared, or, if the mark truly belongs to its part, add it to tools/drawing-exceptions.json with the reason:\n`,
    );
    for (const line of found) console.error(`  ${line}`);
  }
  if (stale.length) {
    console.error(
      `\n${String(stale.length)} exceptions in tools/drawing-exceptions.json excuse nothing any more; take them out:\n`,
    );
    for (const e of stale) console.error(`  ${e.path}  ${e.match}`);
  }
  process.exit(1);
}
console.log(
  `No component draws a mark by hand, in ${String(files.length)} stylesheets (${String(EXCEPTIONS.length)} exceptions, each with its reason).`,
);
