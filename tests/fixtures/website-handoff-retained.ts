import { crc32 } from "node:zlib";
import { jsonBytes, sha256 } from "../../tools/website-handoff/contract.ts";

interface ZipEntry {
  path: string;
  bytes: Buffer;
  mode?: number;
}

/** Write a small, uncompressed test archive without a host-specific ZIP writer. */
export function fixtureZip(entries: readonly ZipEntry[]) {
  const contents: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  let directoryBytes = 0;
  for (const { path, bytes, mode = 0o100644 } of entries) {
    const name = Buffer.from(path);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(33, 12); // January 1, 1980.
    local.writeUInt32LE(crc32(bytes), 14);
    local.writeUInt32LE(bytes.length, 18);
    local.writeUInt32LE(bytes.length, 22);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50);
    central.writeUInt16LE(0x0314, 4); // Unix file attributes, ZIP 2.0.
    local.copy(central, 6, 4);
    central.writeUInt32LE((mode << 16) >>> 0, 38);
    central.writeUInt32LE(offset, 42);
    contents.push(local, name, bytes);
    directory.push(central, name);
    offset += local.length + name.length + bytes.length;
    directoryBytes += central.length + name.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directoryBytes, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...contents, ...directory, end]);
}

export function fixtureRetainedEntries(
  contextId: string,
  manifest: Buffer,
  releaseEvidence: Buffer,
  archives: ReadonlyMap<string, Buffer>,
) {
  return [
    { path: "website-handoff.json", bytes: manifest },
    { path: "release-evidence.json", bytes: releaseEvidence },
    {
      path: "context-binding.json",
      bytes: jsonBytes({ schemaVersion: 1, contextId, releaseManifestSha256: sha256(manifest) }),
    },
    ...[...archives].map(([path, bytes]) => ({ path, bytes })),
  ];
}
