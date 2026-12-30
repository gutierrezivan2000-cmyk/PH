import { beforeEach, describe, expect, it, vi } from "vitest";
import { AGENTES } from "@/components/kit/Sigilo";

const FILAS = [
  { id: "c1", agentId: "themis", title: "Mora", updatedAt: new Date("2026-12-29") },
  // Scriptor se retiró en mayo de 2026: quien habló con él conserva la conversación en la base.
  { id: "c2", agentId: "scriptor", title: "Asamblea de abril", updatedAt: new Date("2026-04-28") },
];
type Consulta = { where: { userId: string; agentId?: { in: string[] } } };
const db = vi.hoisted(() => ({ agentChat: { findMany: vi.fn() } }));
vi.mock("@/lib/db", () => ({ db }));
vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { id: "u1" } }) }));
vi.mock("@/lib/ensure-agent-tables", () => ({ ensureAgentTables: async () => {} }));

import { GET } from "./route";

describe("GET /api/agents/chats", () => {
  beforeEach(() => {
    db.agentChat.findMany.mockReset().mockImplementation(async ({ where }: Consulta) => FILAS.filter((f) => !where.agentId || where.agentId.in.includes(f.agentId)));
  });

  it("solo entrega conversaciones de agentes que existen: una de un agente retirado tumbaba el chat entero", async () => {
    const { chats } = (await (await GET()).json()) as { chats: { id: string; agentId: string }[] };
    expect(chats.map((c) => c.id)).toEqual(["c1"]);
    for (const c of chats) expect(AGENTES).toHaveProperty(c.agentId);
  });

  it("y solo las de quien pregunta", async () => {
    await GET();
    expect(db.agentChat.findMany.mock.calls[0][0].where.userId).toBe("u1");
  });
});
