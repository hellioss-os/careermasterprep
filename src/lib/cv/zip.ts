import { crc32, deflateRawSync, inflateRawSync } from "node:zlib";

/**
 * A small reader for the zip files that Word writes. It checks the declared sizes before unpacking
 * anything, and replaces one entry without touching the bytes of the others.
 */
export class ZipError extends Error {}

export const ZIP_LIMITS = { entries: 2000, totalBytes: 60 * 1024 * 1024 };

type Entry = {
  name: string;
  method: number;
  compressedSize: number;
  size: number;
  crc: number;
  /** Offset of the local header, and of this entry's record in the central directory. */
  local: number;
  central: number;
};
export type Zip = { buffer: Buffer; entries: Entry[]; directory: number; end: number };

export function openZip(bytes: Uint8Array): Zip {
  const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  try {
    return read(buffer);
  } catch (error) {
    if (error instanceof RangeError) throw new ZipError("The file is damaged.");
    throw error;
  }
}

function read(buffer: Buffer): Zip {
  let end = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 22 - 0xffff); i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50 && i + 22 + buffer.readUInt16LE(i + 20) === buffer.length) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new ZipError("The file is damaged.");
  const count = buffer.readUInt16LE(end + 10);
  const directory = buffer.readUInt32LE(end + 16);
  if (buffer.readUInt16LE(end + 4) !== 0 || count !== buffer.readUInt16LE(end + 8) || count === 0xffff || directory === 0xffffffff) {
    throw new ZipError("The file uses a zip format this app does not read.");
  }
  if (count > ZIP_LIMITS.entries) throw new ZipError("The file has too many parts.");

  const entries: Entry[] = [];
  const names = new Set<string>();
  let total = 0;
  let at = directory;
  for (let i = 0; i < count; i++) {
    if (buffer.readUInt32LE(at) !== 0x02014b50) throw new ZipError("The file is damaged.");
    const flags = buffer.readUInt16LE(at + 8);
    const nameLength = buffer.readUInt16LE(at + 28);
    const entry: Entry = {
      name: buffer.toString("utf8", at + 46, at + 46 + nameLength),
      method: buffer.readUInt16LE(at + 10),
      crc: buffer.readUInt32LE(at + 16),
      compressedSize: buffer.readUInt32LE(at + 20),
      size: buffer.readUInt32LE(at + 24),
      local: buffer.readUInt32LE(at + 42),
      central: at,
    };
    if (flags & 1) throw new ZipError("The file is password protected.");
    if (entry.size === 0xffffffff || entry.compressedSize === 0xffffffff || (entry.method !== 0 && entry.method !== 8)) {
      throw new ZipError("The file uses a zip format this app does not read.");
    }
    // Two parts with one name could show this app one text and Word another.
    const key = entry.name.replace(/\\/g, "/").toLowerCase();
    if (names.has(key)) throw new ZipError("The file is damaged.");
    names.add(key);
    total += entry.size;
    if (total > ZIP_LIMITS.totalBytes) throw new ZipError("The file is too large when unpacked.");
    entries.push(entry);
    at += 46 + nameLength + buffer.readUInt16LE(at + 30) + buffer.readUInt16LE(at + 32);
  }
  if (at > end) throw new ZipError("The file is damaged.");
  return { buffer, entries, directory, end };
}

export const hasEntry = (zip: Zip, name: string) => zip.entries.some((e) => e.name === name);

export function readEntry(zip: Zip, name: string): Buffer {
  const entry = zip.entries.find((e) => e.name === name);
  if (!entry) throw new ZipError("A part of the file is missing.");
  const { buffer } = zip;
  if (entry.local + 30 > buffer.length || buffer.readUInt32LE(entry.local) !== 0x04034b50) throw new ZipError("The file is damaged.");
  const from = entry.local + 30 + buffer.readUInt16LE(entry.local + 26) + buffer.readUInt16LE(entry.local + 28);
  const packed = buffer.subarray(from, from + entry.compressedSize);
  let data: Buffer;
  try {
    // The declared size is only a claim. Unpacking stops as soon as the content is longer.
    data = entry.method === 0 ? packed : inflateRawSync(packed, { maxOutputLength: Math.max(1, entry.size) });
  } catch {
    throw new ZipError("The file is damaged.");
  }
  if (data.length !== entry.size || crc32(data) !== entry.crc) throw new ZipError("The file is damaged.");
  return data;
}

/** A new zip in which only `name` differs. Every other entry keeps its exact bytes. */
export function replaceEntry(zip: Zip, name: string, data: Uint8Array): Buffer {
  const { buffer, entries, directory, end } = zip;
  const entry = entries.find((e) => e.name === name);
  if (!entry) throw new ZipError("A part of the file is missing.");
  const next = Math.min(directory, ...entries.map((e) => e.local).filter((o) => o > entry.local));
  const packed = deflateRawSync(data);
  const nameAndExtra = buffer.subarray(entry.local + 30, entry.local + 30 + buffer.readUInt16LE(entry.local + 26) + buffer.readUInt16LE(entry.local + 28));
  const crc = crc32(data);

  const header = Buffer.from(buffer.subarray(entry.local, entry.local + 30));
  // Bit 3 says the sizes come after the data. They are known here, so they go in the header.
  header.writeUInt16LE(header.readUInt16LE(6) & ~8, 6);
  header.writeUInt16LE(8, 8);
  header.writeUInt32LE(crc, 14);
  header.writeUInt32LE(packed.length, 18);
  header.writeUInt32LE(data.length, 22);
  const record = Buffer.concat([header, nameAndExtra, packed]);
  const shift = record.length - (next - entry.local);

  const tail = Buffer.from(buffer.subarray(directory));
  for (const e of entries) {
    const at = e.central - directory;
    if (e === entry) {
      tail.writeUInt16LE(tail.readUInt16LE(at + 8) & ~8, at + 8);
      tail.writeUInt16LE(8, at + 10);
      tail.writeUInt32LE(crc, at + 16);
      tail.writeUInt32LE(packed.length, at + 20);
      tail.writeUInt32LE(data.length, at + 24);
    } else if (e.local > entry.local) tail.writeUInt32LE(e.local + shift, at + 42);
  }
  tail.writeUInt32LE(directory + shift, end - directory + 16);
  return Buffer.concat([buffer.subarray(0, entry.local), record, buffer.subarray(next, directory), tail]);
}
