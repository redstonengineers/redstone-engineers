import { describe, expect, it } from "vitest";
import { buildImportedData, classify } from "./classify";
import { parseJson } from "./parse";

const json = JSON.stringify({ Following: { Following: [
  { UserName: "constructor" }, { UserName: "toString" }, { UserName: "__proto__" }, { UserName: "normal" },
] }, Follower: { FansList: [{ UserName: "normal" }] } });

describe("nombres que coinciden con propiedades de Object", () => {
  const data = buildImportedData([parseJson(json)]);
  const c = classify(data, new Set());
  it("no se confunden con seguidores inexistentes", () => {
    for (const k of ["constructor", "tostring", "__proto__"]) {
      const a = c.find((x) => x.key === k);
      expect(a, k).toBeDefined();
      expect(a!.followsMe, k).toBe(false);
      expect(a!.removable, k).toBe(true);
    }
    expect(c.find((x) => x.key === "normal")!.category).toBe("friend");
  });
  it("tras guardar y cargar (JSON) sigue igual", () => {
    const again = classify(JSON.parse(JSON.stringify(data)), new Set());
    expect(again.filter((a) => a.removable).map((a) => a.key).sort()).toEqual(["__proto__", "constructor", "tostring"]);
  });
});
