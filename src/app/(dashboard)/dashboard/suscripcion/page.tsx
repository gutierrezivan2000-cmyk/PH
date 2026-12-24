"use client";

import { Building2, CreditCard, Crown, Rocket, type LucideIcon } from "lucide-react";
import { useState, useCallback, useEffect, type ReactNode } from "react";
import { Header } from "@/components/dashboard/Header";
import { UsageCard, estadoDelPlan, type UsageData } from "@/components/dashboard/UsageCard";
import { puedeRenovar } from "@/lib/plan";
import { PLANES_PUBLICOS, enPesos, type PlanPublicoId } from "@/lib/planes-publicos";
import {
  Aviso,
  Boton,
  CabeceraPieza,
  Estado,
  Pagina,
  Pieza,
  Reticula,
  TarjetaPlan,
  type Tono,
} from "@/components/kit";
import Script from "next/script";

const IS_DEMO = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

declare global {
  interface Window {
    ePayco?: {
      checkout: {
        configure: (config: { key: string; test: boolean }) => {
          open: (data: Record<string, string>) => void;
        };
      };
    };
  }
}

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
.k-susc-nota { margin: 14px 0 0; font-size: 14px; line-height: 1.4; color: var(--ink-2); max-width: 78ch; }
`;

export default function SuscripcionPage() {
  const [loadingPlan, setLoadingPlan] = useState<PlanId | null>(null);
  // Track ePayco readiness, but never let it permanently disable the buttons:
  // on SPA re-mount next/script's onLoad won't fire again, so we also seed the
  // state from window on mount and fall back to a click-time check.
  const [, setEpaycoReady] = useState(false);
  const [error, setError] = useState("");
  // Uso y estado del plan: la misma respuesta de /api/usage que pinta UsageCard.
  const [datos, setDatos] = useState<(UsageData & { leidoEn: number }) | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined" && window.ePayco) setEpaycoReady(true);
  }, []);

  const handleSubscribe = useCallback(async (planType: PlanId) => {
    setLoadingPlan(planType);
    setError("");
    try {
      const res = await fetch("/api/epayco/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: planType }),
      });
      const data = await res.json();

      if (data.url) {
        window.location.href = data.url;
        return;
      }
      if (data.error) {
        setError(data.error);
        return;
      }
      if (!data.checkoutConfig || !data.publicKey) {
        setError("Error de configuración. Intenta de nuevo.");
        return;
      }
      if (!window.ePayco) {
        setError("El módulo de pago aún no ha cargado. Espera unos segundos e intenta de nuevo.");
        return;
      }

      const handler = window.ePayco.checkout.configure({
        key: data.publicKey,
        test: data.isTest,
      });
      handler.open(data.checkoutConfig);
    } catch {
      setError("Error de conexión. Intenta de nuevo.");
    } finally {
      setLoadingPlan(null);
    }
  }, []);

  /* ── Plan actual (de /api/usage: la misma puerta que decide el acceso) ── */
  const vigente = datos?.planStatus === "active" || datos?.planStatus === "grace";
  const planActual: PlanId | null = vigente && datos?.planName ? datos.planName : null;
  const estado = datos ? estadoDelPlan(datos, datos.leidoEn) : null;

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
      {!IS_DEMO && (
        <Script
          src="https://checkout.epayco.co/checkout.js"
          onReady={() => setEpaycoReady(true)}
          onLoad={() => setEpaycoReady(true)}
          strategy="afterInteractive"
        />
      )}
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

          <UsageCard alCargar={(d) => setDatos({ ...d, leidoEn: Date.now() })} />

          <h2 className="k-sr">Planes</h2>

          {error && (
            <div style={{ marginTop: 16 }}>
              <Aviso enLinea tipo="error" titulo="No se pudo iniciar el pago." texto={error} />
            </div>
          )}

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
                  onClick={() => handleSubscribe(plan.id)}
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
    </div>
  );
}
