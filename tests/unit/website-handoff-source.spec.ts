import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  validateCanonicalExamples,
  verifyDocumentation,
  verifyDocumentationScope,
  verifyPortableDocumentationScope,
} from "../../tools/website-handoff/source.ts";
import {
  captureMaintenanceProof,
  isSafeRepositoryPath,
  parseMaintenance,
  type MaintenanceEntry,
} from "../../tools/website-handoff/maintenance-scope.ts";
import { isSafePath } from "../../tools/website-handoff/contract.ts";
import {
  captureSourceProof,
  gitReader,
  readSourceProof,
  type SourceIdentity,
} from "../../tools/website-handoff/source-proof.ts";

const temporary: string[] = [];

function scratch() {
  const root = mkdtempSync(join(tmpdir(), "abgin-handoff-source-test-"));
  temporary.push(root);
  return root;
}

afterEach(() => {
  for (const root of temporary.splice(0)) rmSync(root, { recursive: true, force: true });
});

function repository() {
  const root = scratch();
  const gitDirectory = join(root, ".git");
  const isolated = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name)));
  const git = (...args: string[]) =>
    execFileSync(
      "git",
      [
        "-C",
        root,
        "--git-dir",
        gitDirectory,
        "--work-tree",
        root,
        "-c",
        "user.name=Documentation fixture",
        "-c",
        "user.email=fixture@example.invalid",
        ...args,
      ],
      { env: isolated, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    ).trim();
  git("init", "--template=", "-b", "fixture");
  if (realpathSync.native(git("rev-parse", "--absolute-git-dir")) !== realpathSync.native(gitDirectory)) {
    throw new Error("Expected a disposable fixture Git index.");
  }
  function write(path: string, value: string) {
    const file = join(root, path);
    if (relative(root, file).startsWith("..")) throw new Error("Invalid fixture path.");
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, value);
  }
  function commit(message: string, staged = false): SourceIdentity {
    if (!staged) git("add", "--", ".");
    git("commit", "--no-gpg-sign", "-m", message);
    const revision = git("rev-parse", "HEAD");
    return { revision, tree: git("rev-parse", revision + "^{tree}") };
  }
  write("CHANGELOG.md", "# Changelog\n\n## Unreleased\n");
  write("docs/INSTALLATION.md", "# Installation\n");
  write("packages/ui/README.md", "# UI\n");
  write("packages/ui/src/index.ts", "export const message = 'packed';\n");
  write("package.json", '{"name":"fixture","private":true,"scripts":{"build":"node build.mjs"}}\n');
  const packageSource = commit("Package source proof");
  write("docs/INSTALLATION.md", "# Reviewed installation readiness\n");
  const previousDocumentation = commit("Prior docs proof");
  return { root, git, write, commit, packageSource, previousDocumentation };
}

function scopeInput(fixture: ReturnType<typeof repository>, documentation: SourceIdentity, changedPaths: string[]) {
  const git = gitReader(fixture.root);
  return {
    packageSource: fixture.packageSource,
    previousDocumentation: fixture.previousDocumentation,
    documentation,
    changedPaths,
    previousProof: captureSourceProof(git, fixture.packageSource, fixture.previousDocumentation),
    proof: captureSourceProof(git, fixture.packageSource, documentation),
  };
}

