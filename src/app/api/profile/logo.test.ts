/** El logo que se sube hoy: archivo privado, dirección pública. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const { db, get, borrar } = vi.hoisted(() => ({ db: { user: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() } }, get: vi.fn(), borrar: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { id: "u1", email: "ana@x.co", name: "Ana", image: null } }) }));
vi.mock("@/lib/db", () => ({ db }));
vi.mock("@/lib/ensure-admin-schema", () => ({ ensureAdminSchema: async () => {} }));
vi.mock("@vercel/blob", () => ({ get: (...a: unknown[]) => get(...a) }));
vi.mock("@/lib/blob-owner-server", () => ({ borrarBlobsPropios: (...a: unknown[]) => borrar(...a) }));

import { PUT } from "./route";

const HOST = "https://abc.private.blob.vercel-storage.com";
const NUEVO = `${HOST}/subidas/u1/branding/nuevo-1.png`;
const VIEJO = `${HOST}/subidas/u1/branding/viejo-1.png`;
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const guardar = async (body: unknown) => {
  const r = await PUT({ json: async () => body } as unknown as NextRequest);
  return { status: r.status, cuerpo: await r.json() };
};
const datos = () => db.user.update.mock.calls[0]?.[0].data;

beforeEach(() => {
  vi.stubEnv("DEMO_MODE", "false");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.co");
  vi.clearAllMocks();
  db.user.findUnique.mockResolvedValue({ id: "u1", logoUrl: null, logoBlobUrl: null });
  db.user.update.mockResolvedValue({ id: "u1" });
  get.mockImplementation(async () => ({ stream: new Response(PNG).body, blob: { size: 8 } }));
});

describe("PUT /api/profile con un logo privado", () => {
  it("guarda el archivo aparte y la dirección pública absoluta, y la devuelve", async () => {
    const r = await guardar({ logoUrl: NUEVO });
    expect(r.status).toBe(200);
    expect(datos().logoBlobUrl).toBe(NUEVO);
    expect(datos().logoUrl).toMatch(/^https:\/\/app\.co\/api\/marca\/logo\/u1\?v=/);
    expect(r.cuerpo).toEqual({ ok: true, logoUrl: datos().logoUrl });
    expect(borrar).not.toHaveBeenCalled();
  });

  it("al cambiarlo borra el archivo anterior; al quitarlo, también", async () => {
    db.user.findUnique.mockResolvedValue({ id: "u1", logoUrl: "https://app.co/api/marca/logo/u1?v=1", logoBlobUrl: VIEJO });
    await guardar({ logoUrl: NUEVO });
    expect(borrar).toHaveBeenCalledWith([VIEJO], ["u1"], expect.anything());
    db.user.update.mockClear();
    borrar.mockClear();
    await guardar({ logoUrl: "" });
    expect(datos()).toEqual({ logoUrl: null, logoBlobUrl: null });
    expect(borrar).toHaveBeenCalledWith([VIEJO], ["u1"], expect.anything());
  });

  it("guardar el resto del perfil reenviando la dirección actual no toca el logo", async () => {
    const actual = "https://app.co/api/marca/logo/u1?v=1";
    db.user.findUnique.mockResolvedValue({ id: "u1", logoUrl: actual, logoBlobUrl: VIEJO });
    expect((await guardar({ name: "Ana", logoUrl: actual })).cuerpo).toEqual({ ok: true });
    expect(datos()).toEqual({ name: "Ana" });
    expect(borrar).not.toHaveBeenCalled();
  });

  it("la dirección del logo de OTRA cuenta no se puede poner como propia", async () => {
    expect((await guardar({ logoUrl: "https://app.co/api/marca/logo/u2?v=1" })).status).toBe(400);
    expect((await guardar({ logoUrl: `${HOST}/subidas/u2/branding/l.png` })).status).toBe(400);
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it("si el archivo no es una imagen no se guarda y lo dice", async () => {
    get.mockImplementation(async () => ({ stream: new Response("%PDF-1.7").body, blob: { size: 8 } }));
    const r = await guardar({ logoUrl: NUEVO });
    expect(r.status).toBe(400);
    expect(r.cuerpo.error).toMatch(/PNG, JPG o WebP/);
    expect(db.user.update).not.toHaveBeenCalled();
  });
});
