#!/usr/bin/env node
// Starts the server for an assistant, which talks to it over standard input and output:
//   npx -y @abgin/mcp

import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { readKnowledge } from "./knowledge.ts";
import { createServer } from "./server.ts";

const HELP = `An MCP server that lets an AI assistant look up Abgin and check its pages.

An assistant starts it by itself. Add it once:

  Claude Code   claude mcp add abgin -- npx -y @abgin/mcp
  Others        command "npx", arguments "-y", "@abgin/mcp"

https://github.com/abginlabs/abgin/tree/main/packages/mcp#readme`;

const knowledge = readKnowledge();
const [option] = process.argv.slice(2);
if (option === "--version" || option === "-v") console.log(knowledge.version);
else if (option === "--help" || option === "-h") console.log(HELP);
else {
  // Whoever types the command in a terminal waits for an answer that never comes.
  if (process.stdin.isTTY) console.error(`${HELP}\n\nWaiting for an assistant. Press Ctrl+C to stop.`);
  serveStdio(() => createServer(knowledge), {
    onerror: (error) => {
      console.error(error.message);
    },
  });
}
