// The five tools: start, find, read, look and check. Each one reads and answers. None of them writes a file or uses the
// network.

import { resolve } from "node:path";
import { type CallToolResult, fromJsonSchema, McpServer } from "@modelcontextprotocol/server";
import { checkAnswer, checkSources, type Source } from "./check.ts";
import { findPages } from "./find.ts";
import type { Knowledge, KnownPage } from "./knowledge.ts";
import { lookAnswer } from "./looks.ts";
import { installedClasses, older, ownStyles, type Project, readFile, readProject } from "./project.ts";

const INSTRUCTIONS = `Abgin is a library of interface components in CSS: plain HTML with classes, six styles and many themes.
Use these tools whenever you build or change a page with Abgin.
1. abgin_start once, for how Abgin gets into this project and the rules for its pages.
2. abgin_look when the style or the theme is still open.
3. abgin_find for each part of the page, then abgin_read for the ones you use. Copy its markup. Never guess a class.
4. abgin_check when the page is written. Repair the mistakes and check again.`;

// The SDK takes no interface here, because it wants room for keys of its own.
type Answer = CallToolResult;

const say = (text: string): Answer => ({ content: [{ type: "text", text }] });
const fail = (text: string): Answer => ({ ...say(text), isError: true });

interface Property {
  readonly type: "string" | "array";
  readonly description: string;
  readonly items?: { readonly type: "string" };
}
const input = <Input>(properties: Record<string, Property>, required: readonly string[] = []) =>
  fromJsonSchema<Input>({ type: "object", properties, required: [...required], additionalProperties: false });

const project: Property = {
  type: "string",
  description: "The folder of the project, as a full path. Without it, the folder the server was started in.",
};

const line = ({ id, title, kind, lead }: KnownPage): string =>
  `- \`${id}\`${kind === "component" ? "" : ` (${kind})`}: ${title}. ${lead}`;

/** One page, with what it needs. */
export function pageAnswer(knowledge: Knowledge, name: string, { version }: Partial<Project> = {}): string | undefined {
  const id = name.trim().toLowerCase().replace(/^\./, "").replaceAll(" ", "-");
  const page =
    knowledge.pages.find((page) => page.id === id) ??
    knowledge.pages.find((page) => page.id === `widget-${id}` || page.id === `setup-${id}`) ??
    knowledge.pages.find((page) => page.title.toLowerCase() === name.trim().toLowerCase()) ??
    knowledge.pages.find((page) => page.id === knowledge.classes[id]);
  if (!page) return undefined;
  const needs = [
    page.sheets.length > 0 &&
      `Besides \`@abgin/abgin/css\`, the code on this page uses ${page.sheets.map((sheet) => `\`${sheet}\``).join(", ")}.${
        page.sheets.some((sheet) => sheet.startsWith("@abgin/abgin/css/components/"))
          ? " Without a build step, the folder `components` is beside `standard.css`."
          : ""
      }`,
    page.script &&
      (page.script.needed
        ? `It needs its script, \`${page.script.module}\`. \`start()\` starts it.`
        : `It works without a script. \`${page.script.module}\` adds more, and \`start()\` starts it.`),
    page.text.includes(" icon --></svg>") &&
      "An empty `<svg>` with a comment is a place for an icon. Put one of your icon set there.",
    version &&
      older(version, page.since) &&
      `This page is about Abgin ${page.since}, and this project has ${version}. Some of it may not be there yet.`,
  ].filter((text) => typeof text === "string");
  return [`# ${page.title}`, page.lead, needs.map((need) => `- ${need}`).join("\n"), page.text]
    .filter(Boolean)
    .join("\n\n");
}

