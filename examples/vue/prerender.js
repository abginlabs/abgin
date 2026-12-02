// Renders the application on the server (Node.js) into the built page, which the client then hydrates.
// Run after `vite build` and `vite build --ssr`.

import { readFileSync, writeFileSync } from "node:fs";

const { render } = await import("./dist-server/entry-server.js");
const page = readFileSync("dist/index.html", "utf8");
if (!page.includes("<!--app-->")) throw new Error("dist/index.html has no <!--app--> placeholder");
writeFileSync("dist/index.html", page.replace("<!--app-->", await render()));
console.log("dist/index.html: server-rendered");
