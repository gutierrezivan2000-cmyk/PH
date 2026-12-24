import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isValidAgentId } from "@/lib/agents";
import { ENTRENAMIENTOS } from "@/lib/agentes/entrenamiento";

/** GET: con qué llega preparado este agente (guías con sus fuentes). Es igual para todas las cuentas; no trae sus instrucciones internas. */
export async function GET(_req: Request, { params }: { params: Promise<{ agentId: string }> }) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { agentId } = await params;
  if (!isValidAgentId(agentId)) return NextResponse.json({ error: "Agente no encontrado" }, { status: 404 });
  const { mision, guias, verificado } = ENTRENAMIENTOS[agentId];
  return NextResponse.json({ mision, guias, verificado }, { headers: { "Cache-Control": "private, max-age=3600" } });
}
