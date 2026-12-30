import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  sesion: { user: { id: "ana" } } as { user: { id: string } } | null,
  doc: null as { name: string; url: string; mimeType: string | null } | null,
  donde: null as unknown,
  leer: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ auth: async () => m.sesion }));
vi.mock("@/lib/ensure-admin-schema", () => ({ ensureAdminSchema: async () => {} }));
vi.mock("@/lib/db", () => ({ db: { propertyDocument: { findFirst: async ({ where }: { where: unknown }) => ((m.donde = where), m.doc) } } }));
vi.mock("@vercel/blob", () => ({ get: m.leer }));

import { GET } from "./route";

const HOST = "https://abc123.private.blob.vercel-storage.com";
const abrir = () => GET(new NextRequest("http://x/api/properties/p1/documents/d1"), { params: Promise.resolve({ propertyId: "p1", documentId: "d1" }) });

beforeEach(() => {
  vi.stubEnv("DEMO_MODE", "false");
  m.sesion = { user: { id: "ana" } };
  m.doc = { name: "Reglamento año 2020.pdf", url: `${HOST}/subidas/ana/reglamento.pdf`, mimeType: "application/pdf" };
  m.leer.mockReset().mockImplementation(async () => ({ stream: new Response("contenido").body }));
});

describe("abrir un documento de la copropiedad", () => {
  it("lee el archivo privado con la credencial del servidor y lo muestra en el navegador", async () => {
    const r = await abrir();
    expect(r.status).toBe(200);
    expect(await r.text()).toBe("contenido");
    expect(m.leer).toHaveBeenCalledWith(`${HOST}/subidas/ana/reglamento.pdf`, { access: "private" });
    expect(r.headers.get("content-type")).toBe("application/pdf");
    expect(r.headers.get("content-disposition")).toMatch(/^inline; filename="Reglamento a_o 2020\.pdf"/);
  });
  it("solo busca entre los documentos de quien tiene la sesión", async () => {
    await abrir();
    expect(m.donde).toEqual({ id: "d1", propertyId: "p1", property: { userId: "ana" } });
    m.doc = null;
    expect((await abrir()).status).toBe(404);
    m.sesion = null;
    expect((await abrir()).status).toBe(401);
  });
  it("una fila que apunta al archivo de otra cuenta o de otro sitio no se lee", async () => {
    for (const url of [`${HOST}/subidas/beatriz/x.pdf`, "https://malo.example/subidas/ana/x.pdf"]) {
      m.doc = { name: "x.pdf", url, mimeType: "application/pdf" };
      expect((await abrir()).status).toBe(404);
    }
    expect(m.leer).not.toHaveBeenCalled();
  });
  it("un tipo que el navegador podría ejecutar se descarga en vez de mostrarse", async () => {
    m.doc = { name: "x.html", url: `${HOST}/subidas/ana/x.html`, mimeType: "text/html" };
    const r = await abrir();
    expect(r.headers.get("content-type")).toBe("application/octet-stream");
    expect(r.headers.get("content-disposition")).toMatch(/^attachment/);
  });
});
