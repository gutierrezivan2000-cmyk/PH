/**
 * Los planes como se le muestran al cliente (página de ventas y Suscripción): una sola fuente para que nunca digan cosas distintas.
 * Los topes que se aplican de verdad viven en `PLANS` y `TRIAL_LIMITS` (lib/epayco.ts); planes-publicos.test.ts comprueba que coincidan.
 */
export type PlanPublicoId = "pro" | "business" | "elite";

export type PlanPublico = {
  id: PlanPublicoId;
  nombre: string;
  /** Pesos colombianos al mes. */
  cop: number;
  para: string;
  recomendado?: boolean;
  copropiedades: number | null;
  documentos: number;
  horasDeReunion: number;
  /** Lo que incluye, en el orden en que importa. */
  incluye: string[];
};

export const PLANES_PUBLICOS: PlanPublico[] = [
  {
    id: "pro",
    nombre: "Pro",
    cop: 99_900,
    para: "Para quien administra hasta 3 copropiedades",
    copropiedades: 3,
    documentos: 15,
    horasDeReunion: 8,
    incluye: [
      "Hasta 3 copropiedades",
      "Los seis agentes de IA",
      "15 generaciones de informes y actas al mes",
      "8 horas de reuniones al mes, con transcripción y acta",
      "Bitácora de vencimientos y asambleas",
      "Residentes con portal propio, comunicados y certificados",
    ],
  },
  {
    id: "business",
    nombre: "Business",
    cop: 299_900,
    para: "Para quien lleva la gestión completa de hasta 10",
    recomendado: true,
    copropiedades: 10,
    documentos: 40,
    horasDeReunion: 24,
    incluye: [
      "Todo lo de Pro, para hasta 10 copropiedades",
      "Cartera: cuotas, pagos, intereses y cartas de cobro",
      "Pagos en línea de tus residentes, con tu cuenta de ePayco",
      "Presupuesto y ejecución",
      "PQRS con plazos de respuesta",
      "40 generaciones y 24 horas de reuniones al mes",
      "El triple de uso de los agentes",
    ],
  },
  {
    id: "elite",
    nombre: "Élite",
    cop: 749_900,
    para: "Para empresas de administración",
    copropiedades: null,
    documentos: 100,
    horasDeReunion: 60,
    incluye: [
      "Todo lo de Business, sin límite de copropiedades",
      "Portafolio: todas tus copropiedades en una pantalla",
      "Informes de todo el portafolio en lote",
      "100 generaciones y 60 horas de reuniones al mes",
      "Ocho veces el uso de los agentes de Pro",
    ],
  },
];

/** Lo que solo se abre desde cada plan: es lo que se pierde al bajar de él. */
const SOLO_DESDE: Record<Exclude<PlanPublicoId, "pro">, string[]> = {
  business: [
    "Cartera: cuotas, pagos, intereses y cartas de cobro",
    "Los pagos en línea de tus residentes",
    "Presupuesto y ejecución",
    "PQRS con plazos de respuesta",
  ],
  elite: ["Portafolio con todas tus copropiedades", "Informes de todo el portafolio en lote"],
};

const NIVEL: Record<PlanPublicoId, number> = { pro: 0, business: 1, elite: 2 };

/**
 * Lo que alguien deja de tener si paga `nuevo`, para decírselo ANTES de pagar: el cambio es inmediato. Vacío si no pierde nada.
 * La prueba gratis abre los módulos de Business, así que quien elige Pro también los pierde.
 */
export function loQuePierdes(actual: PlanPublicoId | "prueba", nuevo: PlanPublicoId): string[] {
  const desde = NIVEL[actual === "prueba" ? "business" : actual];
  const hasta = NIVEL[nuevo];
  if (desde <= hasta) return [];
  const pierde = (["elite", "business"] as const).filter((p) => NIVEL[p] <= desde && NIVEL[p] > hasta).flatMap((p) => SOLO_DESDE[p]);
  if (actual === "prueba") return pierde;
  const antes = PLANES_PUBLICOS.find((p) => p.id === actual)!;
  const ahora = PLANES_PUBLICOS.find((p) => p.id === nuevo)!;
  return [
    ...pierde,
    `Cupo: hasta ${ahora.copropiedades} copropiedades y ${ahora.documentos} documentos al mes (hoy: ${antes.copropiedades ?? "sin límite"} y ${antes.documentos})`,
  ];
}

export const PRUEBA_PUBLICA = { dias: 7, documentos: 5, horasDeReunion: 2 };

export const enPesos = (n: number) => `$${n.toLocaleString("es-CO")}`;
