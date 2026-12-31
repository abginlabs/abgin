import type { Page } from "./kit/page.ts";

export const page: Page = {
  since: "0.10.0",
  title: "Use with AI",
  route: "/docs/use-with-ai/",
  source: "packages/mcp/README.md",
  lead: "Assistants write good pages with Abgin when they can read about it. Give them this.",
  samples: [
    {
      title: "Let it ask Abgin",
      note: "Type this once in Claude Code. It then finds the right component, reads its code, and checks the page it wrote.",
      codeOnly: true,
      code: "claude mcp add abgin -- npx -y [[@abgin/mcp]]",
    },
    {
      title: "The same in Cursor",
      note: "Put this into .cursor/mcp.json.",
      codeOnly: true,
      code: `{
  "mcpServers": {
    "abgin": { "command": "npx", "args": ["-y", "[[@abgin/mcp]]"] }
  }
}`,
    },
    {
      title: "The same in VS Code",
      note: "Put this into .vscode/mcp.json.",
      codeOnly: true,
      code: `{
  "servers": {
    "abgin": { "command": "npx", "args": ["-y", "[[@abgin/mcp]]"] }
  }
}`,
    },
    {
      title: "The same in Codex",
      note: "Put this into ~/.codex/config.toml.",
      codeOnly: true,
      code: `[mcp_servers.abgin]
command = "npx"
args = ["-y", "[[@abgin/mcp]]"]`,
    },
    {
      title: "All of the documentation in one file",
      note: "Every component with its code and its classes, for an assistant that reads links or files.",
      codeOnly: true,
      code: "",
      more: ["Open llms-full.txt", "/llms-full.txt"],
    },
    {
      title: "Only the list of pages",
      note: "Shorter, for an assistant that opens pages by itself.",
      codeOnly: true,
      code: "",
      more: ["Open llms.txt", "/llms.txt"],
    },
    {
      title: "Rules for your project",
      note: "Put them in AGENTS.md, CLAUDE.md or the rules of your editor.",
      codeOnly: true,
      code: `## User interface

- The interface is built with Abgin. Use its components before you write your own.
- Every class that exists is in node_modules/@abgin/abgin/dist/css/classes.json.
  Never make one up.
- Colors come from the theme: btn-primary, var(--ab-color-primary).
  Never write a color by hand.
- Space comes from the five gaps: --ab-gap-tight, -related, -group, -section, -page.
- A card, a dialog or a form has one filled button, for the main action.
- Icon buttons have an aria-label, and fields have a label.`,
    },
    {
      title: "Ask for the result",
      note: "Say what the page is for, not which classes to use.",
      codeOnly: true,
      code: `Build the page of one order with Abgin. People check where their order is,
change the address, or cancel it. It must work on a phone and in the dark.`,
    },
    {
      title: "Check what it wrote",
      note: "This names the classes that look like Abgin’s and don’t exist.",
      codeOnly: true,
      code: `import { readFileSync } from "node:fs";
import manifest from "@abgin/abgin/css/classes.json" with { type: "json" };
import { [[selectCss]] } from "@abgin/abgin/css/select";

const text = readFileSync("index.html", "utf8");
const { [[unknown]] } = selectCss({ manifest, sources: [{ name: "index.html", text }] });
console.log(unknown);`,
    },
  ],
  rows: [
    {
      title: "What it can ask",
      text: "The server runs on your computer. It reads the files you want checked, changes none of them, and sends nothing away.",
      settings: [
        ["abgin_start", "How Abgin gets into your project, and the rules for every page"],
        ["abgin_find", "Which component does what you want, such as “pick a date”"],
        ["abgin_read", "The code, the classes and the settings of a component"],
        ["abgin_look", "The styles and themes, and what each one suits"],
        ["abgin_check", "Classes that don’t exist, missing labels, and colors and gaps written by hand"],
      ],
    },
    {
      title: "Work on Abgin itself",
      text: "The repository has its own AGENTS.md, with the rules for a new component or a new style. Assistants read it by themselves.",
    },
  ],
};
