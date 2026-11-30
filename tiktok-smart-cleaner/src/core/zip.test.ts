import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { buildImportedData } from "./classify";
import { parseFileContent } from "./parse";
import { isZip, readZipTextEntries } from "./zip";

/** Construye un ZIP válido en memoria (stored o deflate). */
function makeZip(files: { name: string; data: string; deflate?: boolean }[]): Blob {
  const chunks: Buffer[] = [], central: Buffer[] = [];
  let offset = 0;
  for (const f of files) {
    const name = Buffer.from(f.name), raw = Buffer.from(f.data);
    const body = f.deflate === false ? raw : deflateRawSync(raw), method = f.deflate === false ? 0 : 8;
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(method, 8);
    lh.writeUInt32LE(body.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(name.length, 26);
    chunks.push(lh, name, body);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(method, 10);
    ch.writeUInt32LE(body.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(offset, 42);
    central.push(ch, name);
    offset += 30 + name.length + body.length;
  }
  const cen = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(files.length, 8); eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(cen.length, 12); eocd.writeUInt32LE(offset, 16);
  return new Blob([Buffer.concat([...chunks, cen, eocd])]);
}

const activity = JSON.stringify({
  "Your Activity": { "Followers and Following": {
    Follower: [{ Date: "2024-01-01", UserName: "a" }, { UserName: "b" }],
    Following: [{ Date: "2024-02-01", UserName: "A" }, { UserName: "c" }],
  } },
});

describe("zip", () => {
  it("detecta .zip", () => { expect(isZip({ name: "TikTok_Data.ZIP" })).toBe(true); expect(isZip({ name: "x.json" })).toBe(false); });
  it("lee entradas deflate y stored, ignora lo demás", async () => {
    const z = makeZip([
      { name: "Your Activity/following.json", data: activity },
      { name: "readme.txt", data: "Following\nUserName: z", deflate: false },
      { name: "video.mp4", data: "xxxx" },
    ]);
    const r = await readZipTextEntries(z);
    expect(r.entries.map((e) => e.name)).toEqual(["Your Activity/following.json", "readme.txt"]);
    expect(r.entries[0].text).toBe(activity);
  });
  it("el export en ZIP con la estructura nueva se clasifica bien", async () => {
    const r = await readZipTextEntries(makeZip([{ name: "u.json", data: activity }]));
    const d = buildImportedData(r.entries.map((e) => parseFileContent(e.name, e.text)));
    expect(Object.keys(d.followers).sort()).toEqual(["a", "b"]);
    expect(Object.keys(d.following).sort()).toEqual(["a", "c"]);
  });
  it("rechaza archivos que no son zip", async () => {
    await expect(readZipTextEntries(new Blob(["no soy un zip, solo texto de relleno largo"]))).rejects.toThrow();
  });
});
