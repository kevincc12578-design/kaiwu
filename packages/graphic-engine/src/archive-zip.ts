// I08 v1 is a deterministic STORE-only ZIP subset. No extraction to host paths.
export const archiveLimit = 128 * 1024 * 1024;
const utf8 = new TextEncoder();
const decode = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
  return n;
});

function crc32(data: Uint8Array) {
  let crc = -1;
  for (const b of data) crc = (crc >>> 8) ^ crcTable[(crc ^ b) & 255]!;
  return ~crc;
}

function pathBytes(path: string) {
  if (!/^(manifest\.json|contracts\/graphic\.json|business\/extension\.json|assets\/[a-f0-9]{64}|payloads\/[a-f0-9]{64}\.(json|utf8))$/.test(path))
    throw Error('INVALID_ARCHIVE_PATH');
  return utf8.encode(path);
}

export function storeZip(files: Map<string, Uint8Array>) {
  let length = 22;
  if (files.size > 16384) throw Error('ARCHIVE_LIMIT');
  for (const [path, bytes] of files) length += 76 + pathBytes(path).length * 2 + bytes.length;
  if (length > archiveLimit) throw Error('ARCHIVE_LIMIT');
  const zip = new Uint8Array(length);
  const view = new DataView(zip.buffer);
  let cursor = 0;
  function word(n: number) { view.setUint16(cursor, n, true); cursor += 2; }
  function long(n: number) { view.setUint32(cursor, n, true); cursor += 4; }
  function put(bytes: Uint8Array) { zip.set(bytes, cursor); cursor += bytes.length; }
  const directory: {offset:number; name:Uint8Array}[] = [];
  for (const [path, data] of files) {
    const name = pathBytes(path);
    directory.push({offset:cursor, name});
    long(0x04034b50);
    word(20); word(0x800); word(0); word(0); word(33); // UTF-8, STORE, 1980-01-01
    long(crc32(data)); long(data.length); long(data.length);
    word(name.length); word(0); put(name); put(data);
  }
  const start = cursor;
  for (const {offset, name} of directory) {
    long(0x02014b50); word(20);
    put(zip.subarray(offset + 4, offset + 30));
    word(0); word(0); word(0); long(0); long(offset); put(name);
  }
  const size = cursor - start;
  long(0x06054b50); word(0); word(0); word(files.size); word(files.size);
  long(size); long(start); word(0);
  return zip;
}

export function readZip(zip: Uint8Array) {
  if (zip.length > archiveLimit) throw Error('ARCHIVE_LIMIT');
  const view = new DataView(zip.buffer, zip.byteOffset, zip.length);
  const files = new Map<string, Uint8Array>();
  let pos = 0;
  while (pos + 30 <= zip.length && view.getUint32(pos, true) === 0x04034b50) {
    const size = view.getUint32(pos + 18, true);
    const start = pos + 30 + view.getUint16(pos + 26, true);
    if (start + size > zip.length || files.size >= 16384) throw Error('INVALID_ARCHIVE');
    const path = decode.decode(zip.subarray(pos + 30, start));
    pathBytes(path);
    if (files.has(path)) throw Error('DUPLICATE_PATH');
    files.set(path, zip.subarray(start, start + size));
    pos = start + size;
  }
  // Compare every byte, including CRC, local flags, central names, offsets and EOF.
  const rebuilt = storeZip(files);
  if (!files.size || zip.length !== rebuilt.length || !zip.every((b,i) => b === rebuilt[i]))
    throw Error('RECHECK_REQUIRED');
  return files;
}
