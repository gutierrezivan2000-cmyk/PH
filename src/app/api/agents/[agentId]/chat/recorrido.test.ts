import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";

/** Una conversación con un agente de punta a punta con Postgres de verdad: responder, detener, repetir, recordar. Solo la IA está simulada. */
type Pedido = { messages: { role: string; content: unknown }[]; opciones?: { signal?: AbortSignal } };
const { caja, ia, consumos, lecturas } = vi.hoisted(() => {
  process.env.DEMO_MODE = "false";
  return {
    caja: { db: null as unknown },
    ia: { pedidos: [] as Pedido[], texto: "Respuesta completa.", trozo: 4, pausaMs: 0 },
    consumos: [] as { tipo: string; tokens: { entrada: number; salida: number } }[],
    lecturas: [] as string[],
  };
});
vi.mock("@/lib/db", () => ({ get db() { return caja.db; } }));
vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { id: "u1", email: "u1@x.co" } }) }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: async () => ({ allowed: true }) }));
vi.mock("@/lib/usage", () => ({ checkSubscriptionAccess: async () => ({ allowed: true, status: "active" }) }));
vi.mock("@/lib/modulos-acceso", () => ({ modulosDeLaCuenta: async () => [] }));
vi.mock("@/lib/uso-chat-servidor", () => ({ usoDelChat: async () => null, cupoDeAudioMensual: async () => ({ bloqueado: false }), limitesDelPlan: () => ({ transcriptionMinutesPerDay: 100 }) }));
vi.mock("@/lib/agentes/briefing-datos", () => ({ contextoOperativo: async () => ({ texto: "", propertyId: null }) }));
vi.mock("@/lib/ensure-operacion-schema", async (original) => ({ ...(await original<typeof import("@/lib/ensure-operacion-schema")>()), ensureOperacionSchema: async () => {} }));
vi.mock("@/lib/consumo/registrar", () => ({ conConsumo: async (_: unknown, fn: () => unknown) => fn(), registrarConsumo: async (c: never) => void consumos.push(c) }));
vi.mock("@/lib/parse-attachment", () => ({
  seTranscribe: () => false,
  parseAttachments: async (a: { url: string; name: string }[]) => a.map((x) => { lecturas.push(x.name); return { ...x, isImage: false, text: "CLÁUSULA QUINTA: el contratista responde por daños." }; }),
}));
vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = {
      create: async () => ({ content: [{ type: "text", text: "Título corto" }], usage: { input_tokens: 5, output_tokens: 5 } }),
      stream: (cuerpo: Pedido, opciones?: { signal?: AbortSignal }) => {
        ia.pedidos.push({ messages: structuredClone(cuerpo.messages), opciones });
        const mensaje = { model: "modelo", content: [], stop_reason: "end_turn", usage: { input_tokens: 1000, output_tokens: 1 } };
        const { texto, trozo, pausaMs } = ia;
        return {
          currentMessage: mensaje,
          async *[Symbol.asyncIterator]() {
            for (let i = 0; i < texto.length; i += trozo) {
              if (pausaMs) await new Promise((r) => setTimeout(r, pausaMs));
              if (opciones?.signal?.aborted) throw new Error("Request was aborted.");
              yield { type: "content_block_delta", delta: { type: "text_delta", text: texto.slice(i, i + trozo) } };
            }
          },
          finalMessage: async () => ({ ...mensaje, usage: { input_tokens: 1000, output_tokens: 50 } }),
        };
      },
    };
  },
}));

import { SENTENCIAS_ADMIN } from "@/lib/ensure-admin-schema";
import { SENTENCIAS_AGENTES } from "@/lib/ensure-agent-tables";
import { SENTENCIAS_OPERACION } from "@/lib/ensure-operacion-schema";
import { firmarDescarga, verificarDescarga } from "@/lib/agent-file-token";
import { abrirPostgresDePrueba } from "@/lib/pruebas/postgres-de-prueba";
import { DELETE, PATCH } from "../chats/route";
import { GET as listar } from "../../chats/route";
import { GET, POST } from "./route";

const base = await abrirPostgresDePrueba([...SENTENCIAS_ADMIN, ...SENTENCIAS_AGENTES, ...SENTENCIAS_OPERACION]);
const db = () => caja.db as PrismaClient;
const params = { params: Promise.resolve({ agentId: "themis" }) };
const PDF = { name: "contrato.pdf", url: "https://abc123.private.blob.vercel-storage.com/subidas/u1/agent-files/contrato-AbC123.pdf", type: "application/pdf", size: 1000 };

const pedir = (cuerpo: object, signal?: AbortSignal) =>
  POST(new Request("http://x/api/agents/themis/chat", { method: "POST", body: JSON.stringify(cuerpo), signal }) as never, params);
