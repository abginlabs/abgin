// Renders the application on the server (Node.js) into the built page, which the client then hydrates.
// Run after `vite build` and `vite build --ssr`.

import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [client = "dist", server = "dist-server"] = process.argv.slice(2);
const { render } = await import(pathToFileURL(resolve(server, "entry-server.js")).href);
const index = join(client, "index.html");
const page = readFileSync(index, "utf8");
if (!page.includes("<!--app-->")) throw new Error(`${index} has no <!--app--> placeholder`);
writeFileSync(index, page.replace("<!--app-->", render()));
console.log(`${index}: server-rendered`);
