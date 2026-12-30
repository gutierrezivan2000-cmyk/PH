"use client";

import { Check, Copy, Download, Pencil, RotateCcw } from "lucide-react";
import Link from "next/link";
import { memo, useRef, useState } from "react";
import { RespuestaMarkdown } from "@/components/agents/RespuestaMarkdown";
import { AGENTES, Sigilo, TipoArchivo, tipoDeArchivo, type AgenteId } from "@/components/kit";
import { peso } from "./archivos";
import { cuando } from "./fechas";
import type { Archivo, Mensaje } from "./useChatDeAgente";

/** El agente pensando: un edificio al que se le van encendiendo las ventanas (la misma idea del logotipo). */
export function Pensando({ agente, haciendo }: { agente: AgenteId; haciendo: string }) {
  return (
    <p className="ch-pensando" role="status" aria-label={`${AGENTES[agente].nombre}: ${haciendo}`}>
      <span className="ch-vent" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <i key={i} style={{ animationDelay: `${[0, 420, 180, 600, 90, 510, 300, 720, 240][i]}ms` }} />)}</span>
      <span aria-hidden="true">{haciendo}…</span>
    </p>
  );
}

function Archivos({ lista }: { lista: Archivo[] }) {
  if (lista.length === 0) return null;
  return (
    <ul className="ch-arch">
      {lista.map((a) => {
        const cuerpo = <><TipoArchivo>{tipoDeArchivo(a.name)}</TipoArchivo><span><b>{a.name}</b><small>{a.generado ? `Descargar, ${peso(a.size)}` : peso(a.size)}</small></span></>;
        return <li key={a.url}>{a.generado ? <a href={a.url} download={a.name}>{cuerpo}<Download aria-hidden="true" /></a> : <span className="f">{cuerpo}</span>}</li>;
      })}
    </ul>
  );
}

/** Copia con formato: pegada en Word o en un correo conserva tablas, listas y negritas; en un campo simple queda el texto. */
async function copiar(cuerpo: HTMLElement | null, texto: string): Promise<boolean> {
  try {
    const html = cuerpo?.querySelector(".k-md");
    if (html && typeof ClipboardItem !== "undefined" && navigator.clipboard.write) {
      const limpio = html.cloneNode(true) as HTMLElement;
      limpio.querySelectorAll("style").forEach((s) => s.remove());
      await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([limpio.innerHTML], { type: "text/html" }), "text/plain": new Blob([texto], { type: "text/plain" }) })]);
    } else await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    try { await navigator.clipboard.writeText(texto); return true; } catch { return false; }
  }
}

function BotonCopiar({ alCopiar }: { alCopiar: () => Promise<boolean> }) {
  const [ya, setYa] = useState(false);
  return (
    <button type="button" className="ch-ic" aria-label={ya ? "Copiado" : "Copiar"} title={ya ? "Copiado" : "Copiar"}
      onClick={async () => { if (await alCopiar()) { setYa(true); window.setTimeout(() => setYa(false), 1600); } }}>
      {ya ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
    </button>
  );
}

export const Pregunta = memo(function Pregunta({ m, alEditar }: { m: Mensaje; alEditar?: (m: Mensaje) => void }) {
  return (
    <div className="ch-u" data-id={m.id}>
      <Archivos lista={m.attachments ?? []} />
      {m.content && <div className="ch-globo">{m.content}</div>}
      <div className="ch-acc">
        <time dateTime={m.createdAt}>{cuando(m.createdAt)}</time>
        {alEditar && <button type="button" className="ch-ic" aria-label="Editar este mensaje" title="Editar" onClick={() => alEditar(m)}><Pencil aria-hidden="true" /></button>}
        {m.content && <BotonCopiar alCopiar={() => copiar(null, m.content)} />}
      </div>
    </div>
  );
});

export const Respuesta = memo(function Respuesta({ m, agente, haciendo, alRepetir }: {
  m: Mensaje; agente: AgenteId;
  /** Lo que está haciendo ahora mismo, si es la respuesta en curso. */
  haciendo?: string;
  alRepetir?: () => void;
}) {
  const cuerpo = useRef<HTMLDivElement>(null);
  const nombre = AGENTES[agente].nombre;
  return (
    <article className="ch-a" aria-label={`Respuesta de ${nombre}`} aria-busy={haciendo ? true : undefined}>
      <Sigilo agente={agente} className="ch-av" />
      <div ref={cuerpo} className="ch-cuerpo">
        {!haciendo && m.pasos && m.pasos.length > 0 && <p className="ch-pasos">{m.pasos.join(". ")}.</p>}
        {m.content && <RespuestaMarkdown>{m.content}</RespuestaMarkdown>}
        <Archivos lista={(m.attachments ?? []).filter((a) => a.generado)} />
        {haciendo && !(m.content && haciendo === "Pensando") && <Pensando agente={agente} haciendo={haciendo} />}
        {m.fallo && (
          <div className="ch-fallo" role="alert">
            <p>{m.fallo.texto}</p>
            {m.fallo.planes ? <Link className="k-btn k-40" href="/dashboard/suscripcion">Ver planes</Link> : alRepetir && <button type="button" className="k-btn k-sec k-40" onClick={alRepetir}>Intentar de nuevo</button>}
          </div>
        )}
        {!haciendo && m.content && (
          <div className="ch-acc">
            <BotonCopiar alCopiar={() => copiar(cuerpo.current, m.content)} />
            {alRepetir && <button type="button" className="ch-ic" aria-label="Responder otra vez" title="Responder otra vez" onClick={alRepetir}><RotateCcw aria-hidden="true" /></button>}
            <time dateTime={m.createdAt}>{cuando(m.createdAt)}</time>
          </div>
        )}
      </div>
    </article>
  );
});
