import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { resolve } from "node:path";

export interface SourceIdentity {
  revision: string;
  tree: string;
}

interface GitEntry {
  mode: string;
  gitObject: string;
}

export interface SourceProof {
  version: 2;
  commits: Record<string, string>;
  trees: Record<string, string>;
  packageTrees?: Record<string, string>;
}

const gitId = /^[a-f0-9]{40}$/;
const gitModes = new Set(["40000", "100644", "100755", "120000", "160000"]);

export function gitObjectId(type: "commit" | "tree" | "blob", bytes: Buffer) {
  return createHash("sha1").update(`${type} ${bytes.length}\0`).update(bytes).digest("hex");
}

export function gitReader(repository: string) {
  return (args: readonly string[], input?: Buffer) =>
    execFileSync("git", ["--no-optional-locks", "--no-replace-objects", "-C", resolve(repository), ...args], {
      input,
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["pipe", "pipe", "pipe"],
    });
}

export type GitReader = ReturnType<typeof gitReader>;

function commitTree(bytes: Buffer) {
  return /^tree ([a-f0-9]{40})\n/.exec(bytes.subarray(0, 46).toString("ascii"))?.[1];
}

export function verifyGitIdentity(git: GitReader, { revision, tree }: SourceIdentity) {
  if (!gitId.test(revision) || !gitId.test(tree)) {
    throw new Error("Supply immutable documentation and package commit and tree IDs.");
  }
  let bytes: Buffer;
  try {
    bytes = git(["cat-file", "commit", revision]);
  } catch (cause) {
    throw new Error(`The approved Core commit ${revision} is unavailable.`, { cause });
  }
  if (gitObjectId("commit", bytes) !== revision || commitTree(bytes) !== tree) {
    throw new Error(`The approved Core commit ${revision} does not identify tree ${tree}.`);
  }
  return bytes;
}

function captureTrees(git: GitReader, root: string) {
  const ids = new Set([root]);
  const listing = git(["ls-tree", "-r", "-t", "-z", root]).toString("utf8");
  for (const entry of listing.split("\0")) {
    const match = /^040000 tree ([a-f0-9]{40})\t/.exec(entry);
    if (match) ids.add(match[1]!);
  }
  return Object.fromEntries([...readGitObjects(git, "tree", ids)].map(([id, bytes]) => [id, bytes.toString("base64")]));
}

export function readGitObjects(git: GitReader, type: "tree" | "blob", ids: Set<string>) {
  const sorted = [...ids].sort();
  if (!sorted.length) return new Map<string, Buffer>();
  if (sorted.some((id) => !gitId.test(id))) throw new Error("Invalid immutable Git object ID.");
  const output = git(["cat-file", "--batch"], Buffer.from(sorted.join("\n") + "\n"));
  const objects = new Map<string, Buffer>();
  let cursor = 0;
  for (const id of sorted) {
    const lineEnd = output.indexOf(10, cursor);
    const header = /^([a-f0-9]{40}) (tree|blob) (\d+)$/.exec(output.toString("ascii", cursor, lineEnd));
    if (lineEnd < 0 || header?.[1] !== id || header[2] !== type) {
      throw new Error(`Unable to read approved Git ${type} ${id}.`);
    }
    const end = lineEnd + 1 + Number(header[3]);
    if (output[end] !== 10) throw new Error(`Truncated Git ${type} ${id}.`);
    objects.set(id, output.subarray(lineEnd + 1, end));
    cursor = end + 1;
  }
  if (cursor !== output.length) throw new Error("Git returned unexpected object bytes.");
  return objects;
}

export function captureSourceProof(git: GitReader, pkg: SourceIdentity, docs: SourceIdentity): SourceProof {
  const packageCommit = verifyGitIdentity(git, pkg);
  const documentationCommit = verifyGitIdentity(git, docs);
  const entries = new Map([
    [pkg.revision, packageCommit],
    [docs.revision, documentationCommit],
  ]);
  const commits = Object.fromEntries([...entries.keys()].sort().map((id) => [id, entries.get(id)!.toString("base64")]));
  return {
    version: 2,
    commits,
    trees: captureTrees(git, docs.tree),
    ...(pkg.tree !== docs.tree && { packageTrees: captureTrees(git, pkg.tree) }),
  };
}

