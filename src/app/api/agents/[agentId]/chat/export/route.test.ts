/** La exportación de una conversación con el PDF de verdad: lo que se prueba es que TODO el texto quede dentro de las hojas. */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Mensaje = { role: string; content: string; createdAt: Date };
const chat = vi.hoisted(() => ({ mensajes: [] as { role: string; content: string; createdAt: Date }[] }));
vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { id: "u1" } }) }));
vi.mock("@/lib/ensure-agent-tables", () => ({ ensureAgentTables: async () => {} }));
vi.mock("@/lib/db", () => ({
  db: { agentChat: { findFirst: async () => ({ id: "c1", title: "Quórum de la asamblea" }) }, agentMessage: { findMany: async () => chat.mensajes } },
}));

import { GET } from "./route";

const exportar = (formato: "txt" | "pdf") =>
  GET(new NextRequest(`http://x/api/agents/themis/chat/export?chatId=c1&format=${formato}`), { params: Promise.resolve({ agentId: "themis" }) });
const hojasDe = async (r: Response): Promise<string[]> => {
  const hojas: string[] = [];
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const leerPdf = require("pdf-parse") as (b: Buffer, o: object) => Promise<unknown>;
  // Solo cuenta lo que está DENTRO de la hoja: pdf-parse también lee lo que quedó dibujado por debajo del borde (y negativa).
  await leerPdf(Buffer.from(await r.arrayBuffer()), {
    pagerender: async (p: { getTextContent: () => Promise<{ items: { str: string; transform: number[] }[] }> }) => {
      const { items } = await p.getTextContent();
      hojas.push(items.filter((i) => i.transform[5] > 0).map((i) => i.str).join(" "));
      return "";
    },
  });
  return hojas;
};

beforeEach(() => {
  chat.mensajes = [{ role: "user", content: "¿Qué quórum necesito?", createdAt: new Date("2026-12-28T22:00:00Z") }] satisfies Mensaje[];
});

describe("exportar una conversación", () => {
  it("una respuesta de varias hojas sale completa en el PDF", async () => {
    const parrafo = "La asamblea general de propietarios se reúne por lo menos una vez al año, dentro de los tres meses siguientes al cierre del periodo. ";
    chat.mensajes.push({ role: "assistant", content: Array.from({ length: 60 }, (_, i) => `[P${i + 1}] ${parrafo}${parrafo}`).join("\n\n"), createdAt: new Date("2026-12-28T22:01:00Z") });
    const r = await exportar("pdf");
    expect(r.status).toBe(200);
    const hojas = await hojasDe(r);
    const texto = hojas.join("").replace(/\s/g, "");
    expect(hojas.length).toBeGreaterThan(3);
    const faltan = Array.from({ length: 60 }, (_, i) => `[P${i + 1}]`).filter((p) => !texto.includes(p));
    expect(faltan).toEqual([]);
  }, 20_000);

  it("los símbolos de una mayoría se leen bien en el PDF", async () => {
    chat.mensajes.push({ role: "assistant", content: "Necesitas una mayoría ≥ 70 % ✅", createdAt: new Date("2026-12-28T22:01:00Z") });
    expect((await hojasDe(await exportar("pdf"))).join(" ")).toContain("mayoría >= 70 % Sí");
  }, 20_000);

  it("la hora es la de Colombia, no la del servidor", async () => {
    const texto = await (await exportar("txt")).text();
    expect(texto.replace(/\s/g, " ")).toMatch(/\[28\/12\/26, 5:00 p\. m\.\] USUARIO:/);
  });
});