// A disposable Git repository and multiple raw object checks can exceed five seconds on Windows.
describe("approved documentation source and scope", { timeout: 30_000 }, () => {
  it("verifies immutable Git objects and reproduces the package, prior and proposed diff without Git", () => {
    const fixture = repository();
    fixture.write("docs/INSTALLATION.md", "# Installation\n\nReviewed fixture change.\n");
    fixture.write("packages/ui/README.md", "# UI\n\nReviewed guide update.\n");
    const documentation = fixture.commit("Proposed docs proof");
    const paths = ["packages/ui/README.md", "docs/INSTALLATION.md"];
    const input = scopeInput(fixture, documentation, paths);
    const local = verifyDocumentationScope(
      fixture.root,
      fixture.packageSource,
      fixture.previousDocumentation,
      documentation,
      paths,
    );
    expect(verifyPortableDocumentationScope(input)).toEqual(local);
    expect(local.packageToPrevious).toEqual(["docs/INSTALLATION.md"]);
    expect(local.previousToProposed).toEqual(["docs/INSTALLATION.md", "packages/ui/README.md"]);
    expect(local.packageToProposed).not.toContain("packages/ui/src/index.ts");
    rmSync(fixture.root, { recursive: true });
    expect(verifyPortableDocumentationScope(input)).toEqual(local);
  });

  it("rejects runtime files even when the approval input lists them", () => {
    const fixture = repository();
    const path = "packages/ui/src/index.ts";
    fixture.write(path, "export const message = 'unapproved';\n");
    const documentation = fixture.commit("Change a runtime file");
    expect(() =>
      verifyDocumentationScope(fixture.root, fixture.packageSource, fixture.previousDocumentation, documentation, [
        path,
      ]),
    ).toThrow(/documentation-only revision cannot change/);
    expect(() => verifyPortableDocumentationScope(scopeInput(fixture, documentation, [path]))).toThrow(
      /documentation-only revision cannot change/,
    );
  });

  it("rejects incomplete or extra reviewed changes and mutable or mismatched identities", () => {
    const fixture = repository();
    fixture.write("docs/INSTALLATION.md", "# Updated documentation\n");
    const documentation = fixture.commit("Documentation source changes");
    const validate = (target: SourceIdentity, paths: string[]) =>
      verifyDocumentationScope(fixture.root, fixture.packageSource, fixture.previousDocumentation, target, paths);
    expect(() => validate(documentation, [])).toThrow(/approval record/);
    expect(() => validate(documentation, ["../docs/INSTALLATION.md"])).toThrow(/approval record/);
    expect(() => validate({ ...documentation, revision: "HEAD" }, ["docs/INSTALLATION.md"])).toThrow(/immutable/);
    expect(() => validate({ ...documentation, tree: fixture.packageSource.tree }, ["docs/INSTALLATION.md"])).toThrow(
      /does not identify tree/,
    );
    expect(() => validate(fixture.packageSource, [])).toThrow(/must descend/);
  });

  it("rejects altered portable tree bytes and files that do not match approved Git blobs", () => {
    const fixture = repository();
    const input = scopeInput(fixture, fixture.previousDocumentation, []);
    const proof = structuredClone(input.proof);
    proof.trees[input.documentation.tree] = Buffer.from("tampered tree").toString("base64");
    expect(() => readSourceProof(proof, input.packageSource, input.documentation)).toThrow(/bytes differ/);
    const source = scratch();
    writeFileSync(join(source, "CHANGELOG.md"), "Tampered documentation bytes");
    expect(() =>
      verifyDocumentation(
        {
          ...input,
          inventory: {},
          approvedPackages: new Map(),
          frameworkVersion: "0.1.0",
          releaseStatus: "candidate",
        },
        source,
      ),
    ).toThrow(/differs? from the approved Git blob/);
    writeFileSync(join(source, "internal-notes.txt"), "Disallowed source");
    expect(() =>
      verifyDocumentation(
        {
          ...input,
          inventory: {},
          approvedPackages: new Map(),
          frameworkVersion: "0.1.0",
          releaseStatus: "candidate",
        },
        source,
      ),
    ).toThrow(/Unapproved portable source path/);
  });

  it("authenticates both Changelog blobs and allows changes to Unreleased only", () => {
    const fixture = repository();
    const prior = "# Changelog\n\n## Unreleased\n\nOne note.\n\n## 0.1.0 candidate\n\nPreserved.\n";
    fixture.write("CHANGELOG.md", prior);
    const previousDocumentation = fixture.commit("Approve Changelog fixture baseline");
    const approvedFixture = { ...fixture, previousDocumentation };
    const changed = prior.replace("One note.", "Updated draft note.");
    fixture.write("CHANGELOG.md", changed);
    const proposed = fixture.commit("Change only Unreleased");
    const options = scopeInput(approvedFixture, proposed, ["CHANGELOG.md"]);
    expect(() => verifyPortableDocumentationScope(options)).toThrow(/requires both approved Git blobs/);
    expect(
      verifyPortableDocumentationScope({
        ...options,
        previousChangelog: Buffer.from(prior),
        changelog: Buffer.from(changed),
      }).previousToProposed,
    ).toEqual(["CHANGELOG.md"]);
    const promoted = changed.replace("Preserved.", "Changed existing release.");
    fixture.write("CHANGELOG.md", promoted);
    const rewritten = fixture.commit("Change an approved release note");
    expect(() =>
      verifyPortableDocumentationScope({
        ...scopeInput(approvedFixture, rewritten, ["CHANGELOG.md"]),
        previousChangelog: Buffer.from(prior),
        changelog: Buffer.from(promoted),
      }),
    ).toThrow(/only change the Unreleased Changelog section/);
  });
});

