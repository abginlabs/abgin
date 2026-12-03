// Copies the built files of the abgin package into Django's static directory (static/abgin/).

import { cpSync, rmSync } from "node:fs";

rmSync("static/abgin", { recursive: true, force: true });
cpSync("node_modules/@abgin/abgin/dist", "static/abgin", { recursive: true });
console.log("static/abgin: copied from node_modules/@abgin/abgin/dist");
