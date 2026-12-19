#!/usr/bin/env node
// npm create @abgin@latest [folder] -- [options]
// Asks for the folder and the starter when they are missing and someone is at the keyboard, makes the app, and says
// what to type next.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import { createApp, starters } from "./index.ts";

const HELP = `Make a new Abgin app.

Usage:
  npm create @abgin@latest [folder] -- [options]

Options:
  --template <name>   The starter: app (a phone app), dashboard, or landing. Default: app
  --color <color>     Your brand color, such as "#0a84ff" or "oklch(0.6 0.2 250)"
  --force             Write into a folder that is not empty
  -h, --help          Show this help
  -v, --version       Show the version

Examples:
  npm create @abgin@latest my-app
  npm create @abgin@latest my-shop -- --template dashboard --color "#c2410c"
`;

/** The commands of the package manager that ran this, from the user agent it sets. */
function commandsFor(agent: string | undefined): { install: string; dev: string } {
  const name = agent?.split("/")[0];
  if (name === "pnpm") return { install: "pnpm install", dev: "pnpm dev" };
  if (name === "yarn") return { install: "yarn", dev: "yarn dev" };
  if (name === "bun") return { install: "bun install", dev: "bun run dev" };
  return { install: "npm install", dev: "npm run dev" };
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      template: { type: "string", short: "t" },
      color: { type: "string" },
      force: { type: "boolean" },
      help: { type: "boolean", short: "h" },
      version: { type: "boolean", short: "v" },
    },
  });
  if (values.help) {
    process.stdout.write(HELP);
    return;
  }
  if (values.version) {
    const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
      version: string;
    };
    process.stdout.write(`${manifest.version}\n`);
    return;
  }

  let directory = positionals[0];
  let template = values.template;
  // Ask only when someone can answer. In a script, the defaults stand.
  if ((!directory || !template) && process.stdin.isTTY && process.stdout.isTTY) {
    const ask = createInterface({ input: process.stdin, output: process.stdout });
    try {
      if (!directory) directory = (await ask.question("Folder for your app (my-abgin-app): ")).trim() || undefined;
      if (!template) {
        const list = starters();
        process.stdout.write("\nPick a starter:\n");
        list.forEach((one, i) => {
          process.stdout.write(`  ${String(i + 1)}. ${one.title}: ${one.description}\n`);
        });
        const answer = (await ask.question(`Number (1): `)).trim();
        template = list[Number(answer || "1") - 1]?.name ?? list.find((one) => one.name === answer)?.name;
        if (!template) throw new Error(`"${answer}" is not one of the starters.`);
      }
    } finally {
      ask.close();
    }
  }

  directory ??= "my-abgin-app";
  if (!values.force && existsSync(directory) && readdirSync(directory).length > 0)
    throw new Error(
      `The folder ${resolve(directory)} is not empty. Pick another name, or add --force to write into it anyway.`,
    );
  const app = createApp({
    directory,
    ...(template === undefined ? {} : { template }),
    ...(values.color === undefined ? {} : { color: values.color }),
    overwrite: values.force ?? false,
  });
  const where = relative(process.cwd(), app.directory) || ".";
  const run = commandsFor(process.env["npm_config_user_agent"]);
  process.stdout.write(
    `\nMade ${app.name} from the ${app.starter.title.toLowerCase()} starter.\n\nNext:\n` +
      (where === "." ? "" : `  cd ${where.includes(" ") ? `"${where}"` : where}\n`) +
      `  ${run.install}\n  ${run.dev}\n\nREADME.md says where everything is.\n`,
  );
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