const workflow = ".github/workflows/website-handoff.yml";
const tooling = "tools/website-handoff/review.ts";
const guide = "docs/INSTALLATION.md";

function maintenanceEntry(
  fixture: ReturnType<typeof repository>,
  path: string,
  previous: SourceIdentity,
  proposed: SourceIdentity,
): MaintenanceEntry {
  const entry = ({ tree }: SourceIdentity) => {
    const listing = fixture.git("ls-tree", tree, "--", path);
    if (!listing) return null;
    const [mode, , gitObject] = listing.split("\t")[0]!.split(" ");
    return { mode: mode!, gitObject: gitObject! };
  };
  return { path, package: entry(fixture.packageSource), previous: entry(previous), proposed: entry(proposed) };
}

function scopes(
  fixture: ReturnType<typeof repository>,
  previousDocumentation: SourceIdentity,
  proposed: SourceIdentity,
  changedPaths: string[],
  maintenance: MaintenanceEntry[] = [],
) {
  const input = {
    ...scopeInput({ ...fixture, previousDocumentation }, proposed, changedPaths),
    maintenance,
    maintenanceProof: captureMaintenanceProof(gitReader(fixture.root), maintenance),
  };
  return {
    local: () =>
      verifyDocumentationScope(
        fixture.root,
        fixture.packageSource,
        previousDocumentation,
        proposed,
        changedPaths,
        maintenance,
      ),
    portable: () => verifyPortableDocumentationScope(input),
    input,
  };
}

