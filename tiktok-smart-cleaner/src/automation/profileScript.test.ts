import { describe, expect, it } from "vitest";
import { PROFILE_MIN_DELAY_MS, buildProfileUserscript } from "./profileScript";

const cfg = { targets: ["ana", "bob.x", "</script>"], delayMs: 100, maxPerRun: 0, maxPerDay: 0, dryRun: false };
describe("buildProfileUserscript", () => {
  it("genera JavaScript válido", () => { expect(() => new Function(buildProfileUserscript(cfg))).not.toThrow(); });
  it("aplica ritmo y topes mínimos", () => {
    const s = buildProfileUserscript(cfg);
    expect(s).toContain(`"delayMs":${PROFILE_MIN_DELAY_MS}`);
    expect(s).toContain('"maxPerRun":1');
    expect(s).toContain('"maxPerDay":1');
  });
  it("escapa < y no incluye cuentas duplicadas", () => {
    expect(buildProfileUserscript(cfg)).not.toContain("</script>");
    expect(buildProfileUserscript({ ...cfg, targets: ["a", "a"] })).toContain('"targets":["a"]');
  });
  it("lleva la cabecera de userscript y @run-at", () => {
    const s = buildProfileUserscript(cfg);
    expect(s).toContain("==UserScript==");
    expect(s).toContain("@run-at       document-idle");
  });
});
