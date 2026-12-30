"use client";

import { Building2, CreditCard, Crown, Rocket, TriangleAlert, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useCallback, useEffect, type ReactNode } from "react";
import { Header } from "@/components/dashboard/Header";
import { avisarUno } from "@/components/dashboard/avisarUno";
import { UsageCard, estadoDelPlan, type UsageData } from "@/components/dashboard/UsageCard";
import { puedeRenovar } from "@/lib/plan";
import { abrirVentanaDePago, AVISO_EPAYCO_BLOQUEADO, cargarEpayco } from "@/lib/epayco-cliente";
import { PLANES_PUBLICOS, enPesos, loQuePierdes, type PlanPublicoId } from "@/lib/planes-publicos";
import type { PagoEnCurso } from "@/lib/pagos-suscripcion";
import {
  Aviso,
  Boton,
  CabeceraPieza,
  Estado,
  Modal,
  Pagina,
  Pieza,
  Reticula,
  TarjetaPlan,
  type Tono,
} from "@/components/kit";

const IS_DEMO = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

type PlanId = PlanPublicoId;

/** Cada plan con su icono y color: 🚀 Pro azul · 🏢 Business violeta · 👑 Élite ámbar. */
const PLAN_VISUAL: Record<PlanId, { icono: LucideIcon; tono: Tono }> = {
  pro: { icono: Rocket, tono: "blue" },
  business: { icono: Building2, tono: "violet" },
  elite: { icono: Crown, tono: "amber" },
};

/** «Elegir Business», «Cambiar a Élite» o «Renovar Pro»: el verbo dice lo que va a pasar. */
const NOMBRE_PLAN = Object.fromEntries(PLANES_PUBLICOS.map((p) => [p.id, p.nombre])) as Record<PlanId, string>;

/* Rejilla de planes: 3 × 4 columnas; en móvil (k-r12 pasa a una columna) se apilan.
   En escritorio, las filas de las tres tarjetas se alinean con subgrid (etiqueta,
   nombre, para quién, precio, equivalencia, beneficios, acción): así el precio y
   la lista empiezan a la misma altura aunque «para quién» o la etiqueta de
   «Recomendado» partan en dos líneas (p. ej. a 1024 px). */
const CSS_SUSCRIPCION = `
.k-susc-sub { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; }
.k-planes { row-gap: 16px; margin-top: 26px; }
.k-planes > div { grid-column: span 4; display: flex; min-width: 0; }
.k-planes > div > .k-plan { flex: 1 1 auto; }
@media (min-width: 861px) {
  .k-planes { row-gap: 0; }
  .k-planes > div { display: grid; grid-row: span 7; grid-template-rows: subgrid; }
  .k-planes > div > .k-plan { display: grid; grid-row: span 7; grid-template-rows: subgrid; row-gap: 0; }
  .k-planes .k-plan > .tag { grid-row: 1; justify-self: start; }
  .k-planes .k-plan > h3 { grid-row: 2; }
  .k-planes .k-plan > .para { grid-row: 3; }
  .k-planes .k-plan > .precio { grid-row: 4; }
  .k-planes .k-plan > .equiv { grid-row: 5; }
  .k-planes .k-plan > ul { grid-row: 6; }
  .k-planes .k-plan > .pie { grid-row: 7; align-self: end; }
}
.k-susc-pierde { margin: 10px 0; padding-left: 20px; list-style: disc; }
.k-susc-pierde li { margin: 4px 0; }
.k-susc-nota { margin: 14px 0 0; font-size: 14px; line-height: 1.4; color: var(--ink-2); max-width: 78ch; }
`;

