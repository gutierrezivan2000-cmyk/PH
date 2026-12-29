// Compliance calendar rules engine.
//
// Pure functions — no DB, no AI. Auto items are derived from each property's
// building profile (Property.features) plus fixed legal obligations (Ley 675
// and related norms). The API layer merges these with ComplianceRecord rows
// (done/dismissed marks + custom items) and with Generation data (monthly
// report status).
//
// Las fechas se calculan con el calendario de Bogotá (lib/dias-habiles) y no con la zona del servidor: en producción el servidor
// corre en UTC y una asamblea de las 7 p. m. allá ya es «mañana», así que todos sus términos salían corridos un día.

import { diasEntre, fechaEnBogota, sumarDias, sumarDiasHabiles, sumarMeses } from "@/lib/dias-habiles";

export interface BuildingFeatures {
  ascensor?: boolean;
  piscina?: boolean;
  plantaElectrica?: boolean;
  gimnasio?: boolean;
  empleadosDirectos?: boolean;
  /** "YYYY-MM-DD" — next/last known expiry of the common-areas insurance. */
  polizaVence?: string | null;
  /** Monthly late-interest rate (%) used by cartera (legal cap: 1.5× IBC, Art. 30 Ley 675). */
  tasaMora?: number | null;
}

export type ComplianceCategory =
  | "legal"
  | "poliza"
  | "mantenimiento"
  | "sgsst"
  | "finanzas"
  | "informe"
  | "asamblea"
  | "custom";

export const CATEGORY_LABELS: Record<ComplianceCategory, string> = {
  legal: "Legal",
  poliza: "Póliza",
  mantenimiento: "Mantenimiento",
  sgsst: "SG-SST",
  finanzas: "Finanzas",
  informe: "Informe",
  asamblea: "Asamblea",
  custom: "Recordatorio",
};

export interface AutoItem {
  key: string;
  title: string;
  description: string;
  category: ComplianceCategory;
  /** ISO date "YYYY-MM-DD" (local, no time component). */
  dueDate: string;
}

