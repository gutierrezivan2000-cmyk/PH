"use client";

import { Search, SquarePen } from "lucide-react";
import { useState } from "react";
import { AGENTES, Sigilo } from "@/components/kit";
import type { AgentId } from "@/lib/agents";
import { cuando, porGrupos } from "./fechas";
import type { Conversacion } from "./useChatDeAgente";

const sinTildes = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Todas las conversaciones, con cualquiera de los agentes: nadie recuerda a cuál le preguntó. */
export function Conversaciones({ chats, fallo, alReintentar, actual, agente, alAbrir, alEmpezar }: {
  chats: Conversacion[] | null; fallo: boolean; alReintentar: () => void; actual: string | null; agente: AgentId;
  alAbrir: (c: Conversacion) => void; alEmpezar: () => void;
}) {
  const [busca, setBusca] = useState("");
  const [solo, setSolo] = useState(false);
  const visibles = (chats ?? []).filter((c) => (!solo || c.agentId === agente) && sinTildes(c.title).includes(sinTildes(busca.trim())));
  return (
    <>
      <button type="button" className="ch-nueva" onClick={alEmpezar}><SquarePen aria-hidden="true" />Nueva conversación</button>
      <label className="ch-buscar"><Search aria-hidden="true" /><input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar" aria-label="Buscar en tus conversaciones" /></label>
      <div className="k-seg ch-filtro" role="group" aria-label="Qué conversaciones se ven">
        <button type="button" aria-pressed={!solo} onClick={() => setSolo(false)}>Todas</button>
        <button type="button" aria-pressed={solo} onClick={() => setSolo(true)}>Con {AGENTES[agente].nombre}</button>
      </div>
      <div className="ch-lista">
        {fallo ? (
          <p className="ch-vacio" role="alert">No pudimos cargar tus conversaciones. <button type="button" onClick={alReintentar}>Reintentar</button></p>
        ) : chats === null ? (
          <div className="ch-esq" role="status" aria-label="Cargando tus conversaciones"><i /><i /><i /><i /></div>
        ) : visibles.length === 0 ? (
          <p className="ch-vacio">{busca ? `Nada con «${busca}».` : solo ? `Todavía no has hablado con ${AGENTES[agente].nombre}.` : "Aquí quedan guardadas tus conversaciones."}</p>
        ) : (
          porGrupos(visibles).map((g) => (
            <section key={g.grupo} aria-label={g.grupo}>
              <h3>{g.grupo}</h3>
              <ul>
                {g.chats.map((c) => (
                  <li key={c.id}>
                    <button type="button" aria-current={c.id === actual ? "true" : undefined} onClick={() => alAbrir(c)} title={`${c.title}. ${AGENTES[c.agentId].nombre}, ${cuando(c.updatedAt)}`}>
                      <Sigilo agente={c.agentId} ancho={28} />
                      <span><b>{c.title}</b><small>{AGENTES[c.agentId].nombre}, {cuando(c.updatedAt)}</small></span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </>
  );
}
