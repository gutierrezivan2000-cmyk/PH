/**
 * SOLO PARA PRUEBAS: un PrismaClient de verdad sobre un Postgres de verdad que corre dentro del proceso (PGlite), sin servidor ni red.
 *
 * Sirve para recorrer las rutas reales de punta a punta (el SQL atómico del limitador y del cupo, las transacciones, los `include`),
 * cosa que una base falsa en memoria no comprueba. PGlite llega como dependencia de `prisma` (no está en package.json): si algún día
 * desaparece, `abrirDbReal` devuelve null y las pruebas que la usan se omiten.
 */
import pg from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

type Consulta = { text: string; values?: unknown[]; rowMode?: string; types?: { getTypeParser: (oid: number, formato: string) => (v: string) => unknown } };

/** bool, bytea, enteros, texto, json(b), decimales, fechas, numeric, uuid y sus arreglos. */
const TIPOS_DE_POSTGRES = [
  16, 17, 20, 21, 23, 25, 114, 700, 701, 1042, 1043, 1082, 1083, 1114, 1184, 1700, 2950, 3802,
  199, 1000, 1005, 1007, 1009, 1015, 1016, 1021, 1022, 1115, 1182, 1185, 1231, 2951, 3807,
];

export async function abrirDbReal(): Promise<{ db: PrismaClient; cerrar: () => Promise<void> } | null> {
  let motor: import("@electric-sql/pglite").PGlite;
  try {
    const { PGlite } = await import("@electric-sql/pglite");
    motor = new PGlite();
    await motor.waitReady;
  } catch {
    return null;
  }

  const ejecutar = async (q: Consulta | string) => {
    const { text, values, types } = typeof q === "string" ? { text: q, values: undefined, types: undefined } : q;
    // Prisma quiere el valor en texto y convertirlo con sus propios lectores: PGlite no debe interpretarlo antes.
    const parsers = types ? Object.fromEntries(TIPOS_DE_POSTGRES.map((oid) => [oid, (v: string) => types.getTypeParser(oid, "text")(v)])) : undefined;
    const r = await motor.query(text, values as unknown[], { rowMode: "array", parsers });
    return { rows: r.rows, fields: r.fields, rowCount: r.affectedRows ?? r.rows.length };
  };

  // Una sola conexión: quien la toma (una transacción) la tiene en exclusiva hasta soltarla, como un pool de tamaño 1.
  let cola: Promise<void> = Promise.resolve();
  const tomar = () => {
    let soltar!: () => void;
    const turno = cola;
    cola = new Promise<void>((r) => (soltar = r));
    return turno.then(() => soltar);
  };

  // El adaptador exige una instancia de pg.Pool, pero solo usa connect y query: la firma se reduce a eso.
  const PoolBase = pg.Pool as unknown as new () => object;
  class PoolLocal extends PoolBase {
    async connect(): Promise<never> {
      const soltar = await tomar();
      return { query: ejecutar, release: soltar, on: () => {}, removeListener: () => {} } as never;
    }
    query(q: Consulta | string): never {
      return (async () => {
        const soltar = await tomar();
        try {
          return await ejecutar(q);
        } finally {
          soltar();
        }
      })() as never;
    }
  }

  const db = new PrismaClient({ adapter: new PrismaPg(new PoolLocal() as unknown as pg.Pool) } as ConstructorParameters<typeof PrismaClient>[0]);
  return {
    db,
    cerrar: async () => {
      await db.$disconnect().catch(() => {});
      await motor.close().catch(() => {});
    },
  };
}
