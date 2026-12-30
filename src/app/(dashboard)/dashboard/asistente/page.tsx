"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BarraDeUso, type UsoVista } from "@/components/agents/BarraDeUso";
import { GuiasDeAgente } from "@/components/agents/GuiasDeAgente";
import { Header } from "@/components/dashboard/Header";
import { Pedir } from "@/components/dashboard/Pedir";
import { AGENTES, BandaDeEquipo, Boton, CabeceraPieza, FranjaPreparacion, Pagina, Pieza, type AgenteId } from "@/components/kit";
import { SUGERENCIAS } from "@/lib/agent-sugerencias";
import { AGENTS, AGENT_IDS, INCLUDED_AGENT_IDS } from "@/lib/agents";

interface AgentUsage {
  chat: ({ ilimitado: false } & UsoVista) | { ilimitado: true } | null;
}

const CSS_ASISTENTE = `
.ag-detalle { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); gap: 28px 56px; padding: 30px 0 8px; }
.ag-detalle h2 { margin: 0; font: 740 34px/1.05 var(--f-titulo); letter-spacing: -.012em; }
.ag-detalle h2 span { display: block; margin-top: 4px; font: 400 17px/1.3 var(--f-texto); letter-spacing: 0; color: var(--ink-3); }
.ag-detalle .que { max-width: 46ch; margin: 14px 0 20px; font-size: 18px; line-height: 1.5; color: var(--ink-2); }
.ag-acc { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 20px; }
.ag-detalle h3 { margin: 6px 0 4px; font: 650 16px/1.3 var(--f-texto); color: var(--ink-3); }
.ag-detalle ul { margin: 0; padding: 0; list-style: none; }
.ag-detalle li a { display: block; padding: 13px 0; border-bottom: 1px solid var(--line-strong); color: var(--ink); text-decoration: none; }
.ag-detalle li:last-child a { border-bottom: 0; }
.ag-detalle li a:hover b { color: var(--accent-text); text-decoration: underline; text-underline-offset: 3px; }
.ag-detalle li b { display: block; font-size: 17px; font-weight: 600; line-height: 1.3; }
.ag-detalle li small { display: block; margin-top: 2px; font-size: 15px; line-height: 1.4; color: var(--ink-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ag-pedir { max-width: 780px; margin-top: 44px; }
.ag-pedir h2, .asis-como h2 { margin: 0 0 12px; font: 700 23px/1.2 var(--f-titulo); }
.asis-como { margin-top: 52px; max-width: 72ch; }
.asis-como p { margin: 0 0 12px; font-size: 16.5px; line-height: 1.55; color: var(--ink-2); }
@media (max-width: 1000px) { .ag-detalle { grid-template-columns: minmax(0, 1fr); gap: 22px; padding-top: 22px; } }
@media (max-width: 860px) { .ag-detalle h2 { font-size: 29px; } .ag-detalle .que { font-size: 17px; } }
`;

export default function AsistentePage() {
  const [usage, setUsage] = useState<AgentUsage | null>(null);
  const [elegido, setElegido] = useState<AgenteId>("themis");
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

  const enPreparacion = AGENT_IDS.filter((id) => !accessible.includes(id)) as AgenteId[];

  return (
    <>
      <Header title="Agentes" />
      <style href="asistente-lista" precedence="default">{CSS_ASISTENTE}</style>
      <Pagina>
        <Pieza>
          <CabeceraPieza
            nn="04"
            titulo="Tu equipo de agentes"
            subtitulo="Cada uno conoce su oficio y los datos de tus copropiedades."
            acciones={
              // El porcentaje del chat que le queda a la cuenta (ver src/lib/uso-chat.ts). Sin tope para las cuentas beta.
              usage?.chat && !usage.chat.ilimitado && <BarraDeUso uso={usage.chat} />
            }
          />

          <BandaDeEquipo elegido={elegido} alElegir={setElegido} controla="ag-detalle" etiqueta="Elige un agente" />
          <section id="ag-detalle" role="tabpanel" aria-label={AGENTES[elegido].nombre} className="ag-detalle">
            <div>
              <h2>{AGENTES[elegido].nombre} <span>{AGENTS[elegido].title}</span></h2>
              <p className="que">{AGENTS[elegido].description}</p>
              <div className="ag-acc">
                {accessible.includes(elegido) && <Boton href={`/dashboard/asistente/${elegido}`}>Hablar con {AGENTES[elegido].nombre}</Boton>}
                <GuiasDeAgente key={elegido} agente={elegido} />
              </div>
            </div>
            <div>
              <h3>Pídele, por ejemplo</h3>
              <ul>
                {SUGERENCIAS[elegido].map((s) => (
                  // Abre el chat con la pregunta escrita en el redactor (no se envía sola).
                  <li key={s.titulo}><Link href={`/dashboard/asistente/${elegido}?pregunta=${encodeURIComponent(s.prompt)}`}><b>{s.titulo}</b><small>{s.prompt}</small></Link></li>
                ))}
              </ul>
            </div>
          </section>

          <section className="ag-pedir" aria-labelledby="ag-pedir-t">
            <h2 id="ag-pedir-t">¿No sabes a quién preguntarle?</h2>
            <Pedir />
          </section>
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
