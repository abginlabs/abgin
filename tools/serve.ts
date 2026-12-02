// Static file server for browser tests (Node.js standard library only). Serves the repository root on
// 127.0.0.1 so test pages can load built CSS and ES modules directly. Usage: node tools/serve.ts [port]
// ABGIN_SERVE_ROOT serves another directory (the consumer tests serve their installed examples).

import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(process.env["ABGIN_SERVE_ROOT"] ?? fileURLToPath(new URL("..", import.meta.url)));
const PORT = Number(process.argv[2] ?? process.env["ABGIN_TEST_PORT"] ?? 4310);
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

createServer((request, response) => {
  const url = new URL(request.url ?? "/", "http://localhost");
  const path = decodeURIComponent(url.pathname);
  let file = normalize(join(ROOT, path));
  if (!file.startsWith(ROOT + sep) && file !== ROOT) {
    response.writeHead(403).end();
    return;
  }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  if (!existsSync(file)) {
    response.writeHead(404, { "content-type": "text/plain" }).end(`Not found: ${path}`);
    return;
  }
  // `?cors` opts a response into CORS approval, so tests can serve a cross-origin source with and without it.
  const headers: Record<string, string> = {
    "content-type": TYPES[extname(file)] ?? "application/octet-stream",
    "cache-control": "no-store",
  };
  if (url.searchParams.has("cors")) headers["access-control-allow-origin"] = "*";
  // Cross-origin isolation gives benchmarks the finest timer resolution.
  if (process.env["ABGIN_ISOLATE"]) {
    headers["cross-origin-opener-policy"] = "same-origin";
    headers["cross-origin-embedder-policy"] = "require-corp";
  }
  response.writeHead(200, headers);
  createReadStream(file).pipe(response);
}).listen(PORT, "127.0.0.1", () => {
  console.log(`Serving ${ROOT} on http://127.0.0.1:${PORT}`);
});
