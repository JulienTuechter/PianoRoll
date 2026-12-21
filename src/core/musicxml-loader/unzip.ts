/** Minimaler ZIP-Leser für komprimiertes MusicXML (.mxl): nur „stored“ und „deflate“, kein ZIP64. */

export class ZipError extends Error {
  override name = 'ZipError';
}

interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  localOffset: number;
}

function u16(b: Uint8Array, o: number): number {
  return b[o]! | (b[o + 1]! << 8);
}
function u32(b: Uint8Array, o: number): number {
  return (b[o]! | (b[o + 1]! << 8) | (b[o + 2]! << 16) | (b[o + 3]! << 24)) >>> 0;
}

export function isZip(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04
  );
}

function entries(bytes: Uint8Array): ZipEntry[] {
  // End of Central Directory liegt in den letzten 22 + 65535 Bytes
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 0xffff); i--) {
    if (u32(bytes, i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new ZipError('ZIP-Verzeichnis nicht gefunden');
  const count = u16(bytes, eocd + 10);
  let p = u32(bytes, eocd + 16);
  const out: ZipEntry[] = [];
  const dec = new TextDecoder();
  for (let i = 0; i < count; i++) {
    if (u32(bytes, p) !== 0x02014b50) throw new ZipError('ZIP-Verzeichnis beschädigt');
    const nameLen = u16(bytes, p + 28);
    const extraLen = u16(bytes, p + 30);
    const commentLen = u16(bytes, p + 32);
    out.push({
      method: u16(bytes, p + 10),
      compressedSize: u32(bytes, p + 20),
      localOffset: u32(bytes, p + 42),
      name: dec.decode(bytes.subarray(p + 46, p + 46 + nameLen)),
    });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new ReadableStream<Uint8Array<ArrayBuffer>>({
    start(c) {
      c.enqueue(data.slice());
      c.close();
    },
  }).pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function extract(bytes: Uint8Array, e: ZipEntry): Promise<Uint8Array> {
  const o = e.localOffset;
  if (u32(bytes, o) !== 0x04034b50) throw new ZipError('ZIP-Eintrag beschädigt');
  const start = o + 30 + u16(bytes, o + 26) + u16(bytes, o + 28);
  const data = bytes.subarray(start, start + e.compressedSize);
  if (e.method === 0) return data;
  if (e.method === 8) return inflateRaw(data);
  throw new ZipError(`Nicht unterstützte ZIP-Kompression (${e.method})`);
}

/** Liest alle Dateien, deren Name `want` erfüllt (Name → Inhalt). */
export async function readZip(
  bytes: Uint8Array,
  want: (name: string) => boolean = () => true,
): Promise<Map<string, Uint8Array>> {
  const files = new Map<string, Uint8Array>();
  for (const e of entries(bytes)) {
    if (e.name.endsWith('/') || !want(e.name)) continue;
    files.set(e.name, await extract(bytes, e));
  }
  return files;
}
