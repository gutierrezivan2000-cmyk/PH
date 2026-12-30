/** Corregir un documento de verdad: conserva la marca, mantiene en una sola versión el acta de una reunión y no calla lo que no leyó. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { db, blobs, put, crear } = vi.hoisted(() => ({
  db: {
    usageRecord: { count: vi.fn() },
    generation: { findFirst: vi.fn(), update: vi.fn() },
    user: { findUnique: vi.fn() },
    meeting: { findFirst: vi.fn() },
  },
  blobs: new Map<string, string>(),
  put: vi.fn(),
  crear: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { id: "u1" } }) }));
vi.mock("@/lib/db", () => ({ db }));
vi.mock("@vercel/blob", () => ({
  get: async (url: string) => (blobs.has(url) ? { stream: new Response(blobs.get(url)).body } : null),
  put: (...a: unknown[]) => put(...a),
}));
vi.mock("@/lib/usage", () => ({ checkSubscriptionAccess: async () => ({ allowed: true }) }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: async () => ({ allowed: true }) }));
vi.mock("@/lib/consumo/registrar", () => ({ conConsumo: (_c: unknown, fn: () => unknown) => fn(), registrarConsumo: async () => {} }));
vi.mock("@/lib/ai/acta-requirements", () => ({ analyzeActaRequirements: async () => [] }));
vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = { create: (...a: unknown[]) => crear(...a) };
  },
}));

import { POST } from "./route";

const HOST = "https://abc123.private.blob.vercel-storage.com";
const adjunto = (nombre: string) => ({ url: `${HOST}/subidas/u1/corrections/${nombre.replace(/\W+/g, "_")}`, name: nombre, type: "", size: 10 });
const corregir = async (blobFiles: unknown[] = []) => {
  const r = await POST(new Request("http://x/api", { method: "POST", body: JSON.stringify({ generationId: "g1", instruction: "Agrega el lugar.", blobFiles }) }) as never);
  return { status: r.status, cuerpo: await r.json() };
};
const responde = (text: string) => crear.mockResolvedValue({ content: [{ type: "text", text }], usage: { input_tokens: 1, output_tokens: 1 }, stop_reason: "end_turn", model: "m" });
const guardado = () => db.generation.update.mock.calls[0][0].data.outputFiles as Record<string, string>;
const subido = (final: string) => put.mock.calls.find((c) => String(c[0]).endsWith(final))?.[1] as string;

beforeEach(() => {
  vi.stubEnv("DEMO_MODE", "false");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.clearAllMocks();
  blobs.clear();
  db.usageRecord.count.mockResolvedValue(0);
  db.user.findUnique.mockResolvedValue({ company: "Andina PH", logoUrl: "https://app.co/api/marca/logo/u1?v=1", brandColor: "#1f6f4a" });
  put.mockImplementation(async (ruta: string) => ({ url: `${HOST}/${ruta}-nuevo` }));
  blobs.set("md-informe", "# Informe");
  db.generation.findFirst.mockResolvedValue({ id: "g1", month: 9, year: 2026, meetingId: null, property: { name: "Los Pinos" }, outputFiles: { informeMarkdown: "md-informe", informeHtml: "x" } });
  responde("# Informe corregido");
});

describe("corregir un documento", () => {
  it("la versión corregida conserva la empresa, el logo y el color", async () => {
    expect((await corregir()).status).toBe(200);
    const html = subido("informe.html");
    expect(html).toContain("Andina PH");
    expect(html).toContain("https://app.co/api/marca/logo/u1?v=1");
    expect(html).toContain("#1f6f4a");
  });

  it("si no se pudo leer NINGÚN adjunto no cambia nada ni gasta IA, y dice por qué", async () => {
    blobs.set(adjunto("Acta vieja.doc").url, "binario");
    const r = await corregir([adjunto("Acta vieja.doc")]);
    expect(r.status).toBe(422);
    expect(r.cuerpo.error).toMatch(/Acta vieja\.doc.*\.docx o PDF.*No cambiamos el documento/);
    expect(crear).not.toHaveBeenCalled();
    expect(db.generation.update).not.toHaveBeenCalled();
  });

  it("si falló solo uno, corrige y avisa cuál no se tuvo en cuenta", async () => {
    blobs.set(adjunto("Acta vieja.doc").url, "binario");
    blobs.set(adjunto("notas.txt").url, "El lugar fue el salón comunal.");
    const r = await corregir([adjunto("Acta vieja.doc"), adjunto("notas.txt")]);
    expect(r.status).toBe(200);
    expect(r.cuerpo.warning).toMatch(/No pudimos leer «Acta vieja\.doc»/);
    expect(JSON.stringify(crear.mock.calls[0][0])).toContain("salón comunal");
  });
});

describe("corregir el acta de una reunión", () => {
  beforeEach(() => {
    blobs.set("ref", "Lugar: [PENDIENTE DE COMPLETAR] [[t=00:01:00]]\nGómez &amp; Cía");
    blobs.set("md-acta", "Lugar: [PENDIENTE DE COMPLETAR]");
    db.meeting.findFirst.mockResolvedValue({ date: new Date("2026-09-15T23:00:00Z") });
    db.generation.findFirst.mockResolvedValue({
      id: "g1", month: 9, year: 2026, meetingId: "m1", property: { name: "Los Pinos" },
      outputFiles: { actaMarkdown: "md-acta", actaHtml: "x", actaReferencias: "ref", actaPendientes: JSON.stringify(["La sección 1 («Lugar») tiene un dato por completar."]) },
    });
    responde("Lugar: salón comunal [[t=00:01:00]]\nGómez & Cía");
  });

  it("actualiza también lo que se lee en Reuniones: texto con minutos y pendientes", async () => {
    expect((await corregir()).status).toBe(200);
    expect(guardado().actaPendientes).toBe("[]");
    expect(guardado().actaReferencias).toContain("acta-referencias.md");
    expect(subido("acta-referencias.md")).toBe("Lugar: salón comunal [[t=00:01:00]]\nGómez &amp; Cía");
    expect(subido("acta.md")).toBe("Lugar: salón comunal\nGómez & Cía");
    expect(subido("acta.html")).not.toContain("[[t=");
  });

  it("la IA corrige sobre la versión con minutos, sin entidades HTML, y el documento sigue con la fecha de la reunión", async () => {
    await corregir();
    const pedido = crear.mock.calls[0][0].messages[0].content as string;
    expect(pedido).toContain("[[t=00:01:00]]");
    expect(pedido).toContain("Gómez & Cía");
    expect(subido("acta.html")).toContain("15 de septiembre de 2026");
    expect(db.meeting.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "m1", userId: "u1" } }));
  });
});
