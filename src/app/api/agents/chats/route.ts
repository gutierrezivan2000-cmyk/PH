export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { ensureAgentTables } from "@/lib/ensure-agent-tables";

/**
 * Las conversaciones de la persona con TODOS sus agentes, de la más reciente a la más vieja. Nadie recuerda si aquello del ascensor se lo
 * preguntó a Logistes o a Nomethes: la lista es una sola y cada fila dice con quién fue.
 */
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (process.env.DEMO_MODE === "true") return NextResponse.json({ chats: [] });
  try {
    await ensureAgentTables();
    const chats = await db.agentChat.findMany({
      where: { userId: session.user.id },
      orderBy: { updatedAt: "desc" },
      take: 200,
      select: { id: true, agentId: true, title: true, updatedAt: true },
    });
    return NextResponse.json({ chats });
  } catch (err) {
    console.error("[api/agents/chats] GET:", err);
    return NextResponse.json({ error: "No pudimos cargar tus conversaciones." }, { status: 503 });
  }
}
