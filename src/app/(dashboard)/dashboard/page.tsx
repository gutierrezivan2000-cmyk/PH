"use client";

import { ArrowRight, AudioLines, FileText, Gavel } from "lucide-react";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useVerReuniones } from "@/components/reuniones/useVerReuniones";
import { Header } from "@/components/dashboard/Header";
import { Pedir } from "@/components/dashboard/Pedir";
import { useModulos } from "@/components/dashboard/useModulos";
import { pedirJSON, URL_CALENDARIO, URL_GENERACIONES } from "@/components/dashboard/datosIndice";
import { conPropiedad } from "@/components/dashboard/propiedadElegida";
import { destinoDeObligacion } from "@/lib/destino-de-obligacion";
import type { MesConDocumentos } from "@/lib/historial";
import { abrirSoporte, useSoporteDisponible } from "@/components/dashboard/soporte";
import {
  BandaDeEquipo,
  Boton,
  Colofon,
  Cornisa,
  EnlaceVer,
  ErrorCarga,
  Esqueleto,
  Estado,
  Fachada,
  MODULOS,
  Pagina,
  Vacio,
  nombreCorto,
  type TipoEstado,
  type Ventana,
} from "@/components/kit";

const IS_DEMO = process.env.NEXT_PUBLIC_DEMO_MODE === "true";
// Solo se enlaza si la cuenta tiene configurado su canal de soporte por WhatsApp.
const WHATSAPP_SOPORTE = process.env.NEXT_PUBLIC_WHATSAPP_SUPPORT_URL;

/* ════════════════════════════════════════════════════════════════════
   Tipos de lo que devuelven las APIs que ya usa esta pantalla
   ════════════════════════════════════════════════════════════════════ */

/** GET /api/calendar → items (obligaciones de la bitácora) y properties. */
interface ItemCalendario {
  key: string;
  propertyId: string;
  propertyName: string;
  title: string;
  description?: string;
  category: string;
  dueDate: string; // "YYYY-MM-DD"
  source?: string;
  status: string; // pending | done | dismissed
}

interface Copropiedad {
  id: string;
  name: string;
}

/** GET /api/generations (máx. 100, las más recientes primero). */
interface Generacion {
  id: string;
  type: string;
  status: string; // pending | processing | completed | failed
  month: number;
  year: number;
  createdAt: string;
  outputFiles?: Record<string, string> | null;
  propertyId?: string;
  property?: { name: string } | null;
}

/** GET /api/properties: unidades declaradas, ciudad y desde cuándo está en SOPH.IA. */
interface FichaPropiedad {
  id: string;
  units?: number | null;
  city?: string | null;
  createdAt?: string;
}