describe("reviewed maintenance across documentation handoffs", { timeout: 60_000 }, () => {
  it("authenticates successive reviews and rejects changed workflow bytes at a previously approved path", () => {
    const fixture = repository();
    const browserTest = "tests/browser/overlays.e2e.ts";
    const initial = fixture.previousDocumentation;
    fixture.write(workflow, "name: Initial fixture review workflow\n");
    fixture.commit("First approved maintenance");
    fixture.write(guide, "# First compatible guide update\n");
    const first = fixture.commit("First documentation correction");

    const approved = maintenanceEntry(fixture, workflow, initial, first);
    const firstScope = scopes(fixture, initial, first, [guide], [approved]);
    expect(firstScope.local().previousToProposed).toEqual([workflow, guide]);
    expect(firstScope.portable()).toEqual(firstScope.local());

    fixture.write(guide, "# Next compatible guide update\n");
    const second = fixture.commit("Second documentation correction");
    const carried = maintenanceEntry(fixture, workflow, first, second);
    const secondScope = scopes(fixture, first, second, [guide], [carried]);
    expect(secondScope.local().previousToProposed).toEqual([guide]);
    expect(secondScope.portable()).toEqual(secondScope.local());

    fixture.write(workflow, "name: Revised fixture workflow\n");
    fixture.write(tooling, "export const fixture = true;\n");
    fixture.write(browserTest, "// Wait for the overlay to finish opening.\n");
    fixture.commit("Second approved maintenance");
    fixture.write(guide, "# Third compatible guide update\n");
    const third = fixture.commit("Third documentation correction");
    const stale = scopes(fixture, second, third, [guide], [carried]);
    expect(stale.local).toThrow(/differs from the actual Git entries/);
    expect(stale.portable).toThrow(/differs from the actual Git entries/);
    const updated = [workflow, browserTest, tooling].map((path) => maintenanceEntry(fixture, path, second, third));
    const thirdScope = scopes(fixture, second, third, [guide], updated);
    expect(thirdScope.local().packageToProposed).toEqual([workflow, guide, browserTest, tooling]);
    expect(thirdScope.portable()).toEqual(thirdScope.local());
    rmSync(fixture.root, { recursive: true });
    expect(thirdScope.portable().previousToProposed).toEqual([workflow, guide, browserTest, tooling]);
  });

  it("rejects unapproved CI or tooling and ignores a self-approval in the proposed source", () => {
    const fixture = repository();
    const check = (path: string, value: string) => {
      fixture.write(path, value);
      const proposed = fixture.commit("Change a file without independent maintenance evidence");
      const proof = scopes(fixture, fixture.previousDocumentation, proposed, []);
      expect(proof.local).toThrow(/without exact maintenance approval/);
      expect(proof.portable).toThrow(/without exact maintenance approval/);
      fixture.git("reset", "--hard", fixture.previousDocumentation.revision);
    };
    check(".github/workflows/ci.yml", "name: Unreviewed fixture CI\n");
    check("tests/browser/overlays.e2e.ts", "// Unreviewed test edit.\n");
    check(tooling, "export const fixture = true;\n");
    check("docs/website-handoff/approvals/self-approved.json", '{"approved":true}\n');
    check("README.md", "# A historically used filename is insufficient\n");
    check("packages/ui/package.json", '{"name":"@abgin/ui","private":false,"version":"9.9.9"}\n');
    const stale = scopes(fixture, fixture.previousDocumentation, fixture.packageSource, []);
    expect(stale.local).toThrow(/must descend/);
    fixture.git("checkout", "--detach", fixture.packageSource.revision);
    fixture.write(guide, "# Valid edit on a divergent branch\n");
    const divergent = fixture.commit("Documentation before predecessor");
    expect(scopes(fixture, fixture.previousDocumentation, divergent, [guide]).local).toThrow(/must descend/);
  });

  it("requires exact records for additions, removals, renames and executable-bit changes", () => {
    const fixture = repository();
    const initial = fixture.previousDocumentation;
    fixture.write(tooling, "export const fixture = true;\n");
    const add = fixture.commit("Approve an added tooling file");
    const added = maintenanceEntry(fixture, tooling, initial, add);
    expect(scopes(fixture, initial, add, [], [added]).local().previousToProposed).toEqual([tooling]);
    fixture.git("update-index", "--chmod=+x", tooling);
    const executable = fixture.commit("Change executable mode", true);
    const staleMode = { ...added, previous: added.proposed };
    expect(scopes(fixture, add, executable, [], [staleMode]).local).toThrow(/differs from the actual Git entries/);
    const executableReview = maintenanceEntry(fixture, tooling, add, executable);
    expect(scopes(fixture, add, executable, [], [executableReview]).portable().previousToProposed).toEqual([tooling]);
    const renamed = "tools/website-handoff/renamed.ts";
    fixture.git("mv", tooling, renamed);
    const rename = fixture.commit("Rename fixture tool", true);
    const removed = maintenanceEntry(fixture, tooling, executable, rename);
    expect(scopes(fixture, executable, rename, [], [removed]).local).toThrow(/without exact maintenance approval/);
    const records = [removed, maintenanceEntry(fixture, renamed, executable, rename)];
    expect(scopes(fixture, executable, rename, [], records).portable().previousToProposed).toEqual([renamed, tooling]);
    // The test stages the executable bit directly, so the fixture file can still have mode 0644.
    fixture.git("rm", "-f", "--", renamed);
    const deleteFile = fixture.commit("Delete fixture tool", true);
    expect(scopes(fixture, rename, deleteFile, [], records).local).toThrow(/differs from the actual Git entries/);
    expect(
      scopes(fixture, rename, deleteFile, [], [maintenanceEntry(fixture, renamed, rename, deleteFile)]).portable()
        .previousToProposed,
    ).toEqual([renamed]);
  });

  it("rejects symlinks, submodules, case aliases and unsafe repository path spellings", () => {
    expect(isSafeRepositoryPath(workflow)).toBe(true);
    expect(isSafePath(workflow)).toBe(false);
    for (const path of [".github//ci.yml", ".github/../ci.yml", "C:/file", "/file", "tools/con.txt", "a\\b"]) {
      expect(isSafeRepositoryPath(path)).toBe(false);
      expect(() => parseMaintenance([{ path, package: null, previous: null, proposed: null }])).toThrow(
        /reviewed maintenance path/,
      );
    }
    expect(() =>
      parseMaintenance([{ path: "tests/browser/other.e2e.ts", package: null, previous: null, proposed: null }]),
    ).toThrow(/forbidden reviewed maintenance path/);

    const fixture = repository();
    const initial = fixture.previousDocumentation;
    const blob = fixture.git("rev-parse", initial.revision + ":" + guide);
    for (const [mode, id] of [
      ["120000", blob],
      ["160000", initial.revision],
    ] as const) {
      fixture.git("update-index", "--add", "--cacheinfo", `${mode},${id},${tooling}`);
      const altered = fixture.commit("Unexpected Git member type", true);
      const bad = scopes(fixture, initial, altered, []);
      expect(bad.local).toThrow(/symlink or submodule/);
      expect(bad.portable).toThrow(/symlink or submodule/);
      fixture.git("reset", "--hard", initial.revision);
    }
    fixture.git("-c", "core.ignorecase=false", "update-index", "--add", "--cacheinfo", `100644,${blob},${tooling}`);
    fixture.git(
      "-c",
      "core.ignorecase=false",
      "update-index",
      "--add",
      "--cacheinfo",
      `100644,${blob},tools/website-handoff/Review.ts`,
    );
    const collision = fixture.commit("Introduce a case alias", true);
    expect(scopes(fixture, initial, collision, []).local).toThrow(/case-insensitive Git path collision/i);
    expect(scopes(fixture, initial, collision, []).portable).toThrow(/case-insensitive Git path collision/i);
  });

  it("enforces authenticated root manifest semantics even when maintenance is reviewed", () => {
    const fixture = repository();
    const initial = fixture.previousDocumentation;
    const path = "package.json";
    fixture.write(
      path,
      JSON.stringify({
        name: "fixture",
        private: true,
        scripts: {
          build: "node build.mjs",
          "handoff:prepare": "node tools/website-handoff/cli.ts prepare",
        },
      }),
    );
    const proposed = fixture.commit("Review a handoff script");
    const review = [maintenanceEntry(fixture, path, initial, proposed)];
    const valid = scopes(fixture, initial, proposed, [], review);
    expect(valid.portable()).toEqual(valid.local());
    const corrupted = structuredClone(valid.input.maintenanceProof)!;
    const key = Object.keys(corrupted)[0]!;
    corrupted[key] = Buffer.from("tampered root manifest").toString("base64");
    expect(() => verifyPortableDocumentationScope({ ...valid.input, maintenanceProof: corrupted })).toThrow(
      /does not match the reviewed Git blob/,
    );
    expect(() => verifyPortableDocumentationScope({ ...valid.input, maintenanceProof: null })).toThrow(
      /root package maintenance proof/,
    );
    fixture.write(
      path,
      JSON.stringify({
        name: "fixture",
        private: false,
        dependencies: { unreviewed: "^1.0.0" },
        scripts: { build: "node altered-build.mjs" },
      }),
    );
    const incompatible = fixture.commit("Alter package compatibility");
    const bad = scopes(fixture, proposed, incompatible, [], [maintenanceEntry(fixture, path, proposed, incompatible)]);
    expect(bad.local).toThrow(/can only modify handoff scripts/);
    expect(bad.portable).toThrow(/can only modify handoff scripts/);
    expect(() =>
      parseMaintenance([
        {
          path: "packages/ui/package.json",
          package: null,
          previous: null,
          proposed: null,
        },
      ]),
    ).toThrow(/forbidden reviewed maintenance path/);
  });
});

describe("canonical example source paths", () => {
  function validate(sources: string[]) {
    const root = scratch();
    const inventory = {
      version: 1,
      examples: [
        {
          id: "button",
          page: "button.html",
          sources,
          components: { button: { anchor: "button", interaction: "native" } },
        },
      ],
    };
    const source = new Map([
      ["examples/documentation/examples.json", JSON.stringify(inventory)],
      ["examples/documentation/index.html", "<main>Canonical examples</main>"],
      ["examples/documentation/button.html", '<button id="button" class="btn">Example</button>'],
    ]);
    return validateCanonicalExamples(
      (path) => {
        const contents = source.get(path);
        if (contents === undefined) throw new Error(`Fixture source missing ${path}`);
        return Buffer.from(contents);
      },
      root,
      join(root, "package.json"),
      { frameworkVersion: "0.1.0", releaseStatus: "candidate" },
      new Map(),
      new Set(),
    );
  }

  it("rejects traversal before reading an example source", () => {
    expect(() => validate(["../private.ts"])).toThrow(/invalid canonical example record or source path/i);
  });

  it("requires every approved example and companion file", () => {
    expect(() => validate(["src/missing.js"])).toThrow(/missing examples\/documentation\/src\/missing.js/i);
  });
});
