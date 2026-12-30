import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getGenerations, DEMO_USER } from "@/lib/demo-store";
import {
  TIPOS_DE_HISTORIAL,
  entenderBusqueda,
  leerFiltros,
  mesesConDocumentos,
  pasaFiltros,
  whereDeHistorial,
  type FiltrosDeHistorial,
} from "@/lib/historial";

const IS_DEMO = process.env.DEMO_MODE === "true";

// Columnas explícitas: con `include: { property: true }` viajaban al navegador la fila entera de la propiedad más `inputText` (hasta
// 20.000 caracteres por fila) e `inputFiles` con las URLs de los blobs. La UI no lee ninguno de los dos.
const COLUMNAS = {
  id: true,
  type: true,
  status: true,
  month: true,
  year: true,
  tokensUsed: true,
  costUsd: true,
  createdAt: true,
  outputFiles: true,
  // Lo usa Generar para mostrar «último informe» de cada copropiedad.
  propertyId: true,
  // Si el documento se redactó desde una reunión grabada: el Historial enlaza a ella.
  meetingId: true,
  property: { select: { name: true } },
} as const;

/** Replace raw blob URLs with proxy download URLs */
function conEnlaces<T extends { id: string; outputFiles: unknown }>(g: T) {
  const out = g.outputFiles as Record<string, string> | null;
  if (!out) return g;
  const proxy: Record<string, string> = {};
  if (out.informeHtml) proxy.informeHtml = `/api/download/${g.id}/informe`;
  if (out.actaHtml) proxy.actaHtml = `/api/download/${g.id}/acta`;
  if (out.presentacionPptx) proxy.presentacionPptx = `/api/download/${g.id}/pptx`;
  return { ...g, outputFiles: Object.keys(proxy).length > 0 ? proxy : null };
}

/**
 * Las generaciones de la cuenta, de la más reciente a la más antigua:
 *  - sin parámetros → las 100 últimas, en una lista (menú, Inicio, Generar y Propiedades);
 *  - `?vista=historial&tipo=&estado=&propiedad=&q=&cursor=` → { items, siguiente, total, conteos, delAnio }, por páginas y filtrado en
 *    el servidor: así se llega a cualquier documento, por viejo que sea;
 *  - `?vista=meses&anio=2026` → { meses }: qué meses tienen informe y acta en cada copropiedad.
 */
export async function GET(req?: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const p = new URL(req?.url ?? "", "http://local").searchParams;
  const vista = p.get("vista");
  const anioPedido = Number(p.get("anio"));
  const anio = Number.isInteger(anioPedido) && anioPedido > 2000 && anioPedido < 2100 ? anioPedido : new Date().getFullYear();

  if (IS_DEMO) {
    const todas = getGenerations(DEMO_USER.id);
    if (vista === "meses") return NextResponse.json({ meses: mesesConDocumentos(todas, anio) });
    if (vista === "historial") return NextResponse.json(paginaDelDemo(todas, leerFiltros(p), anio));
    return NextResponse.json(todas);
  }

  try {
    const { db } = await import("@/lib/db");
    const userId = session.user.id;

    if (vista === "meses") {
      const filas = await db.generation.findMany({
        where: { userId, year: anio, status: "completed" },
        select: { propertyId: true, status: true, month: true, year: true, outputFiles: true },
      });
      return NextResponse.json({ meses: mesesConDocumentos(filas, anio) });
    }

    if (vista === "historial") {
      const f = leerFiltros(p);
      const propiedades = f.q ? await db.property.findMany({ where: { userId }, select: { id: true, name: true } }) : [];
      const palabras = entenderBusqueda(f.q, propiedades);
      const where = whereDeHistorial(userId, f, palabras);
      // El cursor es un id: solo vale si es de esta cuenta (si no, se empieza desde el principio).
      const cursor = f.cursor ? await db.generation.findFirst({ where: { id: f.cursor, userId }, select: { id: true } }) : null;
      const contar = (tipo: FiltrosDeHistorial["tipo"]) => db.generation.count({ where: whereDeHistorial(userId, f, palabras, tipo) });
      const [filas, total, ...porTipo] = await Promise.all([
        db.generation.findMany({
          where,
          select: COLUMNAS,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: f.limite + 1,
          ...(cursor ? { cursor: { id: cursor.id }, skip: 1 } : {}),
        }),
        contar(null),
        ...TIPOS_DE_HISTORIAL.map(contar),
      ]);
      const items = filas.slice(0, f.limite);
      return NextResponse.json({
        items: items.map(conEnlaces),
        siguiente: filas.length > f.limite ? items[items.length - 1].id : null,
        conteos: { all: total, informe: porTipo[0], acta: porTipo[1], presentacion: porTipo[2] },
        ...(cursor ? {} : await resumen(db, userId, f.propiedad)),
      });
    }

    const generations = await db.generation.findMany({
      where: { userId },
      select: COLUMNAS,
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return NextResponse.json(generations.map(conEnlaces));
  } catch (e) {
    console.error("[api/generations]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "No pudimos cargar tus documentos. Inténtalo de nuevo en un momento." }, { status: 500 });
  }
}

/** Lo que no depende de los filtros: si la cuenta (o la copropiedad elegida) tiene algo, y cuánto lleva generado este año. */
async function resumen(db: Awaited<typeof import("@/lib/db")>["db"], userId: string, propertyId: string | null) {
  const de = { userId, ...(propertyId ? { propertyId } : {}) };
  // El año empieza a medianoche de Bogotá (UTC−5 todo el año).
  const inicio = new Date(Date.UTC(new Date(Date.now() - 5 * 3_600_000).getUTCFullYear(), 0, 1, 5));
  const [enCuenta, enAlcance, delAnio] = await Promise.all([
    db.generation.count({ where: { userId } }),
    db.generation.count({ where: de }),
    db.generation.count({ where: { ...de, status: "completed", createdAt: { gte: inicio } } }),
  ]);
  return { enCuenta, enAlcance, delAnio };
}

function paginaDelDemo(todas: ReturnType<typeof getGenerations>, f: FiltrosDeHistorial, anio: number) {
  const palabras = entenderBusqueda(f.q, [...new Map(todas.map((g) => [g.propertyId, { id: g.propertyId, name: g.property.name }])).values()]);
  const cuantas = (tipo: FiltrosDeHistorial["tipo"]) => todas.filter((g) => pasaFiltros(g, f, palabras, tipo)).length;
  const filtradas = todas.filter((g) => pasaFiltros(g, f, palabras));
  const desde = f.cursor ? filtradas.findIndex((g) => g.id === f.cursor) + 1 : 0;
  const items = filtradas.slice(desde, desde + f.limite);
  const alcance = todas.filter((g) => !f.propiedad || g.propertyId === f.propiedad);
  return {
    items,
    siguiente: desde + f.limite < filtradas.length ? items[items.length - 1].id : null,
    conteos: { all: cuantas(null), informe: cuantas("informe"), acta: cuantas("acta"), presentacion: cuantas("presentacion") },
    enCuenta: todas.length,
    enAlcance: alcance.length,
    delAnio: alcance.filter((g) => g.status === "completed" && g.createdAt.getFullYear() === anio).length,
  };
}