function iso(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function lastDayOfMonth(y: number, m: number): number {
  return new Date(y, m, 0).getDate();
}

/** Días calendario desde el instante `from` (su fecha en Bogotá) hasta la fecha. Negativo = vencida. */
export function daysUntil(dueDate: string, from: Date): number {
  return diasEntre(fechaEnBogota(from), dueDate);
}

const WINDOW_PAST_DAYS = 180; // keep overdue items visible for 6 months
const WINDOW_FUTURE_DAYS = 365;

/**
 * Auto obligations for one property, filtered to the visibility window
 * [today - 180d, today + 365d]. Keys are stable across runs so completion
 * marks (ComplianceRecord.itemKey) survive.
 */
export function generateAutoItems(
  features: BuildingFeatures | null | undefined,
  today: Date,
  /**
   * Cuándo se agregó la copropiedad. Lo que venció antes no se muestra: no sabemos si ya se hizo, y recibir a un cliente nuevo con
   * «5 vencidas» que él no conoce es una alarma falsa.
   */
  alta?: Date | null,
): AutoItem[] {
  const f = features || {};
  const items: AutoItem[] = [];
  const anio = Number(fechaEnBogota(today).slice(0, 4));
  const years = [anio - 1, anio, anio + 1];

  for (const y of years) {
    // Asamblea ordinaria — en la fecha del reglamento o, si no la fija, en los 3 meses siguientes al cierre del período
    // presupuestal (Art. 39, Ley 675): el 31 de marzo cuando el período es el año calendario, que es lo usual.
    items.push({
      key: `asamblea-${y}`,
      title: `Asamblea ordinaria ${y}`,
      description:
        "Celebrar la asamblea general ordinaria en la fecha que fije el reglamento o, si no la fija, dentro de los tres (3) meses siguientes al cierre del período presupuestal (Art. 39, Ley 675 de 2001). La convocatoria debe enviarse con mínimo 15 días calendario de antelación.",
      category: "legal",
      dueDate: iso(y, 3, 31),
    });

    // Presupuesto del año siguiente + fondo de imprevistos (Art. 35: mínimo 1%).
    items.push({
      key: `presupuesto-${y}`,
      title: `Preparar presupuesto ${y + 1}`,
      description:
        "Elaborar el proyecto de presupuesto del próximo año para aprobación de la asamblea, incluyendo el fondo de imprevistos (mínimo 1% del presupuesto anual — Art. 35, Ley 675).",
      category: "finanzas",
      dueDate: iso(y, 12, 15),
    });

    // Lavado de tanques: casi todos los edificios tienen; el que no, descarta la obligación una vez.
    for (const [semestre, mes, dia, nombre] of [["s1", 6, 30, "1er"], ["s2", 12, 31, "2do"]] as const) {
      items.push({
        key: `tanques-${y}-${semestre}`,
        title: `Lavado de tanques de agua (${nombre} semestre ${y})`,
        description:
          "Lavar y desinfectar los tanques de agua potable al menos cada seis meses (Decreto 1575 de 2007, art. 10). Guarda el certificado de quien lo hace. Si tu copropiedad no tiene tanques, descarta esta obligación.",
        category: "mantenimiento",
        dueDate: iso(y, mes, dia),
      });
    }

    if (f.ascensor) {
      items.push({
        key: `ascensor-${y}`,
        title: `Certificación de ascensores ${y}`,
        description:
          "Inspección y certificación anual de ascensores por un organismo acreditado (NTC 5926). La exigen normas locales, como las de Bogotá: confirma la de tu municipio.",
        category: "mantenimiento",
        dueDate: iso(y, 12, 31),
      });
    }

    if (f.piscina) {
      items.push({
        key: `piscina-${y}`,
        title: `Cumplimiento normativo de piscina ${y}`,
        description:
          "Verificar el cumplimiento de la Ley 1209 de 2008 (seguridad en piscinas): concepto o certificado, dispositivos de seguridad, personal y registros al día. Las normas técnicas cambiaron en 2026: confirma con la secretaría de salud los ajustes que te aplican.",
        category: "mantenimiento",
        dueDate: iso(y, 12, 31),
      });
    }

    if (f.plantaElectrica) {
      items.push(
        {
          key: `planta-${y}-s1`,
          title: `Mantenimiento planta eléctrica (1er semestre ${y})`,
          description:
            "Mantenimiento preventivo semestral de la planta eléctrica de emergencia (pruebas de carga, combustible, baterías).",
          category: "mantenimiento",
          dueDate: iso(y, 6, 30),
        },
        {
          key: `planta-${y}-s2`,
          title: `Mantenimiento planta eléctrica (2do semestre ${y})`,
          description:
            "Mantenimiento preventivo semestral de la planta eléctrica de emergencia (pruebas de carga, combustible, baterías).",
          category: "mantenimiento",
          dueDate: iso(y, 12, 31),
        }
      );
    }

    if (f.empleadosDirectos) {
      items.push({
        key: `sgsst-${y}`,
        title: `Autoevaluación SG-SST ${y}`,
        description:
          "Realizar la autoevaluación anual del Sistema de Gestión de Seguridad y Salud en el Trabajo (Resolución 0312 de 2019 / Decreto 1072 de 2015) de la copropiedad. También aplica a quien contrata personal de forma civil o comercial.",
        category: "sgsst",
        dueDate: iso(y, 12, 31),
      });
    }

    // Renovación de póliza de zonas comunes (Art. 15: incendio y terremoto).
    if (f.polizaVence) {
      const parts = f.polizaVence.split("-").map(Number);
      if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
        const [, pm, pd] = parts;
        const day = Math.min(pd, lastDayOfMonth(y, pm));
        items.push({
          key: `poliza-${y}`,
          title: `Renovar póliza de zonas comunes ${y}`,
          description:
            "Renovar el seguro de zonas comunes contra incendio y terremoto (obligatorio — Art. 15, Ley 675 de 2001). Cotiza con antelación para comparar coberturas.",
          category: "poliza",
          dueDate: iso(y, pm, day),
        });
      }
    }
  }

  const diaDeAlta = alta ? fechaEnBogota(alta) : null;
  return items.filter((it) => {
    // La póliza sí: su fecha la escribió la persona, así que una vencida es un aviso de verdad.
    if (diaDeAlta && it.category !== "poliza" && it.dueDate < diaDeAlta) return false;
    const d = daysUntil(it.dueDate, today);
    return d >= -WINDOW_PAST_DAYS && d <= WINDOW_FUTURE_DAYS;
  });
}

/**
 * The current month's management-report item. Marked done automatically by the
 * API when a completed Generation exists for (property, month, year).
 */