/** The first steps in this project, and the rules every page keeps. */
export function startAnswer(knowledge: Knowledge, at: Project, framework?: string): string {
  const id = framework
    ? `setup-${framework
        .toLowerCase()
        .replace(/\.js$/, "")
        .replace(/^next$/, "nextjs")
        .replace(/^(?:plain )?html$/, "html")
        .replace(/^next\.js$/, "nextjs")}`
    : (at.guide ?? "setup-html");
  const guide = knowledge.pages.find((page) => page.id === id);
  const guides = knowledge.pages.filter((page) => page.id.startsWith("setup-")).map((page) => page.id.slice(6));
  if (!guide) return `There is no guide for “${framework ?? ""}”. There are guides for ${guides.join(", ")}.`;

  const rules = /```\w*\n(## User interface[\s\S]*?)\n```/.exec(
    knowledge.pages.find((page) => page.id === "use-with-ai")?.text ?? "",
  )?.[1];
  const state = at.version
    ? `This project has Abgin ${at.version}${at.packages.length ? ` (${at.packages.join(", ")})` : ""}, so the steps below may be done already. Look before you repeat one.`
    : at.packages.length
      ? `This project asks for ${at.packages.join(", ")}, but it isn’t installed yet. Run its install command first.`
      : "This project has no Abgin yet.";
  // A project from before @abgin/abgin had everything, or one that wants a single part.
  const small = at.packages.length > 0 && !at.packages.includes("@abgin/abgin");
  return [
    `# ${guide.title}`,
    state,
    small
      ? "It uses the small packages instead of `@abgin/abgin`. Keep them, and leave `abgin/` out of every path: `@abgin/abgin/css` is `@abgin/css`, `@abgin/abgin/styles/clay.css` is `@abgin/styles/clay.css`, and `tabs` from `@abgin/abgin` is in `@abgin/ui/tabs`."
      : "",
    at.version && older(at.version, knowledge.version) ? `These answers are about Abgin ${knowledge.version}.` : "",
    at.tailwind
      ? "It uses Tailwind. Then the plugin `@abgin/abgin/tailwind` takes the place of `@abgin/abgin/css`: read the page `tailwind` before the steps."
      : "",
    guide.text,
    rules && `# Rules for every page\n\n${rules.replace(/^## .*\n+/, "")}`,
    !framework && !at.guide ? `Guides for other frameworks: ${guides.join(", ")}. Ask again with \`framework\`.` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function createServer(knowledge: Knowledge, folder: string = process.cwd()): McpServer {
  const server = new McpServer({ name: "abgin", version: knowledge.version }, { instructions: INSTRUCTIONS });
  const annotations = { readOnlyHint: true, openWorldHint: false };
  const at = (name?: string): Project => readProject(resolve(folder, name ?? "."));

  server.registerTool(
    "abgin_start",
    {
      title: "Start with Abgin",
      description:
        "How to add Abgin to this project (Laravel, React, Vue, Next.js, Django, plain HTML and others) and the rules for its pages. Call it once, before the first page.",
      inputSchema: input<{ project?: string; framework?: string }>({
        project,
        framework: {
          type: "string",
          description:
            "Only when the project doesn’t say it: laravel, react, vue, livewire, nextjs, nuxt, svelte, angular, astro, django, vite or html.",
        },
      }),
      annotations,
    },
    ({ project, framework }) => say(startAnswer(knowledge, at(project), framework)),
  );

  server.registerTool(
    "abgin_find",
    {
      title: "Find a component",
      description:
        "Finds the components, widgets and guides of Abgin for what a page should do, such as “pick a date” or “bar at the bottom of a phone”. Without a wish it lists everything.",
      inputSchema: input<{ wish?: string }>({
        wish: { type: "string", description: "What the part of the page should do, in a few plain words." },
      }),
      annotations,
    },
    ({ wish }) => {
      if (!wish?.trim()) {
        const groups = new Map<string, string[]>();
        for (const { group, id } of knowledge.pages) if (group) groups.set(group, [...(groups.get(group) ?? []), id]);
        return say(
          `${[...groups].map(([group, ids]) => `**${group}:** ${ids.join(", ")}`).join("\n\n")}\n\nRead one with abgin_read.`,
        );
      }
      const pages = findPages(knowledge, wish);
      return say(
        pages.length
          ? `${pages.map(line).join("\n")}\n\nRead one with abgin_read before you write its markup.`
          : `Abgin has nothing under these words. Try other ones, or call abgin_find without a wish to see everything. If it isn’t there, build it from components, with the colors of the theme and the five gaps.`,
      );
    },
  );

  server.registerTool(
    "abgin_read",
    {
      title: "Read a page of the documentation",
      description:
        "The exact markup, every class and the settings of components, widgets or guides of Abgin. Ask for the names that abgin_find gives, or for a class such as btn-soft.",
      inputSchema: input<{ names: string[]; project?: string }>(
        {
          names: {
            type: "array",
            items: { type: "string" },
            description: 'One to five names, such as ["button", "field"].',
          },
          project,
        },
        ["names"],
      ),
      annotations,
    },
    ({ names, project }) => {
      if (names.length === 0) return fail("Name at least one page, such as button.");
      const here = at(project);
      const answers = names.slice(0, 5).map((name) => {
        const answer = pageAnswer(knowledge, name, here);
        if (answer) return answer;
        const near = findPages(knowledge, name, 4);
        return `There is no page “${name}”.${near.length ? ` These are close:\n${near.map(line).join("\n")}` : " Look for it with abgin_find."}`;
      });
      if (names.length > 5) answers.push(`Only the first five are here. Ask again for ${names.slice(5).join(", ")}.`);
      return say(answers.join("\n\n---\n\n"));
    },
  );

  server.registerTool(
    "abgin_look",
    {
      title: "Choose a style and a theme",
      description:
        "The six styles and the themes of Abgin, and what each one is good for. With a style or a theme it gives the lines that turn it on.",
      inputSchema: input<{ style?: string; theme?: string }>({
        style: { type: "string", description: "standard, glass, neumorphism, clay, jelly or skeuo." },
        theme: { type: "string", description: "A theme such as zaferan, or zaferan-dark to stay dark." },
      }),
      annotations,
    },
    ({ style, theme }) => say(lookAnswer(knowledge, style, theme)),
  );

  server.registerTool(
    "abgin_check",
    {
      title: "Check a page",
      description:
        "Finds what is wrong in a finished page: invented classes and settings, colors and gaps written by hand, two main buttons in one place, and buttons and fields without a name. Name the files, or give the code itself. Works with HTML, JSX, Vue, Svelte, Astro, Blade and Django templates.",
      inputSchema: input<{ files?: string[]; code?: string; project?: string }>({
        files: {
          type: "array",
          items: { type: "string" },
          description:
            'Files of the project, such as ["src/App.vue"]. Better than code, because nothing has to be sent.',
        },
        code: { type: "string", description: "The markup, when it isn’t in a file yet." },
        project,
      }),
      annotations,
    },
    ({ files = [], code, project }) => {
      if (files.length === 0 && !code?.trim()) return fail("Name the files to check, or give the code.");
      const here = at(project);
      const sources: Source[] = [];
      try {
        for (const name of files) sources.push({ name, text: readFile(here.folder, name) });
      } catch (error) {
        return fail(error instanceof Error ? error.message : String(error));
      }
      if (code?.trim()) sources.push({ name: /\bclassName=/.test(code) ? "code.jsx" : "code", text: code });
      const result = checkSources(knowledge, sources, {
        installed: here.version && here.version !== knowledge.version ? installedClasses(here) : undefined,
        ownCss: ownStyles(here.folder),
      });
      return say(checkAnswer(knowledge, sources, result));
    },
  );
  return server;
}
