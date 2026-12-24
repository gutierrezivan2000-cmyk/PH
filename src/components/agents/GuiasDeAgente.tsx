"use client";

import { BookOpen, ChevronDown } from "lucide-react";
import { useRef, useState } from "react";
import { RespuestaMarkdown } from "@/components/agents/RespuestaMarkdown";
import { AGENTES, Boton, type AgenteId } from "@/components/kit";
import type { Guia } from "@/lib/agentes/entrenamiento/tipos";

const CSS_GUIAS = `
.guias { width: min(760px, calc(100vw - 32px)); max-height: calc(100dvh - 64px); margin: auto; padding: 0; border: 1px solid var(--line-strong); border-radius: 16px; background: var(--surface-1); color: var(--ink); box-shadow: var(--shadow-pop); overflow: hidden; }
.guias[open] { display: flex; flex-direction: column; }
.guias::backdrop { background: var(--scrim); }
.guias > header { flex: none; display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 22px 24px 16px; border-bottom: 1px solid var(--line); }
.guias h2 { margin: 0; font: 700 24px/1.15 var(--f-titulo); }
.guias > header p { margin: 6px 0 0; font-size: 15px; line-height: 1.45; color: var(--ink-3); max-width: 60ch; }
.guias > div { flex: 1 1 auto; overflow-y: auto; padding: 4px 24px 20px; }
.guias details { border-bottom: 1px solid var(--line); }
.guias summary { display: grid; grid-template-columns: minmax(0, 1fr) 20px; align-items: center; gap: 4px 16px; padding: 14px 2px; cursor: pointer; list-style: none; }
.guias summary::-webkit-details-marker { display: none; }
.guias summary b { font-size: 16.5px; font-weight: 600; line-height: 1.3; }
.guias summary small { grid-column: 1; font-size: 14.5px; line-height: 1.4; color: var(--ink-3); }
.guias summary svg { grid-column: 2; grid-row: 1 / 3; width: 20px; height: 20px; color: var(--ink-4); }
.guias details[open] summary svg { transform: rotate(180deg); }
.guias .texto { padding: 0 2px 18px; font-size: 16px; line-height: 1.55; }
.guias .fuentes { margin: 14px 0 0; padding: 12px 14px; border-radius: 10px; background: var(--surface-2); font-size: 14px; line-height: 1.5; color: var(--ink-2); }
.guias .fuentes a { color: var(--accent-text); text-underline-offset: 3px; }
.guias .carga { padding: 24px 2px; color: var(--ink-3); }
.guias-b { display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 4px; border: 0; background: none; color: var(--accent-text); font: 600 15px/1.2 var(--f-sans); cursor: pointer; }
.guias-b:hover { text-decoration: underline; text-underline-offset: 3px; }
.guias-b svg { width: 18px; height: 18px; }
@media (max-width: 860px) {
  .guias { width: 100vw; max-width: none; max-height: 100dvh; height: 100dvh; border: 0; border-radius: 0; }
  .guias > header { padding: 18px 16px 14px; }
  .guias > div { padding: 0 16px 24px; }
}
`;

type Datos = { mision: string; guias: Guia[]; verificado: string };

const fechaLarga = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" });

/** «Lo que ya sabe»: las guías con las que llega preparado un agente, para leerlas enteras y ver en qué norma se apoyan. */
export function GuiasDeAgente({ agente }: { agente: AgenteId }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [datos, setDatos] = useState<Datos | null>(null);
  const [fallo, setFallo] = useState(false);
  const nombre = AGENTES[agente].nombre;

  const abrir = () => {
    dialogo.current?.showModal();
    if (datos) return;
    setFallo(false);
    fetch(`/api/agents/${agente}/entrenamiento`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: Datos) => setDatos(d))
      .catch(() => setFallo(true));
  };

  return (
    <>
      <style href="guias-local" precedence="default">{CSS_GUIAS}</style>
      <button type="button" className="guias-b" onClick={abrir} aria-haspopup="dialog">
        <BookOpen aria-hidden="true" focusable="false" />Lo que ya sabe
      </button>
      <dialog ref={dialogo} className="guias" aria-label={`Lo que ya sabe ${nombre}`} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        <header>
          <div>
            <h2>Lo que ya sabe {nombre}</h2>
            <p>{datos ? `${datos.mision} Normas comprobadas el ${fechaLarga(datos.verificado)}.` : "Las guías que consulta para responderte."}</p>
          </div>
          <Boton variante="secundario" tam={40} onClick={() => dialogo.current?.close()}>Cerrar</Boton>
        </header>
        <div>
          {fallo && <p className="carga" role="alert">No pudimos cargar las guías. <Boton variante="fantasma" tam={40} onClick={abrir}>Reintentar</Boton></p>}
          {!datos && !fallo && <p className="carga" role="status">Cargando las guías…</p>}
          {datos?.guias.map((g) => (
            <details key={g.id}>
              <summary>
                <b>{g.titulo}</b>
                <small>{g.resumen}</small>
                <ChevronDown aria-hidden="true" focusable="false" />
              </summary>
              <div className="texto">
                <RespuestaMarkdown>{g.contenido}</RespuestaMarkdown>
                {g.fuentes.length > 0 && (
                  <p className="fuentes">
                    Fuentes:{" "}
                    {g.fuentes.map((f, i) => (
                      <span key={f.norma + f.url}>
                        {i > 0 && " · "}
                        <a href={f.url} target="_blank" rel="noopener noreferrer">{f.norma}</a>
                      </span>
                    ))}
                  </p>
                )}
              </div>
            </details>
          ))}
        </div>
      </dialog>
    </>
  );
}
