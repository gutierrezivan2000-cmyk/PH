"use client";

import { ArrowUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { AGENTES, Sigilo, type AgenteId } from "@/components/kit";
import { AGENT_IDS, type AgentId } from "@/lib/agents";
import { elegirAgente } from "@/lib/agentes/enrutar";
import { dejarPedido } from "./pedido";

const CSS_PEDIR = `
.pedir { position: relative; padding: 14px 14px 12px 18px; border-radius: 16px; background: var(--surface-1); border: 1px solid var(--line-strong); box-shadow: var(--sh-2); }
.pedir:focus-within { border-color: var(--accent); box-shadow: 0 0 0 3px rgb(var(--accent-rgb) / .16), var(--sh-2); }
.pedir textarea { display: block; width: 100%; min-height: 56px; max-height: 200px; padding: 2px 0; border: 0; outline: 0 !important; resize: none; background: transparent; color: var(--ink); font: 400 18px/1.45 var(--f-sans); field-sizing: content; }
.pedir textarea::placeholder { color: var(--ink-4); }
.pedir-pie { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 8px; }
.pedir-quien { position: relative; display: inline-flex; align-items: center; gap: 8px; min-height: 36px; padding: 0 10px 0 8px; border-radius: 9px; font-size: 14.5px; color: var(--ink-2); background: var(--surface-2); }
.pedir-quien:focus-within { outline: 3px solid var(--focus); outline-offset: 2px; }
.pedir-quien b { font-weight: 650; color: var(--ink); }
.pedir-quien select { position: absolute; inset: 0; width: 100%; opacity: 0; cursor: pointer; }
.pedir-ir { flex: none; width: 40px; height: 40px; display: grid; place-items: center; border-radius: 11px; border: 0; background: var(--accent); color: var(--on-accent); cursor: pointer; }
.pedir-ir:disabled { background: var(--surface-3); color: var(--ink-4); cursor: default; }
.pedir-ir svg { width: 20px; height: 20px; }
.pedir-sug { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0 0; padding: 0; list-style: none; }
.pedir-sug button { min-height: 36px; padding: 6px 13px; border-radius: 9px; border: 1px solid var(--line-strong); background: transparent; color: var(--ink-2); font: 500 14.5px/1.3 var(--f-sans); text-align: left; cursor: pointer; }
.pedir-sug button:hover { background: var(--surface-1); color: var(--ink); border-color: var(--accent); }
@media (max-width: 860px) {
  .pedir textarea { font-size: 17px; }
  .pedir-ir { width: 44px; height: 44px; }
  .pedir-quien { min-height: 40px; }
  .pedir-sug { flex-wrap: nowrap; overflow-x: auto; margin-inline: calc(var(--pad) * -1); padding-inline: var(--pad); scrollbar-width: none; }
  .pedir-sug button { flex: none; max-width: 78vw; min-height: 40px; }
}
`;

/**
 * Un solo cuadro para pedir cualquier cosa. Mientras se escribe se elige el especialista (enrutar.ts, sin IA) y se muestra quién va a
 * responder; la persona puede cambiarlo. Al enviar se abre su chat con el mensaje ya mandado.
 */
export function Pedir({ sugerencias = [] }: { sugerencias?: { titulo: string; pedido: string }[] }) {
  const router = useRouter();
  const id = useId();
  const campo = useRef<HTMLTextAreaElement>(null);
  const [texto, setTexto] = useState("");
  const [fijado, setFijado] = useState<AgentId | null>(null);
  const agente = fijado ?? elegirAgente(texto).agente;
  const datos = AGENTES[agente as AgenteId];

  const enviar = () => {
    const limpio = texto.trim();
    if (!limpio) {
      campo.current?.focus();
      return;
    }
    dejarPedido(agente, limpio);
    router.push(`/dashboard/asistente/${agente}`);
  };

  return (
    <div>
      <style href="pedir-local" precedence="default">{CSS_PEDIR}</style>
      <form className="pedir" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
        <label className="k-sr" htmlFor={id}>¿Qué necesitas?</label>
        <textarea
          ref={campo}
          id={id}
          rows={2}
          maxLength={4000}
          value={texto}
          placeholder="Pregunta, pide un documento o cuéntame qué pasó…"
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              enviar();
            }
          }}
        />
        <div className="pedir-pie">
          <span className="pedir-quien">
            <Sigilo agente={agente as AgenteId} ancho={20} />
            <span><b>{datos.nombre}</b> · {datos.oficio}</span>
            <select aria-label="Quién responde" value={agente} onChange={(e) => setFijado(e.target.value as AgentId)}>
              {AGENT_IDS.map((a) => (
                <option key={a} value={a}>{AGENTES[a as AgenteId].nombre} · {AGENTES[a as AgenteId].oficio}</option>
              ))}
            </select>
          </span>
          <button type="submit" className="pedir-ir" disabled={!texto.trim()} aria-label={`Enviar a ${datos.nombre}`}>
            <ArrowUp aria-hidden="true" focusable="false" />
          </button>
        </div>
      </form>
      {sugerencias.length > 0 && (
        <ul className="pedir-sug" aria-label="Ideas para empezar">
          {sugerencias.map((s) => (
            <li key={s.titulo} style={{ flex: "none", maxWidth: "100%" }}>
              <button type="button" onClick={() => { setTexto(s.pedido); setFijado(null); campo.current?.focus(); }}>{s.titulo}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
