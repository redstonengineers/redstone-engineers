/**
 * Modo «perfil por perfil» (userscript).
 *
 * TikTok solo muestra ~28 cuentas en la ventana «Siguiendo», así que este modo abre
 * cada cuenta de tu lista (/@usuario) y, SOLO si en su perfil pone «Siguiendo»,
 * pulsa ese botón. Se ejecuta en tu navegador y con tu sesión; la web no habla con TikTok.
 *
 * Garantías:
 *  - Solo visita cuentas de `targets` (no mutuas, fuera de la lista blanca).
 *  - Jamás pulsa «Amigos/Friends» (mutuos) ni botones que no estén en la cabecera del perfil.
 *  - Confirma la cuenta por la dirección de la página y solo pulsa el botón de la cabecera del perfil, si es único.
 *  - Ritmo lento, tope por sesión y por día, parada con Esc/Detener.
 *  - Cada 10 cuentas revisita una anterior: si sigue como «Siguiendo», TikTok no está
 *    registrando los cambios y se detiene.
 *  - Ante verificación/captcha/límite se DETIENE; no intenta evitarlo.
 *  - Si no reconoce la página (cambio de TikTok) se detiene tras unos pocos fallos y explica qué vio.
 */
export interface ProfileConfig {
  targets: string[];
  delayMs: number;
  maxPerRun: number;
  maxPerDay: number;
  dryRun: boolean;
}
export const PROFILE_MIN_DELAY_MS = 4000;

