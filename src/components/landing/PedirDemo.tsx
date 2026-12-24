"use client";

import { ArrowRight, ArrowUp } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { AGENTES, Sigilo, type AgenteId } from "@/components/kit/Sigilo";
import { elegirAgente } from "@/lib/agentes/enrutar";
import { EJEMPLOS } from "./datos";

/** El mismo cuadro del producto: se escribe un pedido y se ve quién lo atiende. Las respuestas son ejemplos fijos y así se dice. */
export function PedirDemo() {
  const id = useId();
  const [texto, setTexto] = useState(EJEMPLOS[0].pide);
  const [visto, setVisto] = useState(EJEMPLOS[0].pide);
  const elegido = elegirAgente(texto).agente as AgenteId;
  const ejemplo = EJEMPLOS.find((e) => e.pide === visto);
  const quien = (ejemplo?.agente ?? elegirAgente(visto).agente) as AgenteId;

  return (
    <div className="lp-pedir">
      <form onSubmit={(e) => { e.preventDefault(); if (texto.trim()) setVisto(texto.trim()); }}>
        <label htmlFor={id}>Pídele algo a tu equipo</label>
        <div className="lp-caja">
          <textarea id={id} rows={2} maxLength={400} value={texto} onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (texto.trim()) setVisto(texto.trim()); } }} />
          <div className="lp-caja-pie">
            <span className="lp-quien" aria-live="polite"><Sigilo agente={elegido} ancho={20} /><b>{AGENTES[elegido].nombre}</b> {AGENTES[elegido].oficio}</span>
            <button type="submit" aria-label="Ver quién responde"><ArrowUp aria-hidden="true" focusable="false" /></button>
          </div>
        </div>
      </form>
      <ul className="lp-ideas" aria-label="Ejemplos">
        {EJEMPLOS.map((e) => (
          <li key={e.agente}>
            <button type="button" aria-pressed={visto === e.pide} onClick={() => { setTexto(e.pide); setVisto(e.pide); }}>
              {AGENTES[e.agente as AgenteId].oficio}
            </button>
          </li>
        ))}
      </ul>
      <div className="lp-resp" aria-live="polite">
        <div className="lp-resp-h">
          <Sigilo agente={quien} ancho={40} />
          <p><b>{AGENTES[quien].nombre}</b><span>{ejemplo ? "Ejemplo de respuesta" : "Le toca responder esto"}</span></p>
        </div>
        {ejemplo ? (
          <>
            {ejemplo.respuesta.map((t) => <p key={t}>{t}</p>)}
            {ejemplo.base && <p className="lp-base">{ejemplo.base}</p>}
          </>
        ) : (
          <>
            <p>{AGENTES[quien].nombre} se encarga. En tu cuenta te respondería con los datos de tu copropiedad y tu reglamento.</p>
            <Link className="lp-enlace" href="/login?mode=register">Pruébalo con tu edificio <ArrowRight aria-hidden="true" focusable="false" /></Link>
          </>
        )}
      </div>
    </div>
  );
}
