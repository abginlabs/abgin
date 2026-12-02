import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import {
  documentationInventory,
  documentationRoot,
  validateDocumentationInventory,
} from "./documentation-inventory.ts";
import { readPackageTarball } from "./package-tarball.ts";

const referencePath = process.argv[2];
if (!referencePath)
  throw new Error("Usage: node tools/documentation-consumer.ts <reviewed framework reference.json> [--offline]");

const reference = JSON.parse(readFileSync(referencePath, "utf8")) as {
  commitSha: string;
  packageTarballs: Record<string, string>;
  packageHashes: Record<string, { sha256: string; integrity: string }>;
};
const work = mkdtempSync(join(tmpdir(), "abgin-documentation-"));
const candidates = join(work, "package-candidates");
mkdirSync(candidates);
const dependencies: Record<string, string> = {};
const packages = ["@abgin/core", "@abgin/css", "@abgin/glass", "@abgin/ui"].map((name) => {
  const path = reference.packageTarballs[name];
  const expected = reference.packageHashes[name];
  if (!path || !expected || !/^package-candidates\/abgin-[a-z]+-\d+\.\d+\.\d+\.tgz$/.test(path))
    throw new Error(`Missing candidate reference for ${name}`);
  const source = resolve(dirname(referencePath), path);
  const candidate = readPackageTarball(source);
  if (candidate.sha256 !== expected.sha256 || candidate.integrity !== expected.integrity)
    throw new Error(`Candidate integrity mismatch for ${name}`);
  copyFileSync(source, join(work, path));
  dependencies[name] = `file:./${path}`;
  const files = [...candidate.files].filter(([file]) => file.startsWith("dist/"));
  return { name, sha256: candidate.sha256, integrity: candidate.integrity, files };
});

const inventory = documentationInventory();
const planned = validateDocumentationInventory(inventory);
const sources = new Set([
  "index.html",
  "catalog.config.mjs",
  "catalog.tsconfig.json",
  "examples.json",
  ...planned.examples.flatMap((example) => example.sources.map(({ path }) => path)),
]);
for (const path of sources) {
  const target = join(work, path);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(join(documentationRoot, path), target);
}
const manifestPath = join(work, "package.json");
const legacyManifest = JSON.parse(readFileSync(join(documentationRoot, "package.json"), "utf8")) as {
  devDependencies: { vite: string; typescript: string };
};
const { vite, typescript } = legacyManifest.devDependencies;
writeFileSync(
  manifestPath,
  JSON.stringify(
    {
      name: "abgin-documentation-catalog",
      private: true,
      type: "module",
      scripts: {
        build: "tsc -p catalog.tsconfig.json && vite build --config catalog.config.mjs",
        preview: "vite preview --config catalog.config.mjs --host 127.0.0.1 --port 4315 --strictPort",
      },
      dependencies,
      devDependencies: { vite, typescript },
      overrides: { "@abgin/core": "$@abgin/core" },
    },
    null,
    2,
  ),
);

console.log(`Independent catalog: ${work}`);
function npm(args: string[]) {
  const options = { cwd: work, stdio: "inherit" } as const;
  if (process.platform === "win32") {
    // The Windows npm entry is a command script. Every argument comes from the fixed commands below.
    execFileSync("cmd.exe", ["/d", "/c", "npm", ...args], options);
  } else {
    execFileSync("npm", args, options);
  }
}
npm(["install", "--no-audit", "--no-fund", ...(process.argv.includes("--offline") ? ["--offline"] : [])]);

const installed = packages.map(({ name, sha256, integrity, files }) => {
  for (const [file, contents] of files) {
    if (!contents.equals(readFileSync(join(work, "node_modules", name, file))))
      throw new Error(`Installed ${name}/${file} differs from the accepted package`);
  }
  return { name, sha256, integrity, distributionFiles: files.length };
});
const packageLock = JSON.parse(readFileSync(join(work, "package-lock.json"), "utf8")) as {
  packages: Record<string, { integrity?: string; resolved?: string }>;
};
for (const { name, integrity } of installed) {
  const entries = Object.entries(packageLock.packages).filter(([path]) => path.endsWith(`node_modules/${name}`));
  const entry = entries[0]?.[1];
  if (
    entries.length !== 1 ||
    entry?.integrity !== integrity ||
    entry.resolved !== dependencies[name]!.replace("file:./", "file:")
  )
    throw new Error(`Expected one physical installation of ${name} from the reviewed local tarball`);
}

const verified = validateDocumentationInventory(inventory, manifestPath, work);
if (JSON.stringify(verified) !== JSON.stringify(planned))
  throw new Error("The workspace and packed example inventories differ");
npm(["run", "build"]);
writeFileSync(
  join(work, "verification.json"),
  JSON.stringify({ packageRevision: reference.commitSha, installed, inventory: verified }, null, 2),
);
console.log(
  `Built ${String(verified.componentCount)} component specimens. Start the server with npm run preview in the consumer.`,
);
