import { equal, ok } from "node:assert/strict";
import { lstatSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { parseApproval } from "./approval.ts";
import { CORE_REPOSITORY, WEBSITE_REPOSITORY, canonicalJson, gitHash, sha256 } from "./contract.ts";
import { readScopeTree } from "./maintenance-scope.ts";
import { readCandidateArchives, verifyPackageSet } from "./packages.ts";
import { gitReader } from "./source-proof.ts";
import { isPublicSource, verifyDocumentationScope } from "./source.ts";
import { readZipDirectory, readZipEntry } from "./zip.mjs";

export function prepareCandidateApproval({
  repository,
  archive,
  candidateDigest,
  previous,
  proposed,
  reviewReference,
  rehearsal = false,
}) {
  const stat = lstatSync(archive);
  ok(stat.isFile() && stat.size <= 64 * 1024 * 1024, "Expected a bounded candidate ZIP.");
  const bytes = readFileSync(archive);
  equal(sha256(bytes), candidateDigest, "The candidate differs from the independently reviewed SHA-256.");
  const member = readZipDirectory(bytes, 64 * 1024 * 1024).get("candidate-baseline.json");
  ok(member, "The candidate is missing its baseline record.");
  const baseline = JSON.parse(readZipEntry(member).toString("utf8"));
  const git = gitReader(repository);
  function identity(revision) {
    ok(typeof revision === "string" && gitHash.test(revision), "Use exact immutable Core revisions.");
    return {
      revision,
      tree: git(["rev-parse", revision + "^{tree}"])
        .toString("utf8")
        .trim(),
    };
  }
  const identities = {
    package: identity(baseline.packageSource?.revision),
    previous: identity(previous ?? baseline.documentationSource?.revision),
    proposed: identity(proposed),
  };
  const trees = Object.fromEntries(
    Object.entries(identities).map(([label, source]) => [label, readScopeTree(git, source.tree)]),
  );
  const changedPaths = [];
  const maintenance = [];
  for (const path of new Set(Object.values(trees).flatMap((tree) => [...tree.keys()])).values()) {
    const row = {
      path,
      package: trees.package.get(path) ?? null,
      previous: trees.previous.get(path) ?? null,
      proposed: trees.proposed.get(path) ?? null,
    };
    const currentChanged = canonicalJson(row.previous) !== canonicalJson(row.proposed);
    if (isPublicSource(path)) {
      if (currentChanged) changedPaths.push(path);
    } else if (currentChanged || canonicalJson(row.package) !== canonicalJson(row.previous)) {
      maintenance.push(row);
    }
  }
  ok(changedPaths.length > 0, "The proposed revision has no public documentation changes.");
  const record = parseApproval({
    schemaVersion: 2,
    mode: "documentation",
    releaseStatus: "candidate",
    sourceRepository: CORE_REPOSITORY,
    targetRepository: WEBSITE_REPOSITORY,
    frameworkVersion: baseline.frameworkVersion,
    intendedVersionContext: "candidate",
    approvalReference: reviewReference,
    packageSource: identities.package,
    packageArtifactReference: { kind: "candidate-zip", sha256: candidateDigest, packages: baseline.packages },
    documentation: { previous: identities.previous, proposed: identities.proposed, changedPaths, maintenance },
  });
  verifyPackageSet(readCandidateArchives(archive, record, rehearsal ? "rehearsal" : "official"), record);
  verifyDocumentationScope(
    repository,
    identities.package,
    identities.previous,
    identities.proposed,
    changedPaths,
    maintenance,
  );
  return record;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const { values } = parseArgs({
      options: {
        archive: { type: "string" },
        sha256: { type: "string" },
        previous: { type: "string" },
        proposed: { type: "string" },
        review: { type: "string" },
        out: { type: "string" },
      },
    });
    ok(
      values.archive && values.sha256 && values.proposed && values.review && values.out,
      "Provide --archive, --sha256, --proposed, --review and --out. Add --previous for a subsequent handoff.",
    );
    const record = prepareCandidateApproval({
      repository: fileURLToPath(new URL("../../", import.meta.url)),
      archive: values.archive,
      candidateDigest: values.sha256,
      previous: values.previous,
      proposed: values.proposed,
      reviewReference: values.review,
    });
    const bytes = JSON.stringify(record, null, 2) + "\n";
    writeFileSync(values.out, bytes, { flag: "wx" });
    console.log(
      `Review ${record.documentation.changedPaths.length} changed documentation paths and ${record.documentation.maintenance.length} maintenance entries.`,
    );
    console.log(`Record SHA-256 ${sha256(bytes)}. Independent approval is still required.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "The approval input could not be prepared.");
    process.exitCode = 1;
  }
}