export default function SuscripcionPage() {
  const router = useRouter();
  const [loadingPlan, setLoadingPlan] = useState<PlanId | null>(null);
  // Uso y estado del plan: la misma respuesta de /api/usage que pinta UsageCard.
  const [datos, setDatos] = useState<(UsageData & { leidoEn: number }) | null>(null);
  // Un pago de PSE o efectivo que ePayco todavía no confirma: sin decirlo, la persona cree que no pagó y paga dos veces.
  const [enCurso, setEnCurso] = useState<PagoEnCurso | null>(null);
  // Plan que se eligió y que pide una confirmación antes de cobrar (se pierde algo, o ya hay un pago en camino).
  const [porConfirmar, setPorConfirmar] = useState<PlanId | null>(null);

  const consultarEnCurso = useCallback(() => {
    fetch("/api/epayco/verificar")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setEnCurso(d?.pago ?? null))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (IS_DEMO) return;
    // Se adelanta la descarga para que el pago abra al primer clic. Si falla, se reintenta (y se avisa) al elegir un plan.
    cargarEpayco().catch(() => {});
    consultarEnCurso();
  }, [consultarEnCurso]);

  const pagar = useCallback(async (planType: PlanId) => {
    // El aviso flota: las tarjetas se apilan en el celular y un error encima de la primera no se veía al pulsar la última.
    const fallo = (texto: string) => avisarUno({ tipo: "error", titulo: "No se pudo iniciar el pago.", texto });
    setLoadingPlan(planType);
    try {
      // Primero la ventana de pago: si no puede abrir, no se deja una orden pendiente en cada intento.
      if (!(await cargarEpayco().catch(() => null))) return void fallo(AVISO_EPAYCO_BLOQUEADO);

      const res = await fetch("/api/epayco/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: planType }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.error) return void fallo(data.error || "Intenta de nuevo en un momento.");
      if (!data.ventana) return void fallo("El pago en línea aún no está disponible. Escríbenos a soporte@sophiagrouph.com.");

      const abierta = await abrirVentanaDePago(data.ventana, {
        alCerrar: (referencia) => (referencia ? router.push(`/dashboard/epayco/response?ref_payco=${encodeURIComponent(referencia)}`) : consultarEnCurso()),
        alFallar: () => fallo("ePayco no pudo procesar el pago. Intenta de nuevo o usa otro medio."),
      }).then(() => true, () => false);
      if (!abierta) fallo(AVISO_EPAYCO_BLOQUEADO);
    } catch {
      fallo("No hay conexión. Revisa tu internet e intenta de nuevo.");
    } finally {
      setLoadingPlan(null);
    }
  }, [router, consultarEnCurso]);

  /* ── Plan actual (de /api/usage: la misma puerta que decide el acceso) ── */
  const vigente = datos?.planStatus === "active" || datos?.planStatus === "grace";
  const planActual: PlanId | null = vigente && datos?.planName ? datos.planName : null;
  const estado = datos ? estadoDelPlan(datos, datos.leidoEn) : null;

  // Lo que se deja de tener al pagar un plan menor. La prueba gratis también abre los módulos de Business.
  const pierdeCon = (plan: PlanId) => {
    const actual = planActual ?? (datos?.planStatus === "trialing" ? "prueba" : null);
    return actual ? loQuePierdes(actual, plan) : [];
  };
  const elegir = (plan: PlanId) => {
    if (enCurso || pierdeCon(plan).length > 0) setPorConfirmar(plan);
    else void pagar(plan);
  };
  const pierde = porConfirmar ? pierdeCon(porConfirmar) : [];

  let subtitulo: ReactNode = "Tu plan, tu uso y tus pagos";
  if (datos?.planStatus === "active" && planActual) {
    const hasta = datos.periodEndsAt
      ? new Date(datos.periodEndsAt).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" })
      : null;
    subtitulo = `Plan ${NOMBRE_PLAN[planActual]}${hasta ? `, vigente hasta el ${hasta}` : ""}`;
  } else if (estado) {
    subtitulo = <Estado tipo={estado.tipo}>{estado.texto}</Estado>;
  }

  return (
    <div>
      <style href="k-suscripcion-local" precedence="default">
        {CSS_SUSCRIPCION}
      </style>

      <Header title="Suscripción" />

      <Pagina>
        <Pieza>
          <CabeceraPieza titulo="Suscripción" subtitulo={subtitulo} />

          {IS_DEMO && (
            <div style={{ marginBottom: 24 }}>
              <Aviso
                enLinea
                rol={null}
                tipo="info"
                titulo="Demo activo."
                texto="Puedes ver los planes, pero en la demostración no se procesan pagos."
              />
            </div>
          )}

          {enCurso && (
            <div style={{ marginBottom: 24 }}>
              {enCurso.estado === "en_proceso" ? (
                <Aviso
                  enLinea
                  tipo="info"
                  titulo={`Tienes un pago en proceso (ref. ${enCurso.ref}).`}
                  texto={`Plan ${NOMBRE_PLAN[enCurso.plan]}, ${enPesos(enCurso.monto)}. Con PSE o efectivo puede tardar; tu plan se activa solo cuando el banco lo apruebe. No pagues otra vez.`}
                  // Enlace a la pantalla del resultado: vuelve a preguntarle a ePayco y, si ya se aprobó, activa el plan.
                  accion={{ etiqueta: "Comprobar ahora", href: `/dashboard/epayco/response?ref_payco=${encodeURIComponent(enCurso.ref)}` }}
                />
              ) : (
                <Aviso
                  enLinea
                  tipo="aviso"
                  titulo={`Estamos revisando tu pago (ref. ${enCurso.ref}).`}
                  texto="El valor que cobró ePayco no es el del plan. Escríbenos a soporte@sophiagrouph.com con esa referencia y lo resolvemos."
                />
              )}
            </div>
          )}

          <UsageCard alCargar={(d) => setDatos({ ...d, leidoEn: Date.now() })} />

          <h2 className="k-sr">Planes</h2>

          {/* ── Planes ────────────────────────────────────────────────── */}
          <Reticula className="k-planes">
            {PLANES_PUBLICOS.map((plan) => {
              const isLoading = loadingPlan === plan.id;
              const esActual = planActual === plan.id;
              // El plan vigente se puede volver a pagar cuando está por terminar (el mes se suma); antes, no hay nada que comprar.
              const aunNo = esActual && datos?.planStatus === "active" && !puedeRenovar(datos.periodEndsAt, datos.leidoEn);
              const boton = (
                <Boton
                  variante={plan.recomendado ? "primario" : "secundario"}
                  icono={CreditCard}
                  onClick={() => elegir(plan.id)}
                  disabled={IS_DEMO || aunNo || (loadingPlan !== null && !isLoading)}
                  cargando={isLoading}
                  textoCargando="Abriendo ePayco…"
                >
                  {aunNo ? "Tu plan actual" : esActual ? `Renovar ${plan.nombre}` : planActual ? `Cambiar a ${plan.nombre}` : `Elegir ${plan.nombre}`}
                </Boton>
              );
              return (
                <div key={plan.id}>
                  <TarjetaPlan
                    id={`plan-${plan.id}`}
                    nombre={plan.nombre}
                    icono={PLAN_VISUAL[plan.id].icono}
                    tono={PLAN_VISUAL[plan.id].tono}
                    para={plan.para}
                    precio={enPesos(plan.cop).slice(1)}
                    equivalencia={esActual ? "Tu plan actual" : undefined}
                    beneficios={plan.incluye}
                    recomendado={plan.recomendado ? "Recomendado" : undefined}
                    className={esActual && !plan.recomendado ? "es-actual" : undefined}
                    accion={boton}
                  />
                </div>
              );
            })}
          </Reticula>

          <p className="k-susc-nota">
            Pagas en pesos con tarjeta, PSE o efectivo a través de ePayco. Cada pago cubre un mes y no hay cobros automáticos: tú
            decides si renuevas, y el mes nuevo se suma al que está corriendo. Si cambias de plan antes de tiempo, los días que ya pagaste
            se convierten en días del plan nuevo. Los seis agentes y los módulos que ves en tu plan están incluidos, sin complementos aparte.
          </p>
        </Pieza>
      </Pagina>

      {/* Antes de cobrar: qué se pierde con un plan menor y si ya hay otro pago en camino */}
      <Modal
        abierto={porConfirmar !== null}
        alCerrar={() => setPorConfirmar(null)}
        titulo={porConfirmar ? (planActual && pierde.length > 0 ? `¿Cambiar a ${NOMBRE_PLAN[porConfirmar]}?` : `¿Pagar ${NOMBRE_PLAN[porConfirmar]}?`) : ""}
        icono={TriangleAlert}
        tono="amber"
        acciones={
          <>
            <Boton variante="secundario" onClick={() => setPorConfirmar(null)}>Cancelar</Boton>
            <Boton
              icono={CreditCard}
              onClick={() => {
                const plan = porConfirmar;
                setPorConfirmar(null);
                if (plan) void pagar(plan);
              }}
            >
              Continuar al pago
            </Boton>
          </>
        }
      >
        {enCurso && (
          <p>
            Ya tienes un pago {enCurso.estado === "en_proceso" ? "en proceso" : "en revisión"} (ref. {enCurso.ref}) por el plan {NOMBRE_PLAN[enCurso.plan]}. Si
            pagas otra vez y los dos se aprueban, se te cobrarán los dos.
          </p>
        )}
        {porConfirmar && pierde.length > 0 && (
          <>
            <p>
              {planActual ? "El cambio es inmediato: al pagar dejas de tener" : `Tu prueba incluye funciones que ${NOMBRE_PLAN[porConfirmar]} no tiene. Al pagar dejas de tener`}
              :
            </p>
            <ul className="k-susc-pierde">
              {pierde.map((x) => <li key={x}>{x}</li>)}
            </ul>
            <p>Lo que ya registraste no se borra: vuelve a aparecer si tomas de nuevo un plan que lo incluya.</p>
          </>
        )}
      </Modal>
    </div>
  );
}
