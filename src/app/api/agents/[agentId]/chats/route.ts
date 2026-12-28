export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { isValidAgentId } from "@/lib/agents";
import { ensureAgentTables } from "@/lib/ensure-agent-tables";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ agentId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const { agentId } = await params;
    if (!isValidAgentId(agentId)) {
      return NextResponse.json({ error: "Agente no valido" }, { status: 400 });
    }

    // En demo `db` lanza excepción: la guarda va ANTES de tocarla, y devuelve
    // un arreglo, que es lo que espera el cliente.
    if (process.env.DEMO_MODE === "true") {
      return NextResponse.json([]);
    }

    try {
      // AgentChat solo existe si ensureAgentTables la creó (el build ya no empuja el esquema); memoizada, cuesta casi nada.
      await ensureAgentTables();
      const chats = await db.agentChat.findMany({
        where: { userId: session.user.id, agentId },
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          title: true,
          createdAt: true,
          updatedAt: true,
          _count: { select: { messages: true } },
        },
      });
      return NextResponse.json(chats);
    } catch (err) {
      console.error("[api/agents/chats] table may not exist:", err);
      return NextResponse.json([]);
    }
  } catch (error) {
    console.error("[api/agents/chats] Error:", error);
    return NextResponse.json([]);
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ agentId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const { agentId } = await params;
    if (!isValidAgentId(agentId)) {
      return NextResponse.json({ error: "Agente no valido" }, { status: 400 });
    }

    if (process.env.DEMO_MODE === "true") {
      return NextResponse.json(
        { error: "El demo es de solo lectura. Crea tu cuenta para guardar cambios." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const chatId = searchParams.get("chatId");
    if (!chatId) {
      return NextResponse.json({ error: "chatId requerido" }, { status: 400 });
    }

    // Sin esto, en una base donde nadie ha abierto aún un chat la tabla no existe y borrar respondía 500.
    await ensureAgentTables();
    const { count } = await db.agentChat.deleteMany({
      where: { id: chatId, userId: session.user.id, agentId },
    });
    // Lo que el agente propuso en esa conversación ya no se puede aprobar desde ninguna parte: se descarta con ella. Si quedara
    // pendiente, contaría para siempre en el tope de propuestas y a las veinte el agente no podría proponer más.
    if (count > 0) {
      await db.agentAction
        .updateMany({ where: { chatId, userId: session.user.id, status: "pendiente" }, data: { status: "rechazada", decidedAt: new Date() } })
        .catch(() => {});
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[api/agents/chats] Delete error:", error);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}

/** Cambiar el título de una conversación. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ agentId: string }> }) {
  try {
    const session = await auth();
    if (!session?.user?.id) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    const { agentId } = await params;
    if (!isValidAgentId(agentId)) return NextResponse.json({ error: "Agente no válido" }, { status: 400 });
    if (process.env.DEMO_MODE === "true") {
      return NextResponse.json({ error: "El demo es de solo lectura. Crea tu cuenta para guardar cambios." }, { status: 403 });
    }
    const { chatId, title } = (await req.json().catch(() => ({}))) as { chatId?: unknown; title?: unknown };
    const titulo = typeof title === "string" ? title.replace(/\s+/g, " ").trim().slice(0, 80) : "";
    if (typeof chatId !== "string" || !chatId || !titulo) {
      return NextResponse.json({ error: "Escribe un nombre para la conversación." }, { status: 400 });
    }
    await ensureAgentTables();
    // Cambiar el nombre no es seguir conversando: la conversación conserva su lugar en la lista (Prisma pondría la fecha de hoy).
    const actual = await db.agentChat.findFirst({ where: { id: chatId, userId: session.user.id, agentId }, select: { updatedAt: true } });
    if (!actual) return NextResponse.json({ error: "Esa conversación ya no existe." }, { status: 404 });
    await db.agentChat.update({ where: { id: chatId }, data: { title: titulo, updatedAt: actual.updatedAt } });
    return NextResponse.json({ title: titulo });
  } catch (error) {
    console.error("[api/agents/chats] PATCH error:", error);
    return NextResponse.json({ error: "No pudimos cambiar el nombre. Intenta de nuevo." }, { status: 500 });
  }
}