async function eventos(r: Response) {
  const crudo = await r.text();
  return crudo.split("\n\n").filter(Boolean).map((b) => ({ tipo: /event: (\w+)/.exec(b)![1], ...JSON.parse(/data: (.*)/.exec(b)![1]) }) as { tipo: string } & Record<string, string>);
}
const decir = async (cuerpo: object) => { const ev = await eventos(await pedir(cuerpo)); const meta = ev.find((e) => e.tipo === "meta")!; return { ev, chatId: meta.chatId, mensajeId: meta.mensajeId }; };
const guardados = (chatId: string) => db().agentMessage.findMany({ where: { chatId }, orderBy: { createdAt: "asc" } });
const abrir = async (chatId: string) => (await GET(new Request(`http://x/api?chatId=${chatId}`) as never, params)).json();
const ultimoPedido = () => JSON.stringify(ia.pedidos.at(-1)!.messages);

describe.skipIf(!base)("conversación con un agente contra un Postgres real", () => {
  beforeAll(() => { caja.db = base!.db; });
  afterAll(async () => { await base?.cerrar(); });
  beforeEach(async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "x");
    vi.stubEnv("AUTH_SECRET", "secreto-de-prueba-0123456789");
    Object.assign(ia, { pedidos: [], texto: "Respuesta completa.", trozo: 4, pausaMs: 0 });
    consumos.length = 0;
    lecturas.length = 0;
    await db().agentAction.deleteMany();
    await db().user.deleteMany();
    await db().user.create({ data: { id: "u1", email: "u1@x.co" } });
  });

  it("responde, guarda los dos mensajes y dice sus identificadores", async () => {
    const { ev, chatId, mensajeId } = await decir({ message: "¿Qué quórum necesito?" });
    expect(ev.filter((e) => e.tipo === "delta").map((e) => e.text).join("")).toBe("Respuesta completa.");
    const m = await guardados(chatId);
    expect(m.map((x) => [x.role, x.content])).toEqual([["user", "¿Qué quórum necesito?"], ["assistant", "Respuesta completa."]]);
    expect(m[0].id).toBe(mensajeId);
    expect(m[1].id).toBe(ev.find((e) => e.tipo === "done")!.mensajeId);
  });

  it("usa el identificador que trae una conversación nueva, solo si es un UUID", async () => {
    const id = "0b9a3c1e-5a52-4c1e-9d0e-1234567890ab";
    expect((await decir({ nuevoChatId: id, message: "Hola" })).chatId).toBe(id);
    expect((await decir({ nuevoChatId: "../../otro", message: "Hola" })).chatId).not.toContain("otro");
    // Repetir el identificador (dos envíos a la vez) no toca la conversación que ya existe.
    expect((await pedir({ nuevoChatId: id, message: "Otra" })).status).toBe(409);
    expect(await guardados(id)).toHaveLength(2);
  });

  it("al detener corta la IA, guarda lo escrito y registra lo gastado", async () => {
    Object.assign(ia, { texto: "palabra ".repeat(200), trozo: 8, pausaMs: 4 });
    const r = await pedir({ message: "Explícame todo" });
    const lector = r.body!.getReader();
    let visto = "";
    while (!/palabra(.|\n)*palabra(.|\n)*palabra/.test(visto)) visto += new TextDecoder().decode((await lector.read()).value);
    const { chatId } = JSON.parse(/event: meta\ndata: (.*)/.exec(visto)![1]);
    await lector.cancel();
    await vi.waitFor(async () => expect(await guardados(chatId)).toHaveLength(2));
    const respuesta = (await guardados(chatId))[1].content;
    expect(respuesta).toMatch(/^palabra palabra/);
    expect(respuesta).toMatch(/\*Respuesta detenida\.\*$/);
    expect(respuesta.length).toBeLessThan(1000);
    expect(ia.pedidos[0].opciones?.signal?.aborted).toBe(true);
    await vi.waitFor(() => expect(consumos).toHaveLength(1));
    expect(consumos[0].tokens.entrada).toBe(1000);
    expect(consumos[0].tokens.salida).toBeGreaterThan(3);
  });

  it("repetir o editar cambia ese mensaje y quita lo que siguió, sin tocar lo anterior", async () => {
    const { chatId } = await decir({ message: "Primera" });
    const segunda = await decir({ chatId, message: "Segunda" });
    await decir({ chatId, message: "Tercera" });
    ia.texto = "Otra respuesta.";
    await db().agentAction.create({ data: { userId: "u1", chatId, agentId: "themis", type: "registrar_pago", summary: "Pago", payload: {} } });
    await decir({ chatId, message: "Segunda, corregida", reemplazarDesde: segunda.mensajeId });
    expect((await guardados(chatId)).map((x) => x.content)).toEqual(["Primera", "Respuesta completa.", "Segunda, corregida", "Otra respuesta."]);
    expect(ultimoPedido()).not.toContain("Tercera");
    // La propuesta de lo descartado ya no se puede aprobar: si no, repetir «registra el pago» dejaría dos tarjetas del mismo pago.
    expect(await db().agentAction.findMany({ select: { status: true } })).toEqual([{ status: "rechazada" }]);
  });

  it("no deja reemplazar un mensaje de otra conversación ni de otra persona", async () => {
    await db().user.create({ data: { id: "u2", email: "u2@x.co" } });
    const ajeno = await db().agentChat.create({ data: { userId: "u2", agentId: "themis", messages: { create: { role: "user", content: "secreto" } } }, include: { messages: true } });
    const { chatId } = await decir({ message: "Mío" });
    for (const id of [chatId, ajeno.id]) expect((await pedir({ chatId: id, message: "x", reemplazarDesde: ajeno.messages[0].id })).status).toBe(409);
    expect(await guardados(ajeno.id)).toHaveLength(1);
  });

  it("recuerda el documento en los turnos siguientes, sin volver a leerlo al repetir ni mandar su texto a la pantalla", async () => {
    const uno = await decir({ message: "Resume este contrato", attachments: [PDF] });
    await decir({ chatId: uno.chatId, message: "¿Qué dice la cláusula quinta?" });
    expect(ultimoPedido()).toContain("CLÁUSULA QUINTA: el contratista responde por daños.");
    const pantalla = await abrir(uno.chatId);
    expect(pantalla.messages[0].attachments[0]).toEqual(PDF);
    expect(JSON.stringify(pantalla)).not.toContain("CLÁUSULA");
    await decir({ chatId: uno.chatId, message: "Resúmelo en una frase", attachments: [PDF], reemplazarDesde: uno.mensajeId });
    expect(ultimoPedido()).toContain("CLÁUSULA QUINTA");
    expect(lecturas).toEqual(["contrato.pdf"]);
  });

  it("un mensaje largo llega entero al agente", async () => {
    await decir({ message: `${"a".repeat(9_000)} FINAL DEL TEXTO` });
    expect(ultimoPedido()).toContain("FINAL DEL TEXTO");
    expect(ultimoPedido()).not.toContain("mensaje truncado");
  });

  it("un archivo que generó el agente se puede bajar aunque su enlace guardado haya caducado, y solo su dueño", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-01T12:00:00Z") });
    const enlace = (userId: string) => `/api/agents/files?t=${encodeURIComponent(firmarDescarga({ url: "https://abc123.private.blob.vercel-storage.com/a.docx", nombre: "acta.docx", mime: "x/y", userId }))}`;
    const chat = await db().agentChat.create({ data: { userId: "u1", agentId: "themis", messages: { create: { role: "assistant", content: "Listo", attachments: [
      { name: "acta.docx", url: enlace("u1"), type: "x/y", size: 9, generado: true }, { name: "ajena.docx", url: enlace("u2"), type: "x/y", size: 9, generado: true }] } } } });
    vi.setSystemTime(new Date("2026-12-20T12:00:00Z"));
    const [propio, ajeno] = (await abrir(chat.id)).messages[0].attachments.map((a: { url: string }) => decodeURIComponent(a.url.split("t=")[1]));
    expect(verificarDescarga(propio, "u1")?.nombre).toBe("acta.docx");
    expect(verificarDescarga(ajeno, "u1")).toBeNull();
    vi.useRealTimers();
  });

  it("la lista junta a todos los agentes; seguir una conversación la sube y cambiarle el nombre no la mueve; borrarla descarta sus propuestas", async () => {
    const vieja = await db().agentChat.create({ data: { userId: "u1", agentId: "themis", title: "Vieja", updatedAt: new Date("2026-10-01T00:00:00Z") } });
    await db().agentChat.create({ data: { userId: "u1", agentId: "metra", title: "De Metra", updatedAt: new Date("2026-11-01T00:00:00Z") } });
    const titulos = async () => (await (await listar()).json()).chats.map((c: { title: string; agentId: string }) => `${c.title}/${c.agentId}`);
    const cambio = await PATCH(new Request("http://x", { method: "PATCH", body: JSON.stringify({ chatId: vieja.id, title: "  Ascensor \n norte " }) }) as never, params);
    expect((await cambio.json()).title).toBe("Ascensor norte");
    expect(await titulos()).toEqual(["De Metra/metra", "Ascensor norte/themis"]);
    await decir({ chatId: vieja.id, message: "Sigamos" });
    expect((await titulos())[0]).toBe("Ascensor norte/themis");
    await db().agentAction.create({ data: { userId: "u1", chatId: vieja.id, agentId: "themis", type: "x", summary: "s", payload: {} } });
    await DELETE(new Request(`http://x?chatId=${vieja.id}`) as never, params);
    expect(await titulos()).toEqual(["De Metra/metra"]);
    expect((await db().agentAction.findFirst())!.status).toBe("rechazada");
  });
});