function record(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function rawObject(records: Record<string, unknown>, type: "commit" | "tree", id: string) {
  const encoded = Object.hasOwn(records, id) ? records[id] : undefined;
  if (typeof encoded !== "string") throw new Error(`Missing portable Git ${type} ${id}.`);
  const bytes = Buffer.from(encoded, "base64");
  if (bytes.toString("base64") !== encoded || gitObjectId(type, bytes) !== id) {
    throw new Error(`Portable Git ${type} bytes differ from ${id}.`);
  }
  return bytes;
}

function readTree(bytes: Buffer) {
  const entries = new Map<string, GitEntry>();
  for (let cursor = 0; cursor < bytes.length;) {
    const space = bytes.indexOf(32, cursor);
    const nul = bytes.indexOf(0, space + 1);
    if (space <= cursor || nul <= space + 1 || nul + 21 > bytes.length) {
      throw new Error("Invalid portable Git tree entry.");
    }
    const mode = bytes.subarray(cursor, space).toString("ascii");
    const raw = bytes.subarray(space + 1, nul);
    const name = raw.toString("utf8");
    if (
      !gitModes.has(mode) ||
      !Buffer.from(name).equals(raw) ||
      /[/\\:]/.test(name) ||
      raw.some((byte) => byte < 32) ||
      name === "." ||
      name === ".." ||
      entries.has(name)
    ) {
      throw new Error("Invalid or duplicate path in portable Git tree.");
    }
    entries.set(name, { mode, gitObject: bytes.subarray(nul + 1, nul + 21).toString("hex") });
    cursor = nul + 21;
  }
  return entries;
}

function treeLookup(records: unknown, root: string) {
  if (!record(records)) throw new Error("Invalid portable Git tree proof.");
  const treeRecords = records;
  const parsed = new Map<string, Map<string, GitEntry>>();
  function visit(id: string) {
    if (parsed.has(id)) return;
    const entries = readTree(rawObject(treeRecords, "tree", id));
    parsed.set(id, entries);
    for (const { mode, gitObject } of entries.values()) if (mode === "40000") visit(gitObject);
  }
  visit(root);
  if (Object.keys(records).length !== parsed.size) {
    throw new Error("Portable Git proof contains unexpected trees.");
  }
  return {
    find(path: string) {
      let entry: GitEntry | undefined = { mode: "40000", gitObject: root };
      for (const part of path.split("/")) {
        if (entry?.mode !== "40000") return undefined;
        entry = parsed.get(entry.gitObject)?.get(part);
      }
      return entry;
    },
    list(id: string) {
      return parsed.get(id);
    },
    files() {
      const files = new Map<string, GitEntry>();
      function walk(id: string, prefix: string) {
        for (const [name, entry] of parsed.get(id)!) {
          const path = prefix + name;
          if (entry.mode === "40000") walk(entry.gitObject, path + "/");
          else files.set(path, entry);
        }
      }
      walk(root, "");
      return files;
    },
  };
}

export function readSourceProof(proof: unknown, pkg: SourceIdentity, docs: SourceIdentity) {
  if (
    !record(proof) ||
    proof["version"] !== 2 ||
    !Object.keys(proof).every((key) => ["version", "commits", "trees", "packageTrees"].includes(key)) ||
    !record(proof["commits"]) ||
    Object.keys(proof["commits"]).length !== new Set([pkg.revision, docs.revision]).size
  ) {
    throw new Error("Invalid portable source proof version or identity coverage.");
  }
  for (const { revision, tree } of [pkg, docs]) {
    if (
      !gitId.test(revision) ||
      !gitId.test(tree) ||
      commitTree(rawObject(proof["commits"], "commit", revision)) !== tree
    ) {
      throw new Error("The portable Core commit does not identify its recorded tree.");
    }
  }
  const documentation = treeLookup(proof["trees"], docs.tree);
  if (pkg.tree === docs.tree) {
    if (Object.hasOwn(proof, "packageTrees")) throw new Error("Unexpected duplicate package source trees.");
    return { documentation, packageSource: documentation };
  }
  return { documentation, packageSource: treeLookup(proof["packageTrees"], pkg.tree) };
}

export function sourceBlob(git: GitReader, id: string) {
  if (!gitId.test(id)) throw new Error("Invalid immutable source blob ID.");
  return git(["cat-file", "blob", id]);
}
