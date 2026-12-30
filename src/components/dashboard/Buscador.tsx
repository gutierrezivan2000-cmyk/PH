"use client";

import { CornerDownLeft, Search, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { AGENTES, MODULOS, Sigilo, type AgenteId, type ClaveModulo } from "@/components/kit";
import { elegirAgente, normalizar } from "@/lib/agentes/enrutar";
import { AGENT_IDS, type AgentId } from "@/lib/agents";
import { pedirJSON, URL_CALENDARIO } from "./datosIndice";
import { dejarPedido } from "./pedido";

const CSS_BUSCADOR = `
.busc { width: min(640px, calc(100vw - 32px)); max-height: min(560px, calc(100dvh - 96px)); margin: 12vh auto auto; padding: 0; border: 1px solid var(--line-strong); border-radius: 16px; background: var(--surface-1); color: var(--ink); box-shadow: var(--shadow-pop); overflow: hidden; }
.busc[open] { display: flex; flex-direction: column; }
.busc::backdrop { background: var(--scrim); }
.busc-campo { flex: none; display: flex; align-items: center; gap: 12px; padding: 0 18px; border-bottom: 1px solid var(--line); }
.busc-campo svg { width: 20px; height: 20px; color: var(--ink-3); flex: none; }
.busc-campo input { flex: 1 1 auto; min-width: 0; height: 60px; border: 0; outline: 0 !important; background: transparent; color: var(--ink); font: 400 18px/1 var(--f-sans); }
.busc-campo input::placeholder { color: var(--ink-4); }
.busc-campo button { flex: none; min-height: 36px; padding: 0 10px; border: 0; border-radius: 8px; background: var(--surface-2); color: var(--ink-2); font: 500 14px/1 var(--f-sans); cursor: pointer; }
.busc-lista { flex: 1 1 auto; overflow-y: auto; margin: 0; padding: 8px; list-style: none; }
.busc-lista .g { padding: 12px 12px 6px; font-size: 13px; font-weight: 600; color: var(--ink-3); }
.busc-lista [role="option"] { display: grid; grid-template-columns: 28px minmax(0, 1fr) auto; align-items: center; gap: 12px; min-height: 48px; padding: 6px 12px; border-radius: 10px; cursor: pointer; }
.busc-lista [aria-selected="true"] { background: rgb(var(--accent-rgb) / .12); }
.busc-lista [role="option"] > svg { width: 20px; height: 20px; justify-self: center; color: var(--ink-3); }
.busc-lista b { display: block; font-size: 16px; font-weight: 600; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.busc-lista small { display: block; font-size: 14px; line-height: 1.3; color: var(--ink-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.busc-lista .in { width: 16px; height: 16px; color: var(--ink-4); visibility: hidden; }
.busc-lista [aria-selected="true"] .in { visibility: visible; }
`;

type Opcion = { id: string; grupo: string; titulo: string; detalle?: string; icono?: LucideIcon; agente?: AgenteId; href: string; pedido?: string };

const EVENTO = "sophia-buscar";
/** Abre el buscador desde cualquier parte (el botón del menú). */
export function abrirBuscador(): void {
  window.dispatchEvent(new Event(EVENTO));
}

/**
 * Buscador (⌘K o Ctrl+K): ir a cualquier pantalla o copropiedad, o pedirle algo a un agente, sin soltar el teclado.
 * `rutas` son las funciones que esta cuenta puede abrir (las decide el menú).
 */
export function Buscador({ rutas }: { rutas: ClaveModulo[] }) {
  const router = useRouter();
  const idLista = useId();
  const dialogo = useRef<HTMLDialogElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const [texto, setTexto] = useState("");
  const [elegida, setElegida] = useState(0);
  const [propiedades, setPropiedades] = useState<{ id: string; name: string }[]>([]);

  const abrir = useCallback(() => {
    const d = dialogo.current;
    if (!d || d.open) return;
    setTexto("");
    setElegida(0);
    d.showModal();
    campo.current?.focus();
    void pedirJSON<{ properties?: { id: string; name: string }[] }>(URL_CALENDARIO).then((r) => {
      if (Array.isArray(r?.properties)) setPropiedades(r.properties);
    });
  }, []);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (dialogo.current?.open) dialogo.current.close();
        else abrir();
      }
    };
    window.addEventListener("keydown", tecla);
    window.addEventListener(EVENTO, abrir);
    return () => {
      window.removeEventListener("keydown", tecla);
      window.removeEventListener(EVENTO, abrir);
    };
  }, [abrir]);

  const opciones = useMemo<Opcion[]>(() => {
    const q = normalizar(texto.trim());
    const coincide = (...partes: (string | undefined)[]) => {
      const donde = normalizar(partes.filter(Boolean).join(" "));
      return q.split(/\s+/).every((p) => donde.includes(p));
    };
    const pantallas = rutas
      .map((c) => MODULOS[c])
      .filter((m) => !q || coincide(m.nombre, m.queHace))
      .map((m) => ({ id: `m-${m.clave}`, grupo: "Ir a", titulo: m.nombre, detalle: m.queHace, icono: m.icono, href: m.href }));
    const edificios = q
      ? propiedades
          .filter((p) => coincide(p.name))
          .slice(0, 5)
          .map((p) => ({ id: `p-${p.id}`, grupo: "Copropiedades", titulo: p.name, detalle: "Abrir en Propiedades", icono: MODULOS.propiedades.icono, href: MODULOS.propiedades.href }))
      : [];
    const preguntar = (a: AgentId): Opcion => ({
      id: `a-${a}`,
      grupo: "Pedirle a un agente",
      titulo: q ? `«${texto.trim()}»` : AGENTES[a as AgenteId].nombre,
      detalle: q ? `Enviar a ${AGENTES[a as AgenteId].nombre} · ${AGENTES[a as AgenteId].oficio}` : AGENTES[a as AgenteId].oficio,
      agente: a as AgenteId,
      href: `/dashboard/asistente/${a}`,
      pedido: q ? texto.trim() : undefined,
    });
    if (!q) return [...pantallas, ...AGENT_IDS.map(preguntar)];
    const porNombre = AGENT_IDS.filter((a) => coincide(AGENTES[a as AgenteId].nombre, AGENTES[a as AgenteId].oficio)).map(
      (a): Opcion => ({ id: `n-${a}`, grupo: "Agentes", titulo: AGENTES[a as AgenteId].nombre, detalle: AGENTES[a as AgenteId].oficio, agente: a as AgenteId, href: `/dashboard/asistente/${a}` }),
    );
    // Una frase (3 palabras o más) es casi siempre un pedido: el agente va primero.
    const pedido = preguntar(elegirAgente(texto).agente);
    const resto = [...pantallas, ...edificios, ...porNombre];
    return q.split(/\s+/).length >= 3 ? [pedido, ...resto] : [...resto, pedido];
  }, [texto, rutas, propiedades]);

  const actual = Math.min(elegida, opciones.length - 1);
  const ir = (o: Opcion | undefined) => {
    if (!o) return;
    dialogo.current?.close();
    if (o.agente && o.pedido) {
      dejarPedido(o.agente as AgentId, o.pedido);
      // Con el chat de ese agente ya abierto, él mismo abre una conversación nueva y lo manda: navegar encima la cerraría.
      if (window.location.pathname === o.href) return;
    }
    router.push(o.href);
  };
  const mover = (n: number) => {
    const sig = (actual + n + opciones.length) % opciones.length;
    setElegida(sig);
    document.getElementById(`${idLista}-${sig}`)?.scrollIntoView({ block: "nearest" });
  };

  return (
    <dialog ref={dialogo} className="busc" aria-label="Buscar o pedir algo" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
      <style href="buscador-local" precedence="default">{CSS_BUSCADOR}</style>
      <div className="busc-campo">
        <Search aria-hidden="true" focusable="false" />
        <input
          ref={campo}
          value={texto}
          maxLength={500}
          placeholder="Busca una pantalla o pide algo…"
          role="combobox"
          aria-expanded="true"
          aria-controls={idLista}
          aria-activedescendant={`${idLista}-${actual}`}
          aria-label="Buscar o pedir algo"
          autoComplete="off"
          onChange={(e) => { setTexto(e.target.value); setElegida(0); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); mover(1); }
            else if (e.key === "ArrowUp") { e.preventDefault(); mover(-1); }
            else if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); ir(opciones[actual]); }
          }}
        />
        <button type="button" onClick={() => dialogo.current?.close()}>Cerrar</button>
      </div>
      <ul className="busc-lista" id={idLista} role="listbox" aria-label="Resultados">
        {opciones.map((o, i) => (
          <li key={o.id} role="presentation">
            {(i === 0 || opciones[i - 1].grupo !== o.grupo) && <div className="g" role="presentation">{o.grupo}</div>}
            <div id={`${idLista}-${i}`} role="option" aria-selected={i === actual} onMouseMove={() => { if (i !== actual) setElegida(i); }} onClick={() => ir(o)}>
              {o.agente ? <Sigilo agente={o.agente} ancho={28} /> : o.icono ? <o.icono aria-hidden="true" focusable="false" /> : <span />}
              <span style={{ minWidth: 0 }}><b>{o.titulo}</b>{o.detalle && <small>{o.detalle}</small>}</span>
              <CornerDownLeft className="in" aria-hidden="true" focusable="false" />
            </div>
          </li>
        ))}
      </ul>
    </dialog>
  );
}
