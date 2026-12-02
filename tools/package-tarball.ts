import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

/** Reads the ordinary ustar file entries produced by pnpm pack. */
export function readPackageTarball(path: string) {
  return readPackageArchive(readFileSync(path), path);
}

export function readPackageArchive<B extends ArrayBufferLike>(bytes: Buffer<B>, label: string) {
  const tar = gunzipSync(bytes, { maxOutputLength: 64 * 1024 * 1024 });
  const files = new Map<string, Buffer<ArrayBuffer>>();
  const paths = new Set<string>();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let offset = 0;
  for (; offset + 512 <= tar.length;) {
    const header = tar.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) break;
    const field = (start: number, end: number): string => {
      const data = header.subarray(start, end);
      const endOfText = data.indexOf(0);
      if (endOfText === -1) return decoder.decode(data);
      if (data.subarray(endOfText).some((byte) => byte !== 0 && byte !== 32))
        throw new Error(`Malformed tar header in ${label}`);
      return decoder.decode(data.subarray(0, endOfText));
    };
    const name = field(0, 100);
    const prefix = field(345, 500);
    const member = prefix ? `${prefix}/${name}` : name;
    const start = offset + 512;
    const sizeField = field(124, 136).trim();
    const checksumField = field(148, 156).trim();
    const size = Number.parseInt(sizeField, 8);
    const checksum = header.reduce((sum, byte, index) => sum + (index >= 148 && index < 156 ? 32 : byte), 0);
    const type = field(156, 157);
    const sizeWithPadding = Math.ceil(size / 512) * 512;
    const nameInPackage = member.slice("package/".length).replace(/\/$/, "");
    if (
      !member.startsWith("package/") ||
      !nameInPackage ||
      nameInPackage
        .split("/")
        .some(
          (part) =>
            !/^[\w+-][\w+.-]*$/.test(part) ||
            part.endsWith(".") ||
            /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part),
        ) ||
      paths.has(nameInPackage.toLowerCase()) ||
      !/^[0-7]+$/.test(sizeField) ||
      !/^[0-7]+$/.test(checksumField) ||
      Number.parseInt(checksumField, 8) !== checksum ||
      !Number.isSafeInteger(size) ||
      size < 0 ||
      start + sizeWithPadding > tar.length ||
      !["", "0", "5"].includes(type) ||
      (type === "5" ? size !== 0 : member.endsWith("/")) ||
      Boolean(field(157, 257))
    )
      throw new Error(`Unsupported or duplicate tar entry ${member} in ${label}`);
    paths.add(nameInPackage.toLowerCase());
    if (type !== "5") {
      files.set(nameInPackage, tar.subarray(start, start + size));
    }
    offset = start + sizeWithPadding;
  }
  if (tar.length - offset < 1024 || tar.subarray(offset).some((byte) => byte !== 0))
    throw new Error(`Missing or invalid end of tar archive in ${label}`);
  if (!files.has("package.json")) throw new Error(`No package.json in ${label}`);
  return {
    bytes,
    files,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    integrity: `sha512-${createHash("sha512").update(bytes).digest("base64")}`,
  };
}
