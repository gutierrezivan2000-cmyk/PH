/**
 * El Historial por páginas, con los filtros en el servidor.
 *
 * Antes llegaban las 100 generaciones más recientes y se filtraba en el navegador: con 40 documentos al mes, los de hace tres meses ya no
 * se podían ni buscar. Aquí se leen los filtros de la dirección y se arma el `where`. La búsqueda entiende lo mismo que se ve en la fila:
 * copropiedad, documento, periodo y estado.
 */
const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export const TIPOS_DE_HISTORIAL = ["informe", "acta", "presentacion"] as const;
export type TipoDeHistorial = (typeof TIPOS_DE_HISTORIAL)[number];
export const ESTADOS_DE_HISTORIAL = ["completed", "processing", "pending", "failed"] as const;
export type EstadoDeHistorial = (typeof ESTADOS_DE_HISTORIAL)[number];

export const POR_PAGINA = 50;
const MAX_POR_PAGINA = 100;

export type FiltrosDeHistorial = {
  tipo: TipoDeHistorial | null;
  estado: EstadoDeHistorial | null;
  propiedad: string | null;
  q: string;
  cursor: string | null;
  limite: number;
};

const uno = <T extends string>(lista: readonly T[], v: string | null): T | null => (lista as readonly string[]).includes(v ?? "") ? (v as T) : null;

export function leerFiltros(p: URLSearchParams): FiltrosDeHistorial {
  const limite = Number(p.get("limite"));
  return {
    tipo: uno(TIPOS_DE_HISTORIAL, p.get("tipo")),
    estado: uno(ESTADOS_DE_HISTORIAL, p.get("estado")),
    propiedad: p.get("propiedad")?.slice(0, 64) || null,
    q: (p.get("q") ?? "").trim().slice(0, 100),
    cursor: p.get("cursor")?.slice(0, 64) || null,
    limite: Number.isInteger(limite) && limite > 0 ? Math.min(limite, MAX_POR_PAGINA) : POR_PAGINA,
  };
}

/** Lo que guarda `outputFiles` cuando la generación produjo ese documento. */
export const ARCHIVO_DE_TIPO: Record<TipoDeHistorial, string> = { informe: "informeHtml", acta: "actaHtml", presentacion: "presentacionPptx" };

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const PALABRAS_DE_TIPO: Record<TipoDeHistorial, string[]> = {
  informe: ["informe", "gestion"],
  acta: ["acta"],
  presentacion: ["presentacion", "pptx", "diapositivas"],
};
/** Lo que dice la columna «Estado». */
const PALABRAS_DE_ESTADO: Record<EstadoDeHistorial, string[]> = {
  completed: ["listo"],
  processing: ["procesando"],
  pending: ["espera"],
  failed: ["error"],
};
/** «informe de gestión de marzo»: estas palabras no filtran nada. */
const SUELTAS = new Set(["de", "del", "la", "el", "los", "las", "y", "en"]);

export const normalizar = (t: string): string => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Todo lo que puede significar una palabra de la búsqueda; la fila pasa si cumple cualquiera de ellas. */
export type SignificadoDePalabra = { meses: number[]; anio: number | null; tipos: TipoDeHistorial[]; estados: EstadoDeHistorial[]; propiedades: string[] };

/**
 * La búsqueda, palabra por palabra (la fila tiene que cumplirlas todas). Las copropiedades se comparan aquí, sin tildes ni mayúsculas: la
 * base de datos no ignora las tildes y son pocas por cuenta.
 */