/* ════════════════════════════════════════════════════════════════════
   Fechas y textos (español de Colombia)
   ════════════════════════════════════════════════════════════════════ */

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];
const INICIAL_MES = ["E", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const LETRAS = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez"];
const NB = " "; // espacio duro entre número y mes («24 sep»)

const may = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
/** Minúscula inicial salvo siglas («SG-SST») o nombres en mayúscula sostenida. */
const minIni = (s: string) => (/^[A-ZÁÉÍÓÚÑ][a-záéíóúñü]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const enLetras = (n: number) => (n >= 0 && n <= 10 ? LETRAS[n] : String(n));
const plural = (n: number, uno: string, varios: string) => `${n}${NB}${n === 1 ? uno : varios}`;

function aFecha(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}
/** Días desde hoy (00:00) hasta la fecha ISO. Negativo = vencido. */
function diasHasta(iso: string, hoy: Date): number {
  return Math.round((aFecha(iso).getTime() - hoy.getTime()) / 86_400_000);
}
/** «31 mar», o «31 mar de 2025» si no es de este año. */
function fechaCorta(f: Date, hoy: Date): string {
  const base = `${f.getDate()}${NB}${MESES_CORTOS[f.getMonth()]}`;
  return f.getFullYear() === hoy.getFullYear() ? base : `${base} de ${f.getFullYear()}`;
}
/** «Hace 23 días», «Hoy», «Mañana», «En 12 días». */
function cuandoTexto(d: number): string {
  if (d < 0) return `Hace ${plural(-d, "día", "días")}`;
  if (d === 0) return "Hoy";
  if (d === 1) return "Mañana";
  return `En ${plural(d, "día", "días")}`;
}

/* ════════════════════════════════════════════════════════════════════
   Tipo de obligación → verbo de la fila y del titular (SPEC §g 01)
   Sale de la categoría y la clave que ya trae /api/calendar.
   ════════════════════════════════════════════════════════════════════ */

type TipoObligacion = {
  clave: string;
  verbo: string; // en el titular: «Hoy toca convocar…»
  accion: string; // verbo de la fila: «Convocar»
  singular: string;
  plural: string;
  articulo: "el" | "la";
  href: string; // SOLO rutas existentes
};

const BITACORA = "/dashboard/calendario";
const THEMIS = "/dashboard/asistente/themis";

function tipoDe(it: ItemCalendario): TipoObligacion {
  const t = it.title;
  if (it.category === "legal" && it.key.startsWith("asamblea-")) {
    return { clave: "asamblea", verbo: "convocar", accion: "Convocar", singular: "asamblea", plural: "asambleas", articulo: "la", href: THEMIS };
  }
  if (it.category === "asamblea") {
    if (/^enviar convocatoria/i.test(t)) {
      return { clave: "convocatoria", verbo: "enviar", accion: "Convocar", singular: "convocatoria", plural: "convocatorias", articulo: "la", href: THEMIS };
    }
    if (/^publicar acta/i.test(t)) {
      return { clave: "acta", verbo: "publicar", accion: "Publicar", singular: "acta", plural: "actas", articulo: "el", href: THEMIS };
    }
    return { clave: "asamblea-otro", verbo: "revisar", accion: "Revisar", singular: "plazo de asamblea", plural: "plazos de asamblea", articulo: "el", href: BITACORA };
  }
  if (it.category === "poliza") {
    return { clave: "poliza", verbo: "renovar", accion: "Renovar", singular: "póliza", plural: "pólizas", articulo: "la", href: BITACORA };
  }
  if (it.category === "mantenimiento") {
    if (/^certificaci/i.test(t)) {
      return { clave: "certificacion", verbo: "solicitar", accion: "Solicitar", singular: "certificación", plural: "certificaciones", articulo: "la", href: BITACORA };
    }
    return { clave: "mantenimiento", verbo: "programar", accion: "Programar", singular: "mantenimiento", plural: "mantenimientos", articulo: "el", href: BITACORA };
  }
  if (it.category === "informe") {
    return { clave: "informe", verbo: "generar", accion: "Generar", singular: "informe", plural: "informes", articulo: "el", href: "/dashboard/generar" };
  }
  if (it.category === "sgsst") {
    return { clave: "sgsst", verbo: "revisar", accion: "Revisar", singular: "autoevaluación SG-SST", plural: "autoevaluaciones SG-SST", articulo: "la", href: BITACORA };
  }
  if (it.category === "finanzas") {
    return { clave: "finanzas", verbo: "revisar", accion: "Revisar", singular: "presupuesto", plural: "presupuestos", articulo: "el", href: BITACORA };
  }
  if (it.category === "custom") {
    return { clave: "custom", verbo: "revisar", accion: "Revisar", singular: "recordatorio", plural: "recordatorios", articulo: "el", href: BITACORA };
  }
  return { clave: "otro", verbo: "revisar", accion: "Revisar", singular: "obligación", plural: "obligaciones", articulo: "la", href: BITACORA };
}

/**
 * Título legible. Las pólizas y zonas comunes llegan como «Vencimiento: Todo
 * riesgo (área común)» / «Mantenimiento: Planta eléctrica» (common-assets.ts):
 * se reescriben a «Póliza todo riesgo…» / «Mantenimiento de planta eléctrica».
 */
function tituloDe(it: ItemCalendario): string {
  const m = it.source === "asset" ? it.title.match(/^(Vencimiento|Mantenimiento):\s*(.+)$/) : null;
  if (!m) return it.title;
  const nombre = m[2].trim();
  if (m[1] === "Vencimiento") return /^p[óo]liza/i.test(nombre) ? nombre : `Póliza ${minIni(nombre)}`;
  return /^mantenimiento/i.test(nombre) ? nombre : `Mantenimiento de ${minIni(nombre)}`;
}

/** El grupo de vencidas del mismo tipo más numeroso (a igualdad, el primero en aparecer). */
function grupoMayor(vencidas: ItemCalendario[]): { tipo: TipoObligacion; items: ItemCalendario[] } | null {
  const grupos = new Map<string, { tipo: TipoObligacion; items: ItemCalendario[] }>();
  for (const it of vencidas) {
    const tipo = tipoDe(it);
    const g = grupos.get(tipo.clave);
    if (g) g.items.push(it);
    else grupos.set(tipo.clave, { tipo, items: [it] });
  }
  return [...grupos.values()].sort((a, b) => b.items.length - a.items.length)[0] ?? null;
}

/**
 * Titular-respuesta del día (SPEC §g 01.1): agrupa las vencidas por tipo.
 * Todo sale de las obligaciones pendientes de /api/calendar.
 */
function titularDelDia(vencidas: ItemCalendario[], proxima: { it: ItemCalendario; d: number } | null): string {
  if (vencidas.length === 0) {
    if (!proxima || proxima.d > 30) return "Todo al día por los próximos 30 días.";
    const cuando = proxima.d === 0 ? "hoy" : proxima.d === 1 ? "mañana" : `en ${plural(proxima.d, "día", "días")}`;
    return `Todo al día. Lo próximo: ${minIni(tituloDe(proxima.it).replace(/\s*\(.*\)\s*$/, ""))}, ${cuando}.`;
  }
  if (vencidas.length === 1) {
    const it = vencidas[0];
    const tipo = tipoDe(it);
    return `Hoy toca ${tipo.verbo} ${tipo.articulo} ${tipo.singular} de ${nombreCorto(it.propertyName)}.`;
  }
  const mayor = grupoMayor(vencidas);
  if (mayor && mayor.items.length >= 2) {
    return `Hoy toca ${mayor.tipo.verbo} ${enLetras(mayor.items.length)} ${mayor.tipo.plural}.`;
  }
  return `Tienes ${enLetras(vencidas.length)} obligaciones vencidas.`;
}

/* ════════════════════════════════════════════════════════════════════
   Reloj sin setState en efectos (y sin desajuste de hidratación)
   ════════════════════════════════════════════════════════════════════ */

const suscribirReloj = (avisar: () => void) => {
  const t = window.setInterval(avisar, 60_000);
  return () => window.clearInterval(t);
};
// Resolución de un minuto: dos lecturas seguidas devuelven lo mismo.
const leerReloj = () => Math.floor(Date.now() / 60_000) * 60_000;
const relojServidor = () => 0;

/* ════════════════════════════════════════════════════════════════════
   Estilos locales de Inicio
   ════════════════════════════════════════════════════════════════════ */

const CSS_INICIO = `
.ini-cab { max-width: 860px; padding: 26px 0 0; }
.ini-cab .k-h1 { margin: 0; font-size: 44px; line-height: 1.04; text-wrap: balance; }
.ini-fecha { margin: 10px 0 22px; font-size: 17px; line-height: 1.45; color: var(--ink-3); }
.ini-fecha a { color: var(--ink-2); text-decoration: underline; text-decoration-color: rgb(var(--veil-rgb) / .3); text-underline-offset: 4px; }
.ini-fecha a:hover { color: var(--accent-text); }
.ini-fecha[data-alerta] a { color: var(--danger-text); font-weight: 600; }

.ini-equipo { margin: 34px 0 0; }
.ini-docs { margin: 48px 0 52px; }
.ini-docs-c { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: 20px 40px; align-items: start; }
.ini-crear { margin: 0; padding: 6px; list-style: none; border-radius: 12px; background: #14213F; }
.ini-crear li + li a { box-shadow: 0 -1px 0 rgb(237 241 250 / .12); }
.ini-crear a { display: grid; grid-template-columns: 24px minmax(0, 1fr) 18px; align-items: center; gap: 16px; padding: 16px 14px; border-radius: 8px; color: #F0F3FA; text-decoration: none; }
.ini-crear a:hover { background: rgb(152 176 240 / .16); box-shadow: none; }
.ini-crear svg { width: 22px; height: 22px; color: var(--luz); }
.ini-crear a > svg:last-child { width: 18px; height: 18px; color: #A9B6D6; }
.ini-crear b { display: block; font-size: 17px; font-weight: 650; line-height: 1.3; }
.ini-crear small { display: block; margin-top: 1px; font-size: 15px; line-height: 1.35; color: #B9C5E1; }
.ini-ult { margin: 0; padding: 0; list-style: none; }
.ini-ult li { display: flex; align-items: center; gap: 14px; border-bottom: 1px solid var(--line-strong); }
.ini-ult li:last-child { border-bottom: 0; }
.ini-ult a { flex: 1 1 0; min-width: 0; padding: 11px 0; color: var(--ink); text-decoration: none; }
.ini-ult a:hover b { color: var(--accent-text); text-decoration: underline; text-underline-offset: 3px; }
.ini-ult b { display: block; font-size: 16.5px; font-weight: 600; line-height: 1.3; }
.ini-ult small { display: block; margin-top: 1px; font-size: 15px; color: var(--ink-3); }
.ini-docs-nada { max-width: 46ch; margin: 14px 0; font-size: 17px; line-height: 1.5; color: var(--ink-2); }

.ini-cols { display: grid; grid-template-columns: minmax(0, 7fr) minmax(0, 5fr); gap: 40px 36px; align-items: start; }
.ini-sec { min-width: 0; }
.ini-sec-h { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin: 0 0 12px; }
.ini-sec-h h2 { margin: 0; font: 700 21px/1.2 var(--f-titulo); }
.ini-sec-h a { flex: none; font-size: 15px; font-weight: 600; color: var(--accent-text); text-decoration: none; padding: 6px 0; }
.ini-sec-h a:hover { text-decoration: underline; text-underline-offset: 3px; }

.ini-ven { background: var(--v-capa); border-radius: 12px; box-shadow: var(--v-filo-suave); overflow: hidden; }
.ini-ven h3 { margin: 0; padding: 14px 18px 6px; font-size: 14.5px; font-weight: 650; color: var(--ink-3); }
.ini-ven section[data-n="a"] h3 { color: var(--danger-text); }
.ini-ven section[data-n="b"] h3 { color: var(--warn-text); }
.ini-ven section + section { border-top: 1px solid var(--line); }
.ini-ven ul { margin: 0; padding: 0 8px 8px; list-style: none; }
.ini-ven li { display: grid; grid-template-columns: 46px minmax(0, 1fr) auto; align-items: center; gap: 2px 14px; min-height: 60px; padding: 7px 10px; border-radius: 10px; }
.ini-ven li:hover { background: var(--hl); }
.ini-dia { display: grid; justify-items: center; font: 500 13px/1.1 var(--f-sans); color: var(--ink-3); }
.ini-dia b { font: 700 23px/1 var(--f-titulo); color: var(--ink); }
.ini-ven section[data-n="a"] .ini-dia b { color: var(--danger-text); }
.ini-que b { display: block; font-size: 16px; font-weight: 600; line-height: 1.3; overflow-wrap: anywhere; }
.ini-que small { display: block; margin-top: 1px; font-size: 14.5px; line-height: 1.35; color: var(--ink-3); }
.ini-ven .hacer { position: relative; display: inline-flex; align-items: center; min-height: 36px; padding: 0 13px; border-radius: 10px; box-shadow: var(--v-filo); font-size: 14.5px; font-weight: 600; color: var(--ink); text-decoration: none; white-space: nowrap; }
.ini-ven .hacer:hover { background: var(--v-control-hi); }
.ini-ven .mas { display: block; padding: 10px 18px 14px; font-size: 14.5px; font-weight: 600; color: var(--accent-text); text-decoration: none; }
.ini-ven .nada { margin: 0; padding: 26px 20px 28px; font-size: 16px; line-height: 1.5; color: var(--ink-2); }

.ini-edifs { display: grid; gap: 16px; }
.ini-edif { min-width: 0; padding: 16px; border-radius: 12px; background: var(--v-capa); box-shadow: var(--v-filo-suave); }
.ini-edif header { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
.ini-edif h3 { margin: 0; min-width: 0; font: 650 17px/1.25 var(--f-sans); overflow-wrap: anywhere; }
.ini-edif header small { flex: none; font-size: 14px; color: var(--ink-3); }
.ini-edif footer { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px 12px; margin-top: 12px; }
.ini-edif footer p { margin: 0; font-size: 14.5px; color: var(--ink-2); display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.ini-ley { display: flex; flex-wrap: wrap; gap: 6px 16px; margin: 12px 0 0; padding: 0; list-style: none; font-size: 13.5px; color: var(--ink-3); }
.ini-ley li { display: inline-flex; align-items: center; gap: 7px; }
.ini-ley i { width: 13px; height: 13px; border-radius: 2.5px; background: var(--noche-3); }
.ini-ley i[data-l="e"] { background: var(--luz); box-shadow: inset 0 0 0 1px rgb(0 0 0 / .14); }
.ini-ley i[data-l="a"] { background: #F0696D; }

.ini-vacio { margin-bottom: 40px; }
.ini-inicio .k-colofon { margin-top: 56px; }
.ini-inicio .k-colofon button { position: relative; padding: 0; font: inherit; color: var(--ink-2); background: none; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.ini-inicio .k-colofon button::after { content: ""; position: absolute; inset: -10px -4px; }

@media (max-width: 1180px) {
  .ini-cols, .ini-docs-c { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 860px) {
  .ini-cab { padding: 14px 0 0; }
  .ini-cab .k-h1 { font-size: 34px; }
  .ini-fecha { margin: 8px 0 18px; font-size: 16px; }
  .ini-equipo { margin-top: 26px; }
  .ini-docs { margin: 36px 0 40px; }
  .ini-cols { gap: 36px; }
  .ini-ven li { grid-template-columns: 42px minmax(0, 1fr); padding-block: 10px; }
  .ini-ven .hacer { grid-column: 2; justify-self: start; min-height: 40px; margin-top: 8px; }
  .ini-edif footer .k-btn { width: 100%; }
  .ini-inicio .k-colofon button { padding: 12px 0; }
}
`;

/* ════════════════════════════════════════════════════════════════════
   Página
   ════════════════════════════════════════════════════════════════════ */

type Celda = { tipo: TipoEstado; palabra: string; detalle?: string };

export default function DashboardPage() {
  const router = useRouter();
  const { data: session } = useSession();
  const verReuniones = useVerReuniones();
  const [checking, setChecking] = useState(!IS_DEMO);
  const [userName, setUserName] = useState<string>("");

  // Datos: los mismos GET de siempre (calendario y generaciones) + las fichas
  // de propiedad para las unidades declaradas. `null` = cargando.
  const [calendario, setCalendario] = useState<{ items: ItemCalendario[]; propiedades: Copropiedad[] } | null>(null);
  const [errorCalendario, setErrorCalendario] = useState(false);
  const [intentoCalendario, setIntentoCalendario] = useState(0);
  const [generaciones, setGeneraciones] = useState<Generacion[] | null>(null);
  const [errorGeneraciones, setErrorGeneraciones] = useState(false);
  const [intentoGeneraciones, setIntentoGeneraciones] = useState(0);
  const [meses, setMeses] = useState<MesConDocumentos[]>([]);
  const [fichas, setFichas] = useState<Record<string, FichaPropiedad>>({});
  // Alcance de la cornisa: filtra en el cliente lo ya cargado.
  const [alcance, setAlcance] = useState("todas");

  const relojMs = useSyncExternalStore(suscribirReloj, leerReloj, relojServidor);
  const { visible, exigePlan } = useModulos();
  const moduloAbierto = (m: Parameters<typeof visible>[0]) => visible(m) && !exigePlan(m);
  /** La pantalla donde se cierra esa obligación, con su copropiedad ya elegida; si la cuenta no tiene ese módulo, la alternativa de `tipoDe`. */
  const irA = (it: ItemCalendario) => {
    const d = destinoDeObligacion(it);
    return d && (!d.modulo || moduloAbierto(d.modulo)) ? { href: conPropiedad(d.ruta, it.propertyId), accion: d.accion } : tipoDe(it);
  };
  const soporteDisponible = useSoporteDisponible();

  // Los mismos GET de siempre, a través de la caché de 2 s que comparte el índice
  // (datosIndice): al entrar a Inicio ya no se piden dos veces, y el índice y esta
  // pantalla muestran siempre el mismo conteo. Un reintento pide sin caché.
  useEffect(() => {
    let vivo = true;
    pedirJSON<unknown>(URL_GENERACIONES, { fresco: intentoGeneraciones > 0 }).then((data) => {
      if (!vivo) return;
      if (Array.isArray(data)) setGeneraciones(data as Generacion[]);
      else setErrorGeneraciones(true);
    });
    return () => {
      vivo = false;
    };
  }, [intentoGeneraciones]);

  useEffect(() => {
    let vivo = true;
    pedirJSON<{ items?: unknown; properties?: unknown }>(URL_CALENDARIO, { fresco: intentoCalendario > 0 })
      .then((data) => {
        if (!vivo) return;
        if (data && Array.isArray(data.items)) {
          setCalendario({
            items: data.items as ItemCalendario[],
            propiedades: Array.isArray(data.properties)
              ? (data.properties as Copropiedad[]).map((p) => ({ id: p.id, name: p.name }))
              : [],
          });
        } else {
          setErrorCalendario(true);
        }
      });
    return () => {
      vivo = false;
    };
  }, [intentoCalendario]);

  // Qué meses del año ya tienen informe y acta: encienden las ventanas de cada fachada (la lista de arriba solo trae las 100 últimas).
  useEffect(() => {
    let vivo = true;
    pedirJSON<{ meses?: unknown }>(`${URL_GENERACIONES}?vista=meses&anio=${new Date().getFullYear()}`, { fresco: intentoGeneraciones > 0 }).then((d) => {
      if (vivo && Array.isArray(d?.meses)) setMeses(d.meses as MesConDocumentos[]);
    });
    return () => { vivo = false; };
  }, [intentoGeneraciones]);

  useEffect(() => {
    fetch("/api/properties")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!Array.isArray(data)) return;
        const mapa: Record<string, FichaPropiedad> = {};
        for (const p of data as FichaPropiedad[]) mapa[p.id] = { id: p.id, units: p.units, city: p.city, createdAt: p.createdAt };
        setFichas(mapa);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (IS_DEMO) return;
    fetch("/api/profile")
      .then((r) => {
        if (!r.ok) throw new Error("Profile fetch failed");
        return r.json();
      })
      .then((data) => {
        if (data.onboarded === false && !data.error) {
          router.replace("/dashboard/onboarding");
        } else {
          if (data.name) setUserName(data.name.split(" ")[0]);
          setChecking(false);
        }
      })
      .catch(() => {
        setChecking(false);
      });
  }, [router]);

  const reintentarCalendario = () => {
    setErrorCalendario(false);
    setCalendario(null);
    setIntentoCalendario((n) => n + 1);
  };
  const reintentarGeneraciones = () => {
    setErrorGeneraciones(false);
    setGeneraciones(null);
    setIntentoGeneraciones((n) => n + 1);
  };

  const estilos = (
    <style href="k-inicio-local" precedence="default">
      {CSS_INICIO}
    </style>
  );

  if (checking) {
    return (
      <div>
        {estilos}
        <Header title="Inicio" />
        <Pagina>
          <div className="ini-cab">
            <Esqueleto variante="bloque" etiquetaAccesible="Cargando tu inicio…" />
          </div>
        </Pagina>
      </div>
    );
  }

  // Nombre: el del perfil y, si no llegó (modo demo), el de la sesión.
  const firstName = userName || session?.user?.name?.split(" ")[0] || "";

  /* ── reloj ────────────────────────────────────────────────────────── */
  const ahora = relojMs ? new Date(relojMs) : null;
  const hoy = ahora ? new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate()) : null;
  const lineaFecha = ahora
    ? `${may(DIAS[ahora.getDay()])} ${ahora.getDate()} de ${MESES[ahora.getMonth()]}`
    : "";
  const mes = ahora ? MESES[ahora.getMonth()] : "";

  /* ── obligaciones (GET /api/calendar) ─────────────────────────────── */
  const listo = Boolean(calendario && hoy);
  const propiedades = calendario?.propiedades ?? [];
  const sinPropiedades = listo && propiedades.length === 0;
  const alcanceValido = alcance === "todas" || propiedades.some((p) => p.id === alcance);
  const enAlcance = (propertyId: string) => !alcanceValido || alcance === "todas" || propertyId === alcance;

  const pendientesTodas = (calendario?.items ?? []).filter((it) => it.status === "pending" && typeof it.dueDate === "string");
  const conDias = hoy ? pendientesTodas.map((it) => ({ it, d: diasHasta(it.dueDate, hoy) })) : [];
  const pendientes = conDias.filter(({ it }) => enAlcance(it.propertyId)).sort((a, b) => a.it.dueDate.localeCompare(b.it.dueDate));

  // «Esta semana» = de hoy al domingo de la semana ISO actual.
  const hastaDomingo = ahora ? 7 - (ahora.getDay() || 7) : 0;
  const vencidas = pendientes.filter((x) => x.d < 0);
  const semana = pendientes.filter((x) => x.d >= 0 && x.d <= hastaDomingo);
  const treinta = pendientes.filter((x) => x.d > hastaDomingo && x.d <= 30);
  const proxima = pendientes.find((x) => x.d >= 0) ?? null;

  const cornisa = propiedades.map((p) => ({
    id: p.id,
    nombre: p.name,
    vencidas: conDias.filter(({ it, d }) => it.propertyId === p.id && d < 0).length,
  }));

  const titular = sinPropiedades
    ? "Empieza por tu primera copropiedad."
    : errorCalendario
      ? "No pudimos revisar tus vencimientos."
      : titularDelDia(vencidas.map((x) => x.it), proxima);

  /* ── ideas para el cuadro de pedir: salen de lo que hay hoy ───────── */
  const enFoco = propiedades.find((p) => p.id === alcance) ?? propiedades[0];
  const foco = enFoco ? nombreCorto(enFoco.name) : "";
  const ideas = [
    vencidas.length > 0 && {
      titulo: vencidas.length === 1 ? "Resolver lo que está vencido" : `Resolver las ${vencidas.length} vencidas`,
      pedido: `Tengo ${vencidas.length === 1 ? "esta obligación vencida" : "estas obligaciones vencidas"}: ${vencidas
        .slice(0, 4)
        .map((x) => `${tituloDe(x.it)} (${nombreCorto(x.it.propertyName)}, venció el ${fechaCorta(aFecha(x.it.dueDate), hoy as Date)})`)
        .join("; ")}. ¿Qué plazo tengo y qué hago primero?`,
    },
    { titulo: "Avisar un corte de agua", pedido: `Redacta un comunicado para los residentes${foco ? ` de ${foco}` : ""}: habrá corte de agua el sábado de 8 a. m. a 2 p. m. por lavado de tanques.` },
    { titulo: "Quórum de la próxima asamblea", pedido: "¿Qué quórum y qué mayorías necesito para la próxima asamblea ordinaria?" },
    { titulo: "Comparar cotizaciones", pedido: "Tengo tres cotizaciones de impermeabilización. Ayúdame a compararlas y dime cuál conviene." },
  ].filter((x): x is { titulo: string; pedido: string } => Boolean(x));

  const grupos = [
    { n: "a", titulo: "Vencidas", items: vencidas },
    { n: "b", titulo: "Esta semana", items: semana },
    { n: "c", titulo: "Próximos 30 días", items: treinta },
  ].filter((g) => g.items.length > 0);

  /* ── informes y actas del mes (calendario + GET /api/generations) ─── */
  const anio = ahora?.getFullYear() ?? 0;
  const mesNum = ahora ? ahora.getMonth() + 1 : 0;
  const filasMatriz = propiedades.filter((p) => enAlcance(p.id)).map((p) => {
    const delMes = (generaciones ?? []).filter((g) => g.propertyId === p.id && g.month === mesNum && g.year === anio);
    const informeGen = delMes.find((g) => g.status === "completed" && g.outputFiles?.informeHtml);
    const actaGen = delMes.find((g) => g.status === "completed" && g.outputFiles?.actaHtml);
    const enCurso = delMes.find((g) => g.status === "pending" || g.status === "processing");
    const fallida = delMes.find((g) => g.status === "failed");
    // El ítem «Informe de gestión de {mes}» de la bitácora: se marca solo al
    // completar una generación, o a mano.
    const itemInforme = calendario?.items.find((it) => it.propertyId === p.id && it.key === `informe-${anio}-${mesNum}`);
    const marcadoAMano = itemInforme?.status === "done" && !informeGen && !actaGen;

    let informe: Celda;
    let accion: ReactNode;
    const fecha = (g: Generacion) => (hoy ? fechaCorta(new Date(g.createdAt), hoy) : "");
    if (informeGen) {
      informe = { tipo: "ok", palabra: "Listo", detalle: `Generado el ${fecha(informeGen)}` };
      accion = (
        <EnlaceVer href={`/dashboard/generar/${informeGen.id}`} aria-label={`Abrir el informe de ${mes} de ${p.name}`}>
          Abrir informe
        </EnlaceVer>
      );
    } else if (enCurso) {
      informe = { tipo: "enCurso", palabra: "En curso", detalle: `Iniciado el ${fecha(enCurso)}` };
      accion = (
        <Boton variante="secundario" href={`/dashboard/generar/${enCurso.id}`} ancho="movil"
          aria-label={`Ver progreso de la generación de ${p.name}`}>
          Ver progreso
        </Boton>
      );
    } else if (marcadoAMano) {
      informe = { tipo: "ok", palabra: "Hecho", detalle: "Marcado en la bitácora" };
      accion = <EnlaceVer href={BITACORA} aria-label={`Ver en la bitácora el informe de ${p.name}`}>Ver en la bitácora</EnlaceVer>;
    } else if (fallida) {
      informe = { tipo: "vencido", palabra: "Error", detalle: `Falló el ${fecha(fallida)}` };
      accion = (
        <Boton variante="secundario" href={`/dashboard/generar/${fallida.id}`} ancho="movil"
          aria-label={`Ver el error de la generación de ${p.name}`}>
          Ver el error
        </Boton>
      );
    } else {
      const vence = itemInforme && hoy ? `Vence el ${fechaCorta(aFecha(itemInforme.dueDate), hoy)}` : "Sin generar";
      informe = { tipo: "pendiente", palabra: "Pendiente", detalle: vence };
      accion = (
        <Boton variante="secundario" tam={40} href={conPropiedad("/dashboard/generar", p.id)} ancho="movil" aria-label={`Generar el informe de ${mes} de ${p.name}`}>
          Generar
        </Boton>
      );
    }
    const ficha = fichas[p.id];
    const apoyo = ficha?.units ? plural(ficha.units, "unidad", "unidades") : ficha?.city || "";

    /* La fachada: pisos = informe, acta y obligaciones; ventanas = los meses del año. */
    const delAnio = meses.filter((m) => m.propertyId === p.id);
    const conInforme = new Set(delAnio.filter((m) => m.informe).map((m) => m.month));
    const conActa = new Set(delAnio.filter((m) => m.acta).map((m) => m.month));
    // Antes de estar en SOPH.IA no había nada que hacer aquí: esos meses no cuentan como pendientes.
    const alta = ficha?.createdAt ? new Date(ficha.createdAt) : null;
    const desde = alta && alta.getFullYear() === anio ? alta.getMonth() + 1 : alta && alta.getFullYear() > anio ? 13 : 1;
    const documento = (hechos: Set<number>, que: string): Ventana[] =>
      MESES.map((m, k) => ({
        titulo: `${que} de ${m}`,
        luz: hechos.has(k + 1) ? "encendida" : k + 1 > mesNum || k + 1 < desde ? "futura" : "apagada",
      }));
    const obligaciones = MESES.map((m, k): Ventana => {
      const its = (calendario?.items ?? []).filter(
        (it) => it.propertyId === p.id && it.category !== "informe" && it.status !== "dismissed" && it.dueDate.startsWith(`${anio}-${String(k + 1).padStart(2, "0")}`),
      );
      const porHacer = its.filter((it) => it.status === "pending");
      const luz = its.length === 0 ? "futura" : porHacer.length === 0 ? "encendida" : hoy && porHacer.some((it) => diasHasta(it.dueDate, hoy) < 0) ? "alerta" : "apagada";
      return { luz, titulo: `Obligaciones de ${m}` };
    });
    const pisos = [
      { etiqueta: "Informe", ventanas: documento(conInforme, "Informe") },
      { etiqueta: "Acta", ventanas: documento(conActa, "Acta") },
      { etiqueta: "Bitácora", ventanas: obligaciones },
    ];
    const enAlerta = obligaciones.filter((v) => v.luz === "alerta").length;
    const resumen = `${p.name} en ${anio}: ${plural(conInforme.size, "informe", "informes")}, ${plural(conActa.size, "acta", "actas")} y ${
      enAlerta ? `${plural(enAlerta, "mes", "meses")} con obligaciones vencidas` : "sin obligaciones vencidas"
    }.`;
    return { p, informe, accion, apoyo, pisos, resumen };
  });

  /* ── actas e informes: lo que se puede crear y lo último que salió ── */
  const crear = [
    ...(verReuniones ? [{ href: MODULOS.reuniones.href, icono: AudioLines, titulo: "Acta desde una reunión", texto: "Graba o sube el audio. Hasta ocho horas." }] : []),
    { href: enFoco ? conPropiedad(MODULOS.generar.href, enFoco.id) : MODULOS.generar.href, icono: FileText, titulo: `Informe de gestión${mes ? ` de ${mes}` : ""}`, texto: "Con los soportes del mes y tus notas." },
    { href: "/dashboard/asistente/themis?pregunta=" + encodeURIComponent("Ayúdame a redactar el acta de la última asamblea. Estos son los puntos que se trataron: "), icono: Gavel, titulo: "Acta desde tus apuntes", texto: "Themis la redacta contigo." },
  ];
  const documentos = (generaciones ?? []).filter((g) => enAlcance(g.propertyId ?? "")).slice(0, 5).map((g) => {
    const f = g.outputFiles ?? {};
    const que = f.actaHtml && f.informeHtml ? "Informe y acta" : f.actaHtml ? "Acta" : f.informeHtml ? "Informe de gestión" : "Documento";
    const estado: { tipo: TipoEstado; palabra: string } | null = g.status === "completed" ? null : g.status === "failed" ? { tipo: "vencido", palabra: "Error" } : { tipo: "enCurso", palabra: "En curso" };
    return { id: g.id, titulo: `${que} de ${MESES[g.month - 1] ?? ""} ${g.year}`, detalle: [g.property?.name, hoy && fechaCorta(new Date(g.createdAt), hoy)].filter(Boolean).join(", "), estado };
  });

  const cargandoCalendario = !listo && !errorCalendario;

  return (
    <div className="ini-inicio">
      {estilos}
      <Header title="Inicio" />

      {listo && propiedades.length > 1 && (
        <Cornisa copropiedades={cornisa} valor={alcanceValido ? alcance : "todas"} alCambiar={setAlcance} />
      )}

      <Pagina>
        {/* ── el titular RESPONDE la pregunta del día; debajo, un solo cuadro para pedir lo que sea ── */}
        <section className="ini-cab" aria-label="Resumen del día">
          <h1 className="k-h1">{sinPropiedades ? titular : `¿Qué hacemos hoy${firstName ? `, ${firstName}` : ""}?`}</h1>
          <p className="ini-fecha" data-alerta={vencidas.length > 0 || undefined}>
            {lineaFecha}{lineaFecha && "."}{" "}
            {!sinPropiedades && !cargandoCalendario && <Link href={BITACORA}>{titular}</Link>}
          </p>
          {!sinPropiedades && <Pedir sugerencias={listo ? ideas : []} />}
        </section>

        {!sinPropiedades && (
          <section className="ini-equipo" aria-label="Tu equipo de agentes">
            <BandaDeEquipo enlace={(id) => `/dashboard/asistente/${id}`} forma="1 / 1" />
          </section>
        )}

        {!sinPropiedades && (
          <section className="ini-docs" aria-labelledby="ini-docs-t">
            <div className="ini-sec-h">
              <h2 id="ini-docs-t">Actas e informes</h2>
              <Link href={MODULOS.historial.href}>Ver todos</Link>
            </div>
            <div className="ini-docs-c">
              <ul className="ini-crear">
                {crear.map((c) => (
                  <li key={c.titulo}>
                    <Link href={c.href}>
                      <c.icono aria-hidden="true" focusable="false" />
                      <span><b>{c.titulo}</b><small>{c.texto}</small></span>
                      <ArrowRight aria-hidden="true" focusable="false" />
                    </Link>
                  </li>
                ))}
              </ul>
              {generaciones === null && !errorGeneraciones ? (
                <Esqueleto variante="completo" filas={3} etiquetaAccesible="Cargando tus documentos…" />
              ) : errorGeneraciones ? (
                <ErrorCarga nivel={3} titulo="No pudimos cargar tus documentos." texto="Revisa tu conexión e inténtalo de nuevo."
                  acciones={<Boton variante="secundario" onClick={reintentarGeneraciones}>Reintentar</Boton>} />
              ) : documentos.length === 0 ? (
                <p className="ini-docs-nada">Aún no hay documentos. Graba una reunión o sube los soportes del mes: el acta o el informe quedan guardados aquí.</p>
              ) : (
                <ul className="ini-ult">
                  {documentos.map((d) => (
                    <li key={d.id}>
                      <Link href={`/dashboard/generar/${d.id}`}><b>{d.titulo}</b><small>{d.detalle}</small></Link>
                      {d.estado && <Estado tipo={d.estado.tipo}>{d.estado.palabra}</Estado>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}

        {sinPropiedades ? (
          <Vacio
            className="ini-vacio"
            titulo="Aún no tienes copropiedades."
            texto="Agrega la primera con su nombre y dirección: con ella SOPH.IA arma tu bitácora de obligaciones y los informes de cada mes."
            acciones={<Boton href="/dashboard/propiedades" flecha="crea">Agregar copropiedad</Boton>}
          />
        ) : (
          <div className="ini-cols">
            {/* ── VENCIMIENTOS: una sola lista, de lo más urgente a lo que viene ── */}
            <section className="ini-sec" aria-labelledby="ini-ven-t">
              <div className="ini-sec-h">
                <h2 id="ini-ven-t">Lo que vence</h2>
                <Link href={BITACORA}>Ver la bitácora</Link>
              </div>
              {errorCalendario ? (
                <ErrorCarga
                  nivel={3}
                  titulo="No pudimos cargar la bitácora."
                  texto="Revisa tu conexión e inténtalo de nuevo."
                  acciones={<Boton variante="secundario" onClick={reintentarCalendario}>Reintentar</Boton>}
                />
              ) : cargandoCalendario || !hoy ? (
                <Esqueleto variante="completo" filas={4} etiquetaAccesible="Cargando vencimientos…" />
              ) : (
                <div className="ini-ven">
                  {grupos.length === 0 && <p className="nada">Nada vence en los próximos 30 días. Las pólizas, contratos y mantenimientos que agregues a la bitácora aparecerán aquí antes de vencerse.</p>}
                  {grupos.map((g) => (
                    <section key={g.n} data-n={g.n} aria-label={`${g.titulo}: ${g.items.length}`}>
                      <h3>{g.titulo} ({g.items.length})</h3>
                      <ul>
                        {g.items.slice(0, 4).map(({ it, d }) => {
                          const tipo = irA(it);
                          const titulo = tituloDe(it);
                          const f = aFecha(it.dueDate);
                          return (
                            <li key={`${it.propertyId}:${it.key}`}>
                              <span className="ini-dia" aria-hidden="true"><b>{f.getDate()}</b>{MESES_CORTOS[f.getMonth()]}</span>
                              <span className="ini-que">
                                <b>{titulo}</b>
                                <small>{cuandoTexto(d)} · {nombreCorto(it.propertyName)}</small>
                              </span>
                              <Link className="hacer" href={tipo.href} aria-label={`${tipo.accion}: ${titulo} · ${it.propertyName}`}>{tipo.accion}</Link>
                            </li>
                          );
                        })}
                      </ul>
                      {g.items.length > 4 && <Link className="mas" href={BITACORA}>{g.items.length - 4} más en la bitácora</Link>}
                    </section>
                  ))}
                </div>
              )}
            </section>

            {/* ── EDIFICIOS: cada copropiedad es una fachada; lo hecho se ve encendido ── */}
            <section className="ini-sec" aria-labelledby="ini-edif-t">
              <div className="ini-sec-h">
                <h2 id="ini-edif-t">Tus copropiedades{anio ? ` en ${anio}` : ""}</h2>
                <Link href={MODULOS.propiedades.href}>Ver todas</Link>
              </div>
              {errorCalendario ? null : cargandoCalendario || !hoy ? (
                <Esqueleto variante="completo" filas={2} etiquetaAccesible="Cargando tus copropiedades…" />
              ) : (
                <>
                  <div className="ini-edifs">
                    {filasMatriz.slice(0, 4).map((f) => (
                      <article key={f.p.id} className="ini-edif">
                        <header>
                          <h3>{f.p.name}</h3>
                          {f.apoyo && <small>{f.apoyo}</small>}
                        </header>
                        <Fachada pisos={f.pisos} columnas={INICIAL_MES} resumen={f.resumen} />
                        <footer>
                          <p>Informe de {mes} <Estado tipo={f.informe.tipo}>{f.informe.palabra}</Estado></p>
                          {f.accion}
                        </footer>
                      </article>
                    ))}
                  </div>
                  {filasMatriz.length > 0 && (
                    <ul className="ini-ley" aria-label="Qué significa cada ventana">
                      <li><i data-l="e" />Hecho</li>
                      <li><i />Pendiente</li>
                      <li><i data-l="a" />Vencido</li>
                    </ul>
                  )}
                </>
              )}
            </section>
          </div>
        )}

        <Colofon
          izquierda="SOPH.IA · propiedad horizontal · Ley 675 de 2001"
          derecha={
            <>
              ¿Dudas?{" "}
              {soporteDisponible && (
                <>
                  <button type="button" onClick={abrirSoporte} aria-controls="soporte-sophia">
                    Chat de soporte
                  </button>
                  {" · "}
                </>
              )}
              <Link href="/dashboard/configuracion">Centro de soporte</Link>
              {WHATSAPP_SOPORTE && (
                <>
                  {" · "}
                  <a href={WHATSAPP_SOPORTE} target="_blank" rel="noopener noreferrer">Soporte por WhatsApp</a>
                </>
              )}
            </>
          }
        />
      </Pagina>
    </div>
  );
}
