/**
 * Lector mínimo de ZIP en el navegador (sin dependencias, sin subir nada).
 * Lee solo el directorio central y descomprime únicamente las entradas .json/.txt.
 * No soporta ZIP64 ni cifrado: en ese caso la entrada se omite y se informa.
 */
const SIG_EOCD = 0x06054b50, SIG_CEN = 0x02014b50, SIG_LOC = 0x04034b50;
export const MAX_ENTRY_BYTES = 300 * 1024 * 1024;

export interface ZipText { name: string; text: string }
export interface ZipResult { entries: ZipText[]; skipped: string[] }

const u16 = (d: DataView, o: number) => d.getUint16(o, true);
const u32 = (d: DataView, o: number) => d.getUint32(o, true);

export function isZip(file: { name: string; type?: string }): boolean {
  return /\.zip$/i.test(file.name) || file.type === "application/zip" || file.type === "application/x-zip-compressed";
}

async function inflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream("deflate-raw");
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function readZipTextEntries(file: Blob): Promise<ZipResult> {
  const size = file.size;
  if (size < 22) throw new Error("El archivo .zip está vacío o dañado.");
  const tailLen = Math.min(size, 22 + 65535);
  const tail = new DataView(await file.slice(size - tailLen).arrayBuffer());
  let eocd = -1;
  for (let i = tailLen - 22; i >= 0; i--) if (u32(tail, i) === SIG_EOCD) { eocd = i; break; }
  if (eocd < 0) throw new Error("No parece un archivo .zip válido.");
  const count = u16(tail, eocd + 10), cenSize = u32(tail, eocd + 12), cenOff = u32(tail, eocd + 16);
  if (cenOff === 0xffffffff || count === 0xffff) throw new Error("ZIP64 no soportado: descomprime el archivo y sube el .json.");
  const cen = new DataView(await file.slice(cenOff, cenOff + cenSize).arrayBuffer());
  const dec = new TextDecoder();
  const entries: ZipText[] = [], skipped: string[] = [];
  let p = 0;
  for (let n = 0; n < count && p + 46 <= cen.byteLength; n++) {
    if (u32(cen, p) !== SIG_CEN) break;
    const flags = u16(cen, p + 8), method = u16(cen, p + 10);
    const csize = u32(cen, p + 20), usize = u32(cen, p + 24);
    const nameLen = u16(cen, p + 28), extraLen = u16(cen, p + 30), commentLen = u16(cen, p + 32);
    const localOff = u32(cen, p + 42);
    const name = dec.decode(new Uint8Array(cen.buffer, p + 46, nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith("/") || !/\.(json|txt)$/i.test(name)) continue;
    if (flags & 1 || csize === 0xffffffff || usize === 0xffffffff || usize > MAX_ENTRY_BYTES || (method !== 0 && method !== 8)) { skipped.push(name); continue; }
    const loc = new DataView(await file.slice(localOff, localOff + 30).arrayBuffer());
    if (u32(loc, 0) !== SIG_LOC) { skipped.push(name); continue; }
    const start = localOff + 30 + u16(loc, 26) + u16(loc, 28);
    const raw = new Uint8Array(await file.slice(start, start + csize).arrayBuffer());
    try {
      const data = method === 0 ? raw : await inflateRaw(raw);
      entries.push({ name, text: dec.decode(data) });
    } catch { skipped.push(name); }
  }
  return { entries, skipped };
}
