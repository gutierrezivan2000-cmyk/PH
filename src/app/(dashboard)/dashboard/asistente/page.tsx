"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BarraDeUso, type UsoVista } from "@/components/agents/BarraDeUso";
import { GuiasDeAgente } from "@/components/agents/GuiasDeAgente";
import { Header } from "@/components/dashboard/Header";
import { Pedir } from "@/components/dashboard/Pedir";
import { AGENTES, Boton, CabeceraPieza, FranjaPreparacion, Pagina, Pieza, Sigilo, type AgenteId } from "@/components/kit";
import { SUGERENCIAS } from "@/lib/agent-sugerencias";
import { AGENTS, AGENT_IDS, INCLUDED_AGENT_IDS } from "@/lib/agents";

interface AgentUsage {
  chat: ({ ilimitado: false } & UsoVista) | { ilimitado: true } | null;
}

const CSS_ASISTENTE = `
.asis-pedir { max-width: 860px; margin-bottom: 40px; }
.asis-equipo { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; margin: 0; padding: 0; list-style: none; }
.asis-ag { display: grid; grid-template-columns: 48px minmax(0, 1fr); gap: 0 16px; align-content: start; height: 100%; padding: 20px 20px 14px; border-radius: 14px; background: var(--surface-1); border: 1px solid var(--line); }
.asis-ag > .k-sg { --t: 48px; }
.asis-ag h2 { margin: 0; font: 700 23px/1.1 var(--f-titulo); }
.asis-ag .of { margin: 3px 0 0; font-size: 15px; color: var(--ink-3); }
.asis-ag .que { grid-column: 1 / -1; margin: 14px 0 12px; font-size: 16px; line-height: 1.5; color: var(--ink-2); }
.asis-ag ul { grid-column: 1 / -1; margin: 0; padding: 0; list-style: none; border-top: 1px solid var(--line); }
.asis-ag li a { display: flex; align-items: center; min-height: 44px; padding: 8px 2px; border-bottom: 1px solid var(--line); font-size: 15.5px; line-height: 1.35; color: var(--ink); text-decoration: none; }
.asis-ag li a:hover { color: var(--accent-text); }
.asis-ag footer { grid-column: 1 / -1; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px 12px; margin-top: 12px; }
.asis-como { margin-top: 48px; max-width: 72ch; }
.asis-como h2 { margin: 0 0 10px; font: 700 21px/1.2 var(--f-titulo); }
.asis-como p { margin: 0 0 12px; font-size: 16px; line-height: 1.55; color: var(--ink-2); }
@media (max-width: 1000px) { .asis-equipo { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 860px) { .asis-pedir { margin-bottom: 28px; } .asis-ag { padding: 16px 16px 10px; } }
`;

export default function AsistentePage() {
  const [usage, setUsage] = useState<AgentUsage | null>(null);
  const [accessible, setAccessible] = useState<string[]>([...INCLUDED_AGENT_IDS]);

  useEffect(() => {
    fetch("/api/agents/usage")
      .then((r) => r.json())
      .then((data) => {
        if (data && "chat" in data) setUsage({ chat: data.chat });
        if (Array.isArray(data?.accessibleAgents)) setAccessible(data.accessibleAgents);
      })
      .catch(console.error);
  }, []);

  const activos = AGENT_IDS.filter((id) => accessible.includes(id)) as AgenteId[];
  const enPreparacion = AGENT_IDS.filter((id) => !accessible.includes(id)) as AgenteId[];

  return (
    <>
      <Header title="Asistente IA" />
      <style href="asistente-lista" precedence="default">{CSS_ASISTENTE}</style>
      <Pagina>
        <Pieza>
          <CabeceraPieza
            nn="04"
            titulo="Tu equipo de agentes"
            subtitulo="Cada uno conoce su oficio y tus copropiedades. Pide lo que necesites y responde quien más sabe del tema."
            acciones={
              // El porcentaje del chat que le queda a la cuenta (ver src/lib/uso-chat.ts). Sin tope para las cuentas beta.
              usage?.chat && !usage.chat.ilimitado && <BarraDeUso uso={usage.chat} />
            }
          />

          <div className="asis-pedir"><Pedir /></div>

          <ul className="asis-equipo">
            {activos.map((id) => (
              <li key={id}>
                <article className="asis-ag" aria-labelledby={`ag-${id}`}>
                  <Sigilo agente={id} />
                  <div>
                    <h2 id={`ag-${id}`}>{AGENTES[id].nombre}</h2>
                    <p className="of">{AGENTS[id].title}</p>
                  </div>
                  <p className="que">{AGENTS[id].description}</p>
                  <ul aria-label={`Ideas para ${AGENTES[id].nombre}`}>
                    {SUGERENCIAS[id].slice(0, 3).map((s) => (
                      // Abre el chat con la pregunta escrita en el redactor (no se envía sola).
                      <li key={s.titulo}><Link href={`/dashboard/asistente/${id}?pregunta=${encodeURIComponent(s.prompt)}`}>{s.titulo}</Link></li>
                    ))}
                  </ul>
                  <footer>
                    <GuiasDeAgente agente={id} />
                    <Boton variante="secundario" href={`/dashboard/asistente/${id}`}>Abrir chat con {AGENTES[id].nombre}</Boton>
                  </footer>
                </article>
              </li>
            ))}
          </ul>
          {enPreparacion.length > 0 && <FranjaPreparacion agentes={enPreparacion} />}

          <section className="asis-como" aria-labelledby="asis-como-t">
            <h2 id="asis-como-t">Cómo trabajan</h2>
            <p>Leen los datos reales de la copropiedad que tengas en foco: cartera, presupuesto, PQRS, vencimientos y reuniones. No tienes que contarles todo desde cero.</p>
            <p>Entregan archivos en Word, Excel o PDF, y entienden fotos, documentos y notas de voz. Cuando les pides hacer algo en la plataforma, como registrar un pago, te muestran la acción y tú la apruebas.</p>
            <p>Pueden equivocarse. En lo importante, verifica con la norma que citan o con tu abogado o contador.</p>
          </section>
        </Pieza>
      </Pagina>
    </>
  );
}