export function monthlyReportItem(today: Date): AutoItem {
  const [y, m] = fechaEnBogota(today).split("-").map(Number);
  const monthName = today.toLocaleDateString("es-CO", { month: "long", timeZone: "America/Bogota" });
  return {
    key: `informe-${y}-${m}`,
    title: `Informe de gestión de ${monthName}`,
    description:
      "Generar el informe de gestión del mes para la copropiedad. Se marca solo cuando generas ese informe en SOPH.IA.",
    category: "informe",
    dueDate: iso(y, m, lastDayOfMonth(y, m)),
  };
}

/**
 * Los informes que le tocan a la copropiedad: el del mes y el del mes anterior. Con solo el del mes, el 1.º desaparecía de la bitácora el
 * informe que no se había hecho, en vez de quedar vencido. El anterior no se pide si la copropiedad se agregó después de que venció.
 */
export function informesPorEntregar(today: Date, alta?: Date | null): AutoItem[] {
  const actual = monthlyReportItem(today);
  // El día 15 (mediodía de Bogotá) del mes anterior: nunca cae en otro mes por la zona horaria.
  const [y, m] = fechaEnBogota(today).split("-").map(Number);
  const anterior = monthlyReportItem(new Date(Date.UTC(m === 1 ? y - 1 : y, m === 1 ? 11 : m - 2, 15, 17)));
  if (alta && anterior.dueDate < fechaEnBogota(alta)) return [actual];
  return [anterior, actual];
}

/** ¿Esta generación trae de verdad el informe de gestión? Un acta (también la de una reunión) no lo reemplaza. */
export function traeInforme(outputFiles: unknown): boolean {
  return Boolean(outputFiles && typeof outputFiles === "object" && (outputFiles as { informeHtml?: unknown }).informeHtml);
}

// ── Assembly-derived deadlines (Ley 675) ────────────────────────────────────

/**
 * El instante en que TERMINA el n-ésimo día hábil (hora de Bogotá, con los festivos de Colombia) contado desde el día siguiente a
 * `from`. Sirve para comparar con «ahora»: el propio día del vencimiento todavía no está vencido.
 */
export function addBusinessDays(from: Date, n: number): Date {
  const vence = sumarDiasHabiles(fechaEnBogota(from), n);
  return new Date(Date.parse(`${sumarDias(vence, 1)}T05:00:00.000Z`) - 1);
}

/** Antelación mínima de la convocatoria a asamblea ORDINARIA, en días calendario (Art. 39, Ley 675 de 2001). */
export const DIAS_DE_ANTELACION = 15;

export type Antelacion = {
  /** Días calendario entre el envío y la reunión. */
  dias: number;
  nivel: "pasada" | "insuficiente" | "justa" | "cumple" | "sin_minimo";
  titulo: string;
  texto: string;
};

/**
 * ¿Alcanza la antelación de la convocatoria? `envio` y `reunion` son fechas de Bogotá (AAAA-MM-DD).
 * La ley pide «no inferior a quince (15) días calendario» para la ordinaria y no fija un mínimo para la extraordinaria. Con 15 días
 * exactos se avisa: hay quienes no cuentan ni el día del envío ni el de la reunión, y así quedarían 14.
 */
export function evaluarAntelacion(tipo: string, reunion: string, envio: string): Antelacion {
  const dias = diasEntre(envio, reunion);
  const titulo = dias < 0 ? "La fecha seleccionada ya pasó." : `Convocas con ${dias} ${dias === 1 ? "día" : "días"} de antelación.`;
  if (dias < 0) {
    return { dias, nivel: "pasada", titulo, texto: "Úsala solo para dejar registrada una asamblea que ya se hizo y vigilar los términos de su acta." };
  }
  if (tipo !== "ordinaria") {
    return {
      dias,
      nivel: "sin_minimo",
      titulo,
      texto: "La Ley 675 no fija un mínimo para la asamblea extraordinaria: revisa el plazo que diga tu reglamento. Solo se puede decidir sobre lo que esté en el orden del día (Art. 39).",
    };
  }
  if (dias < DIAS_DE_ANTELACION) {
    return { dias, nivel: "insuficiente", titulo, texto: "La ley exige mínimo 15 días calendario para la asamblea ordinaria (Art. 39, Ley 675): la convocatoria podría ser impugnable." };
  }
  if (dias === DIAS_DE_ANTELACION) {
    return { dias, nivel: "justa", titulo, texto: "Estás justo en el mínimo de 15 días calendario (Art. 39, Ley 675). Hay quienes no cuentan el día del envío ni el de la reunión: si puedes, deja al menos un día más." };
  }
  return { dias, nivel: "cumple", titulo, texto: "Si la envías hoy, cumple el mínimo legal de 15 días calendario (Art. 39, Ley 675)." };
}