const BODY = String.raw`
(function () {
  var M = location.pathname.match(/^\/@([^\/]+)\/?$/);
  if (!M) return;                                        // solo actúa en páginas de perfil
  if (window.__tscP) { try { window.__tscP(); } catch (e) {} }
  var CFG = __CFG__;
  var norm = function (s) {
    try { s = decodeURIComponent(String(s)); } catch (e) { s = String(s); }
    return s.normalize("NFKC").replace(/[​-‍⁠﻿­]/g, "").trim().replace(/^@+/, "").toLowerCase();
  };
  var here = norm(M[1]);
  var FOLLOWING = /^(following|siguiendo)$/i, MUTUAL = /^(friends|amigos)$/i, FOLLOWISH = /^(follow|seguir)/i;
  var GONE = /no se pudo encontrar esta cuenta|cuenta no se encuentra|couldn.t find this account|account not found/i;
  var BLOCK = /captcha|verify|verific|too many|demasiad|try again later|int[eé]ntalo m[aá]s tarde|l[ií]mite|suspicious|sospech/i;
  var WINDOW_MS = 10 * 60 * 1000, AKEY = "tsc:p:auto", DONEKEY = CFG.dryRun ? "tsc:p:done:dry" : "tsc:p:done", DKEY = "tsc:day";
  var today = new Date().toISOString().slice(0, 10), stopped = false, started = false;
  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  // ---------- almacenamiento local ----------
  function jget(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function jset(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  var doneMap = Object.create(null); jget(DONEKEY, []).forEach(function (k) { doneMap[k] = 1; });
  function markDone(k) { doneMap[k] = 1; jset(DONEKEY, Object.keys(doneMap)); }
  function getDay() { var d = jget(DKEY, {}); return d.date === today ? d : { date: today, n: 0, reloads: 0 }; }
  function addDay() { var d = getDay(); d.n = (d.n || 0) + 1; jset(DKEY, d); }
  var dayLeft = function () { return Math.max(0, CFG.maxPerDay - (getDay().n || 0)); };
  var aget = function () { return jget(AKEY, null); }, aset = function (o) { jset(AKEY, o); }, aclear = function () { try { localStorage.removeItem(AKEY); } catch (e) {} };
  var pending = function () { return CFG.targets.filter(function (k) { return !doneMap[norm(k)]; }); };

  // ---------- tarjeta ----------
  var box = document.createElement("div");
  box.setAttribute("style", "position:fixed;right:16px;bottom:16px;z-index:2147483647;width:320px;padding:14px;border-radius:12px;background:#0c0e13;color:#e4e4e7;border:1px solid #2a3140;font:13px system-ui,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.6)");
  box.innerHTML = '<div style="font-weight:600;color:#22d3ee;margin-bottom:6px">TikTok Smart Cleaner · perfil por perfil</div>' +
    '<div id="tsc-s" style="min-height:48px;color:#a1a1aa"></div>' +
    '<div style="display:flex;gap:8px;margin-top:10px"><button id="tsc-go" style="flex:1;padding:7px;border-radius:8px;border:0;background:#22d3ee;color:#07080b;font-weight:600;cursor:pointer"></button>' +
    '<button id="tsc-x" style="padding:7px 10px;border-radius:8px;border:1px solid #2a3140;background:#161a22;color:#e4e4e7;cursor:pointer">Detener</button></div>' +
    '<div style="margin-top:8px"><a id="tsc-r" href="#" style="color:#71717a;font-size:11px">Reiniciar progreso</a></div>';
  document.body.appendChild(box);
  var $s = box.querySelector("#tsc-s"), $go = box.querySelector("#tsc-go"), $x = box.querySelector("#tsc-x"), $r = box.querySelector("#tsc-r");
  var say = function (t) { $s.textContent = t; };
  $go.textContent = CFG.dryRun ? "Iniciar simulación" : "Iniciar automático";
  var onKey = function (e) { if (e.key === "Escape") halt("Detenido con Esc."); };
  document.addEventListener("keydown", onKey, true);
  function cleanup() { stopped = true; aclear(); document.removeEventListener("keydown", onKey, true); box.remove(); window.__tscP = null; }
  window.__tscP = cleanup;
  function halt(msg) { stopped = true; aclear(); say(msg + " (Pendientes: " + pending().length + ")"); $go.disabled = false; $go.textContent = "Cerrar"; $go.onclick = cleanup; console.log("[TikTok Smart Cleaner]", msg); }
  $x.onclick = function () { if (started && !stopped) halt("Detenido por ti."); else cleanup(); };
  $r.onclick = function (e) { e.preventDefault(); if (confirm("¿Borrar el progreso guardado y volver a empezar la lista?")) { try { localStorage.removeItem(DONEKEY); } catch (er) {} doneMap = Object.create(null); say("Progreso reiniciado. Pendientes: " + pending().length); } };

  // ---------- utilidades de página ----------
  var blocked = function () {
    var d = document.querySelectorAll('[role="dialog"],[class*="aptcha"],[id*="aptcha"]');
    for (var i = 0; i < d.length; i++) if (BLOCK.test(d[i].textContent || "")) return true;
    return false;
  };
  function stateOf(btn) {
    var t = (btn.textContent || "").trim();
    if (FOLLOWING.test(t)) return "following";
    if (MUTUAL.test(t)) return "mutual";
    if (FOLLOWISH.test(t)) return "notfollowing";
    return "unknown";
  }
  // La cuenta se confirma por la URL (here === expected). El título de TikTok es el NOMBRE visible, no el usuario.
  // El botón se busca solo en la cabecera del perfil, subiendo desde el título, y solo si hay UNO inequívoco.
  async function findFollow(expected) {
    for (var i = 0; i < 30; i++) {
      var title = document.querySelector('[data-e2e="user-title"]');
      if (title && here === expected) {
        var el = title;
        for (var j = 0; j < 10 && el; j++, el = el.parentElement) {
          var bs = el.querySelectorAll('[data-e2e="follow-button"]');
          if (bs.length === 1) return bs[0];
          if (bs.length > 1) return null;          // ambiguo: no arriesgar
        }
      } else if (GONE.test(document.body.innerText || "")) return "gone";      // cuenta borrada o renombrada
      await wait(500);
    }
    return null;
  }
  function debugView(expected) {
    var t = document.querySelector('[data-e2e="user-title"]');
    var btns = [].slice.call(document.querySelectorAll("button")).slice(0, 12).map(function (b) { return (b.getAttribute("data-e2e") || "-") + ":" + (b.textContent || "").trim().slice(0, 14); });
    console.log("[TikTok Smart Cleaner] no reconozco la página de @" + expected, { titulo: t ? t.textContent.trim() : null, botones: btns });
  }

  // ---------- bucle por perfil ----------
  async function step() {
    if (stopped) return;
    var st = aget(); if (!st || !st.on) return;
    if (blocked()) return halt("TikTok pide verificación o ha limitado la acción. Detenido: resuélvelo tú y vuelve más tarde.");
    if (!CFG.dryRun && dayLeft() <= 0) return halt("Límite de hoy alcanzado (" + CFG.maxPerDay + "). Mañana vuelve a pulsar Iniciar.");
    if (st.session >= CFG.maxPerRun) return halt("Tope de esta sesión alcanzado (" + st.session + ").");
    var verifying = !!st.verify, target = st.verify || (pending()[0] ? norm(pending()[0]) : null);
    if (!target) return halt("¡Lista terminada!");
    if (target !== here) {
      st.last = Date.now(); aset(st);
      say((verifying ? "Verificando @" + target : "Abriendo @" + target) + " · pendientes " + pending().length + " · hoy " + (getDay().n || 0) + "/" + CFG.maxPerDay);
      await wait(CFG.delayMs); if (stopped) return;
      location.assign("/@" + encodeURIComponent(target)); return;
    }
    var btn = await findFollow(target);
    if (stopped) return;
    st.last = Date.now();
    if (btn === "gone") { markDone(target); st.gone = (st.gone || 0) + 1; say("@" + target + ": la cuenta ya no existe o cambió de nombre. Se omite (" + st.gone + " omitidas)."); }
    else if (!btn) {
      debugView(target); st.miss = (st.miss || 0) + 1; markDone(target); aset(st);
      if (st.miss >= 5) return halt("No encuentro el botón «Siguiendo» en los perfiles (5 seguidos). Puede que TikTok haya cambiado su página o que haya cuentas no disponibles. Mira la consola.");
      say("@" + target + ": sin botón (cuenta no disponible o página distinta). Siguiente…");
    } else {
      var state = stateOf(btn); st.miss = 0;
      if (verifying) {
        if (state === "following") return halt("TikTok NO está registrando los cambios: @" + target + " sigue apareciendo como «Siguiendo». Detenido: puede ser un límite silencioso. Espera unas horas y comprueba tu perfil.");
        st.verify = null; say("Verificación correcta (@" + target + ").");
      } else if (state === "mutual") { markDone(target); say("@" + target + " es amigo mutuo: no se toca."); }
      else if (state === "notfollowing") { markDone(target); say("@" + target + ": ya no lo sigues."); }
      else if (state === "following") {
        if (CFG.dryRun) { btn.style.outline = "3px solid #22d3ee"; markDone(target); st.session = (st.session || 0) + 1; say("[SIMULACIÓN] @" + target + ": pulsaría «Siguiendo» (" + st.session + ")."); }
        else {
          btn.click(); await wait(1500);
          var dlg = document.querySelector('[role="dialog"]');                     // posible confirmación «Dejar de seguir»
          if (dlg) { var cb = [].slice.call(dlg.querySelectorAll("button")).filter(function (b) { return /^(unfollow|dejar de seguir)$/i.test((b.textContent || "").trim()); })[0]; if (cb) { cb.click(); await wait(1200); } }
          var again = btn.isConnected ? stateOf(btn) : "notfollowing";
          if (again === "following" || again === "unknown") { st.unk = (st.unk || 0) + 1; say("@" + target + ": TikTok no confirmó el cambio (" + st.unk + "/3)."); aset(st); if (st.unk >= 3) return halt("Demasiados fallos seguidos. Detenido por seguridad."); }
          else {
            st.unk = 0; st.session = (st.session || 0) + 1; addDay(); markDone(target);
            st.recent = (st.recent || []).concat([target]).slice(-10); st.unf = (st.unf || 0) + 1;
            if (st.unf >= 10) { st.verify = st.recent[0]; st.unf = 0; }
            say(st.session + " hechas (hoy " + (getDay().n || 0) + "/" + CFG.maxPerDay + ") · @" + target);
          }
        }
      } else { st.unk = (st.unk || 0) + 1; debugView(target); markDone(target); if (st.unk >= 3) { aset(st); return halt("No reconozco el botón del perfil (texto «" + (btn.textContent || "").trim() + "»). Detenido."); } }
    }
    aset(st);
    await wait(CFG.delayMs);
    step();
  }

  // ---------- arranque ----------
  say((CFG.dryRun ? "[SIMULACIÓN] " : "") + pending().length + " cuentas pendientes. Hoy quedan " + dayLeft() + " de " + CFG.maxPerDay + ". Pulsa Iniciar (puedes hacerlo desde cualquier perfil).");
  $go.onclick = function () {
    if (started && !stopped) return;
    started = true; stopped = false; $go.disabled = true;
    aset({ on: true, last: Date.now(), session: 0, unk: 0, miss: 0, unf: 0, verify: null, recent: [] });
    step().catch(function (err) { say("Error interno: " + (err && err.message ? err.message : err)); console.error(err); $go.disabled = false; });
  };
  var st0 = aget();
  if (st0 && st0.on && Date.now() - (st0.last || 0) < WINDOW_MS) {
    started = true; $go.disabled = true; say("Reanudando automáticamente…");
    setTimeout(function () { step().catch(function (err) { say("Error interno: " + (err && err.message ? err.message : err)); console.error(err); }); }, 2500);
  } else if (st0) { aclear(); }
})();
`;

export function buildProfileUserscript(cfg: ProfileConfig): string {
  const safe: ProfileConfig = {
    targets: [...new Set(cfg.targets)],
    delayMs: Math.max(PROFILE_MIN_DELAY_MS, Math.floor(cfg.delayMs)),
    maxPerRun: Math.max(1, Math.floor(cfg.maxPerRun)),
    maxPerDay: Math.max(1, Math.floor(cfg.maxPerDay)),
    dryRun: !!cfg.dryRun,
  };
  const json = JSON.stringify(safe)
    .split("<").join("\\u003c")
    .split(String.fromCharCode(0x2028)).join("\\u2028")
    .split(String.fromCharCode(0x2029)).join("\\u2029");
  const code = BODY.replace("__CFG__", () => json).trim();
  return `// ==UserScript==
// @name         TikTok Smart Cleaner (perfil por perfil)
// @namespace    tiktok-smart-cleaner
// @version      1.0
// @description  Abre cada cuenta de tu lista y deja de seguirla SOLO si pone «Siguiendo». Requiere pulsar Iniciar.
// @match        https://www.tiktok.com/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

${code}
`;
}
