export const dynamic = "force-dynamic";

import { eliteGate } from "@/components/empresa/EmpresaGate";
import { EmpresaShell } from "@/components/empresa/EmpresaShell";
import { BatchGenerator, type LoteEnCurso } from "@/components/empresa/BatchGenerator";
import { Boton, CabeceraPieza, Pagina, Pieza } from "@/components/kit";
import { db } from "@/lib/db";

/** El último lote que sigue en la cola: se ofrece volver a él, porque un lote grande tarda más de lo que nadie deja la página abierta. */
async function loteEnCurso(userId: string): Promise<LoteEnCurso | null> {
  if (process.env.DEMO_MODE === "true") return null;
  try {
    return await db.generationBatch.findFirst({ where: { userId, status: "processing" }, orderBy: { createdAt: "desc" }, select: { id: true, month: true, year: true } });
  } catch (e) {
    console.error("[empresa/generar] no se pudo buscar el lote en curso:", e instanceof Error ? e.message : e);
    return null;
  }
}

export default async function EmpresaGenerarPage({ searchParams }: { searchParams: Promise<{ lote?: string | string[] }> }) {
  const elite = await eliteGate();
  const { lote } = await searchParams;
  const loteInicial = typeof lote === "string" && lote ? lote : null;

  return (
    <EmpresaShell elite={elite}>
      <Pagina>
        <Pieza className="emp-con-miga">
          <style href="k-empresa-miga" precedence="default">
            {`.emp-con-miga { padding-top: 20px; } .emp-miga { margin: 0 0 16px -8px; }`}
          </style>
          <Boton variante="fantasma" tam={40} flecha="vuelve" href="/empresa" className="emp-miga">
            Volver al resumen
          </Boton>
          <CabeceraPieza
            nn="02"
            titulo="Generar en lote"
            subtitulo="Produce los informes y actas del mes de todas las propiedades con datos cargados, en una sola acción."
          />

          <BatchGenerator loteInicial={loteInicial} enCurso={await loteEnCurso(elite.userId)} sinVigencia={elite.sinVigencia} />
        </Pieza>
      </Pagina>
    </EmpresaShell>
  );
}