/** Fecha de la reunión de segunda convocatoria: tercer día hábil siguiente al de la inicial (Art. 41, Ley 675), salvo el reglamento. */
export function fechaDeSegundaConvocatoria(reunion: string): string {
  return sumarDiasHabiles(reunion, 3);
}

/** Los términos que corren desde la reunión: publicar el acta (Art. 47) y fin de la ventana de impugnación. */
export function terminosDeLaAsamblea(date: Date): { reunion: string; acta: string; impugnacion: string } {
  const reunion = fechaEnBogota(date);
  return { reunion, acta: sumarDiasHabiles(reunion, 20), impugnacion: sumarMeses(reunion, 2) };
}

export interface AssemblyLike {
  id: string;
  type: string; // "ordinaria" | "extraordinaria"
  date: Date;
  status: string; // "convocada" | "realizada" | "cancelada"
  convokedAt: Date | null;
  actaReadyAt: Date | null;
}

export interface AssemblyDerivedItem extends AutoItem {
  /** Marked done automatically from the assembly record itself. */
  autoDone: boolean;
}

/** Legal deadlines derived from an assembly (skips cancelled ones):
 *  - ordinaria: enviar convocatoria ≥15 días calendario antes (Art. 39); la fecha deja un día de margen.
 *  - acta disponible dentro de los 20 días hábiles siguientes (Art. 47).
 *  - ventana de impugnación: 2 meses desde la reunión (Art. 49, Ley 675; Art. 382, Código General del Proceso). */
export function assemblyItems(a: AssemblyLike, today: Date): AssemblyDerivedItem[] {
  if (a.status === "cancelada") return [];
  const items: AssemblyDerivedItem[] = [];
  const { reunion, acta, impugnacion } = terminosDeLaAsamblea(a.date);
  const dateLabel = a.date.toLocaleDateString("es-CO", {
    day: "numeric",
    month: "long",
    timeZone: "America/Bogota",
  });

  if (a.type === "ordinaria") {
    items.push({
      key: `asamblea-conv-${a.id}`,
      title: `Enviar convocatoria (asamblea del ${dateLabel})`,
      description:
        "La convocatoria a asamblea ordinaria debe enviarse con una antelación no inferior a 15 días calendario (Art. 39, Ley 675 de 2001). Esta fecha deja un día de margen, porque hay quienes no cuentan el día del envío ni el de la reunión.",
      category: "asamblea",
      dueDate: sumarDias(reunion, -(DIAS_DE_ANTELACION + 1)),
      autoDone: !!a.convokedAt,
    });
  }

  if (reunion <= fechaEnBogota(today) || a.status === "realizada") {
    items.push({
      key: `asamblea-acta-${a.id}`,
      title: `Publicar acta (asamblea del ${dateLabel})`,
      description:
        "El acta debe estar disponible para los propietarios dentro de los 20 días hábiles siguientes a la reunión (Art. 47, Ley 675 de 2001).",
      category: "asamblea",
      dueDate: acta,
      autoDone: !!a.actaReadyAt,
    });

    items.push({
      key: `asamblea-impug-${a.id}`,
      title: `Fin de ventana de impugnación (asamblea del ${dateLabel})`,
      description:
        "Las decisiones de la asamblea pueden impugnarse judicialmente dentro de los 2 meses siguientes (Art. 49, Ley 675 de 2001, y Art. 382, Código General del Proceso). Es una fecha de referencia. Conserva acta, convocatoria y listado de asistencia.",
      category: "asamblea",
      dueDate: impugnacion,
      autoDone: false,
    });
  }

  return items.filter((it) => {
    const d = daysUntil(it.dueDate, today);
    return d >= -WINDOW_PAST_DAYS && d <= WINDOW_FUTURE_DAYS;
  });
}

/** Parse Property.features (Json column) defensively. */
export function parseFeatures(raw: unknown): BuildingFeatures {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const o = raw as Record<string, unknown>;
  return {
    ascensor: o.ascensor === true,
    piscina: o.piscina === true,
    plantaElectrica: o.plantaElectrica === true,
    gimnasio: o.gimnasio === true,
    empleadosDirectos: o.empleadosDirectos === true,
    polizaVence:
      typeof o.polizaVence === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.polizaVence)
        ? o.polizaVence
        : null,
    tasaMora:
      typeof o.tasaMora === "number" && Number.isFinite(o.tasaMora) && o.tasaMora > 0 && o.tasaMora <= 15
        ? o.tasaMora
        : null,
  };
}
