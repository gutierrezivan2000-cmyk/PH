/**
 * Base de datos DE VERDAD para pruebas: Postgres compilado a WASM (PGlite) detrás del mismo cliente de Prisma que usa la
 * aplicación, con el esquema que crean las sentencias de ensureAdminSchema. Sirve para cuadrar dinero de punta a punta (rutas,
 * transacciones, sumas, índices únicos) sin simular la base.
 *
 * PGlite llega como dependencia de `prisma` (no está en package.json): si algún día desaparece, `abrirPostgresDePrueba` devuelve
 * null y esas pruebas se omiten, igual que en schema-drift.test.ts.
 *
 * Es UNA sola conexión: sirve para probar resultados, no carreras entre conexiones.
 */
import type { PrismaClient } from "@/generated/prisma/client";

export type PostgresDePrueba = { db: PrismaClient; cerrar: () => Promise<void> };

export async function abrirPostgresDePrueba(sentencias: string[]): Promise<PostgresDePrueba | null> {
  let PGlite: typeof import("@electric-sql/pglite").PGlite;
  let Servidor: typeof import("@electric-sql/pglite-socket").PGLiteSocketServer;
  try {
    ({ PGlite } = await import("@electric-sql/pglite"));
    ({ PGLiteSocketServer: Servidor } = await import("@electric-sql/pglite-socket"));
  } catch {
    return null;
  }
  const pg = await PGlite.create();
  for (const sql of sentencias) await pg.exec(sql);

  const servidor = new Servidor({ db: pg, port: 0, host: "127.0.0.1" });
  await servidor.start();
  const { PrismaPg } = await import("@prisma/adapter-pg");
  const { PrismaClient } = await import("@/generated/prisma/client");
  const db = new PrismaClient({
    adapter: new PrismaPg({ connectionString: `postgres://postgres:postgres@${servidor.getServerConn()}/postgres`, max: 1 }),
  });
  return {
    db,
    cerrar: async () => {
      await db.$disconnect();
      await servidor.stop();
      await pg.close();
    },
  };
}
