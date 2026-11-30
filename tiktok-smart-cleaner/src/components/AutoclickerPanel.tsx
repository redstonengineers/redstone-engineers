import { useMemo, useState } from "react";
import { AlertTriangle, Check, ClipboardCopy, Download, MousePointerClick } from "lucide-react";
import { MIN_DELAY_MS, buildAutoclickerScript, buildUserscript } from "../automation/autoclickerScript";
import { PROFILE_MIN_DELAY_MS, buildProfileUserscript } from "../automation/profileScript";
import { download } from "../core/export";
import { cx, Button } from "./ui";

type Method = "profiles" | "window";

const field = "w-full rounded-md border border-ink-600 bg-ink-850 px-2 py-1.5 text-sm text-zinc-200";

/** `keys` ya viene filtrado: solo no mutuas y fuera de la lista blanca. */
export function AutoclickerPanel({ keys }: { keys: string[] }) {
  const [method, setMethod] = useState<Method>("profiles");
  const [delay, setDelay] = useState(5);
  const [max, setMax] = useState(10);
  const [perDay, setPerDay] = useState(100);
  const [dry, setDry] = useState(true);
  const [reopen, setReopen] = useState(true);
  const [ack, setAck] = useState(false);
  const [copied, setCopied] = useState(false);

  const minDelay = (method === "profiles" ? PROFILE_MIN_DELAY_MS : MIN_DELAY_MS) / 1000;
  const delayMs = Math.max(minDelay, delay) * 1000;
  const base = useMemo(() => ({ targets: keys, delayMs, maxPerRun: max, maxPerDay: Math.max(1, perDay), dryRun: dry }), [keys, delayMs, max, perDay, dry]);
  const ready = keys.length > 0 && (dry || ack);

  const copy = async () => {
    try { await navigator.clipboard.writeText(buildAutoclickerScript({ ...base, reopen })); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* sin permiso */ }
  };
  const tab = (m: Method, label: string) => (
    <button key={m} onClick={() => setMethod(m)} aria-pressed={method === m}
      className={cx("flex-1 rounded-md border px-2 py-1.5 text-xs", method === m ? "border-accent bg-accent/10 text-accent" : "border-ink-600 text-zinc-400 hover:bg-ink-700")}>{label}</button>
  );

  return (
    <div className="mt-3 space-y-3 rounded-lg border border-ink-600 bg-ink-900 p-3 text-xs text-zinc-400">
      <div className="flex items-center gap-2 font-semibold text-zinc-200"><MousePointerClick size={14} className="text-accent" /> Autoclicker</div>
      <p>Solo actúa sobre las cuentas marcadas. <b className="text-zinc-200">Los amigos mutuos y la lista blanca nunca se incluyen</b>, y el script además ignora cualquier botón «Amigos».</p>

      <div className="flex gap-2" role="group" aria-label="Método">
        {tab("profiles", "Perfil por perfil")}
        {tab("window", "Ventana «Siguiendo»")}
      </div>
      {method === "profiles" ? (
        <p>Abre cada cuenta de tu lista y pulsa «Siguiendo» en su perfil. Evita el tope de ~28 cuentas de la ventana. Es automático y solo funciona como <b className="text-zinc-200">.user.js</b> (Tampermonkey o Violentmonkey).</p>
      ) : (
        <p>Trabaja sobre la ventana «Siguiendo» de tu perfil, que TikTok limita a ~28 cuentas. Útil para tandas pequeñas.</p>
      )}

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">Pausa (s)
          <input type="number" min={minDelay} max={60} value={delay} onChange={(e) => setDelay(Number(e.target.value) || minDelay)} className={field} />
        </label>
        <label className="space-y-1">Máx. por sesión
          <input type="number" min={1} max={500} value={max} onChange={(e) => setMax(Math.max(1, Number(e.target.value) || 10))} className={field} />
        </label>
      </div>
      <label className="block space-y-1">Máx. por día (se cuenta en tu navegador)
        <input type="number" min={1} max={1000} value={perDay} onChange={(e) => setPerDay(Math.max(1, Number(e.target.value) || 100))} className={field} />
      </label>
      <label className="flex items-center gap-2 text-zinc-300"><input type="checkbox" checked={dry} onChange={(e) => setDry(e.target.checked)} /> Simulación (no hace clic en «Siguiendo»)</label>
      {method === "window" && (
        <label className="flex items-start gap-2 text-zinc-300"><input type="checkbox" className="mt-0.5" checked={reopen} onChange={(e) => setReopen(e.target.checked)} />
          <span>Reabrir la ventana «Siguiendo» automáticamente (en el .user.js también recarga la página si no avanza)</span></label>
      )}
      {!dry && (
        <label className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-2 text-amber-200">
          <input type="checkbox" className="mt-0.5" checked={ack} onChange={(e) => setAck(e.target.checked)} />
          <span><AlertTriangle size={12} className="mr-1 inline" />Entiendo que automatizar acciones puede incumplir las condiciones de TikTok y limitar mi cuenta. Lo hago bajo mi responsabilidad.</span>
        </label>
      )}

      <div className={cx("grid gap-2", method === "window" ? "grid-cols-2" : "grid-cols-1")}>
        {method === "window" && (
          <Button disabled={!ready} onClick={copy}>{copied ? <Check size={14} /> : <ClipboardCopy size={14} />} {copied ? "Copiado" : "Copiar (consola)"}</Button>
        )}
        <Button disabled={!ready} onClick={() =>
          method === "profiles"
            ? download("tiktok-smart-cleaner-perfiles.user.js", buildProfileUserscript(base), "text/javascript")
            : download("tiktok-smart-cleaner.user.js", buildUserscript({ ...base, reopen }), "text/javascript")}>
          <Download size={14} /> .user.js{method === "profiles" ? " (perfil por perfil)" : " (auto)"}
        </Button>
      </div>

      {method === "profiles" ? (
        <ol className="list-decimal space-y-1 pl-4">
          <li>Instala Tampermonkey o Violentmonkey y añade el .user.js (si ya tenías uno de esta herramienta, bórralo antes).</li>
          <li>Empieza con <b>Simulación</b> y un tope de 5-10: visita unas pocas cuentas y resalta el botón sin pulsarlo.</li>
          <li>Abre cualquier perfil en tiktok.com y pulsa <b>Iniciar</b> en la tarjeta. Esc o <b>Detener</b> lo paran.</li>
          <li>Con el resultado bien, desmarca Simulación y sube los topes poco a poco.</li>
        </ol>
      ) : (
        <ol className="list-decimal space-y-1 pl-4">
          <li>Empieza con <b>Simulación</b> para ver qué marcaría.</li>
          <li>En tiktok.com abre <b>tu perfil</b> y pulsa el contador <b>Siguiendo</b> (no el menú de la izquierda).</li>
          <li>Pega el script en la consola (F12) o instala el .user.js y pulsa <b>Iniciar</b>.</li>
        </ol>
      )}
      <p>Ritmo lento y topes por sesión y por día. Si TikTok pide verificación o limita la acción, el script se detiene; no intenta evitarlo. Si el progreso se pierde, «Reiniciar progreso» en la tarjeta lo borra.</p>
    </div>
  );
}
