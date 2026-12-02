import { crc32 } from "node:zlib";
import { assert, isSafePath } from "./contract.ts";

/** Write a deterministic, uncompressed ZIP of regular files. Candidate tarballs are already compressed. */
export function candidateZip(files: ReadonlyMap<string, Buffer>) {
  const entries = [...files].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  assert(entries.length > 0 && entries.length < 65535, "Invalid candidate ZIP entry count.");
  assert(new Set(entries.map(([name]) => name.toLowerCase())).size === entries.length, "Duplicate candidate ZIP path.");

  const localRecords: Buffer[] = [];
  const centralRecords: Buffer[] = [];
  let localOffset = 0;
  for (const [name, bytes] of entries) {
    assert(isSafePath(name), `Invalid candidate ZIP path ${name}.`);
    const path = Buffer.from(name, "ascii");
    const digest = crc32(bytes);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(33, 12); // DOS date 1980-01-01. Time, flags and compression method are zero.
    local.writeUInt32LE(digest, 14);
    local.writeUInt32LE(bytes.length, 18);
    local.writeUInt32LE(bytes.length, 22);
    local.writeUInt16LE(path.length, 26);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x0314, 4); // Unix producer.
    local.copy(central, 6, 4, 30);
    central.writeUInt32LE(0o100644 * 65536, 38);
    central.writeUInt32LE(localOffset, 42);
    localRecords.push(local, path, bytes);
    centralRecords.push(central, path);
    localOffset += local.length + path.length + bytes.length;
  }
  const directory = Buffer.concat(centralRecords);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(localOffset, 16);
  return Buffer.concat([...localRecords, directory, end]);
}
