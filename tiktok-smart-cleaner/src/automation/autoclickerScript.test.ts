import { describe, expect, it } from "vitest";
import { MIN_DELAY_MS, buildAutoclickerScript, buildUserscript } from "./autoclickerScript";

describe("buildAutoclickerScript", () => {
  const cfg = { targets: ["ana", "bob.x", "</script><b>"], delayMs: 100, maxPerRun: 0, maxPerDay: 0, dryRun: false };
  it("genera JavaScript sintácticamente válido", () => {
    expect(() => new Function(buildAutoclickerScript(cfg))).not.toThrow();
    expect(() => new Function(buildUserscript(cfg))).not.toThrow();
  });
  it("aplica un ritmo mínimo y un tope mínimo", () => {
    const s = buildAutoclickerScript(cfg);
    expect(s).toContain(`"delayMs":${MIN_DELAY_MS}`);
    expect(s).toContain('"maxPerRun":1');
    expect(s).toContain('"maxPerDay":1');
  });
  it("reabrir está activo por defecto y se puede desactivar", () => {
    expect(buildAutoclickerScript(cfg)).toContain('"reopen":true');
    expect(buildAutoclickerScript({ ...cfg, reopen: false })).toContain('"reopen":false');
  });
  it("escapa < y no deja inyectar etiquetas", () => {
    expect(buildAutoclickerScript(cfg)).not.toContain("</script>");
  });
  it("solo incluye los usuarios indicados, sin duplicados", () => {
    const s = buildAutoclickerScript({ ...cfg, targets: ["a", "a", "b"] });
    expect(s).toContain('"targets":["a","b"]');
  });
});

describe("modo automático (userscript)", () => {
  const cfg = { targets: ["a"], delayMs: 2000, maxPerRun: 5, maxPerDay: 5, dryRun: false };
  it("el userscript activa persist y sigue siendo JavaScript válido", () => {
    const u = buildUserscript(cfg);
    expect(u).toContain('"persist":true');
    expect(u).toContain("@run-at       document-idle");
    expect(() => new Function(u)).not.toThrow();
  });
  it("el script de consola no persiste estado ni recarga", () => {
    expect(buildAutoclickerScript(cfg)).toContain('"persist":false');
  });
});