export function entenderBusqueda(q: string, propiedades: readonly { id: string; name: string }[]): SignificadoDePalabra[] {
  const palabras = normalizar(q).split(/[\s,·]+/).filter((p) => p && !SUELTAS.has(p));
  const empieza = (lista: string[], p: string) => p.length >= 3 && lista.some((x) => x.startsWith(p));
  return palabras.map((p) => ({
    meses: MESES.flatMap((m, i) => (empieza([m], p) ? [i + 1] : [])),
    anio: /^20\d{2}$/.test(p) ? Number(p) : null,
    tipos: TIPOS_DE_HISTORIAL.filter((t) => empieza(PALABRAS_DE_TIPO[t], p)),
    estados: ESTADOS_DE_HISTORIAL.filter((e) => empieza(PALABRAS_DE_ESTADO[e], p)),
    propiedades: propiedades.filter((x) => normalizar(x.name).includes(p)).map((x) => x.id),
  }));
}

const conArchivo = (t: TipoDeHistorial) => ({ outputFiles: { path: [ARCHIVO_DE_TIPO[t]], string_contains: "/" } });

/** El `where` de Prisma. `filtroDeTipo: false` sirve para contar cada tipo con los demás filtros puestos. */
export function whereDeHistorial(userId: string, f: FiltrosDeHistorial, palabras: readonly SignificadoDePalabra[], tipo: TipoDeHistorial | null = f.tipo) {
  return {
    userId,
    ...(f.propiedad ? { propertyId: f.propiedad } : {}),
    ...(f.estado ? { status: f.estado } : {}),
    AND: [
      ...(tipo ? [conArchivo(tipo)] : []),
      ...palabras.map((p) => ({
        OR: [
          ...(p.meses.length ? [{ month: { in: p.meses } }] : []),
          ...(p.anio ? [{ year: p.anio }] : []),
          ...p.tipos.map(conArchivo),
          ...(p.estados.length ? [{ status: { in: [...p.estados] as string[] } }] : []),
          ...(p.propiedades.length ? [{ propertyId: { in: p.propiedades } }] : []),
          // Una palabra que no significa nada aquí no encuentra nada (un OR vacío, en Prisma, tampoco).
          { id: { in: [] as string[] } },
        ],
      })),
    ],
  };
}

type FilaDeHistorial = { propertyId: string; status: string; month: number; year: number; outputFiles?: unknown };

/** Lo mismo que `whereDeHistorial`, sobre una fila en memoria (el demo no tiene base de datos). */
export function pasaFiltros(g: FilaDeHistorial, f: FiltrosDeHistorial, palabras: readonly SignificadoDePalabra[], tipo: TipoDeHistorial | null = f.tipo): boolean {
  const salida = esObjeto(g.outputFiles) ? g.outputFiles : {};
  const tiene = (t: TipoDeHistorial) => String(salida[ARCHIVO_DE_TIPO[t]] ?? "").includes("/");
  return (
    (!f.propiedad || g.propertyId === f.propiedad) &&
    (!f.estado || g.status === f.estado) &&
    (!tipo || tiene(tipo)) &&
    palabras.every(
      (p) =>
        p.meses.includes(g.month) || p.anio === g.year || p.tipos.some(tiene) || (p.estados as string[]).includes(g.status) || p.propiedades.includes(g.propertyId),
    )
  );
}

/** Qué meses de un año tienen informe y acta, por copropiedad: con esto Inicio enciende las ventanas (sin el tope de 100 filas). */
export type MesConDocumentos = { propertyId: string; month: number; informe: boolean; acta: boolean };

export function mesesConDocumentos(filas: readonly FilaDeHistorial[], anio: number): MesConDocumentos[] {
  const meses = new Map<string, MesConDocumentos>();
  for (const g of filas) {
    if (g.status !== "completed" || g.year !== anio) continue;
    const salida = esObjeto(g.outputFiles) ? g.outputFiles : {};
    const clave = `${g.propertyId}:${g.month}`;
    const m = meses.get(clave) ?? { propertyId: g.propertyId, month: g.month, informe: false, acta: false };
    m.informe ||= Boolean(salida.informeHtml);
    m.acta ||= Boolean(salida.actaHtml);
    meses.set(clave, m);
  }
  return [...meses.values()].filter((m) => m.informe || m.acta);
}
