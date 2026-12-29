import { beforeEach, describe, expect, it, vi } from "vitest";

const { db, get } = vi.hoisted(() => ({ db: { user: { findUnique: vi.fn() } }, get: vi.fn() }));
vi.mock("@/lib/db", () => ({ db }));
vi.mock("@vercel/blob", () => ({ get: (...a: unknown[]) => get(...a) }));

import { GET } from "./route";

const HOST = "https://abc.private.blob.vercel-storage.com";
const LOGO = `${HOST}/subidas/u1/branding/logo-1.png`;
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const pedir = (userId: string, consulta = "") => GET(new Request(`http://x/api/marca/logo/${userId}${consulta}`), { params: Promise.resolve({ userId }) });
const archivo = (bytes: Uint8Array | string, size = 10) => ({ stream: new Response(bytes as BodyInit).body, blob: { size } });

beforeEach(() => {
  vi.stubEnv("DEMO_MODE", "false");
  vi.spyOn(console, "error").mockImplementation(() => {});
  db.user.findUnique.mockReset().mockResolvedValue({ logoBlobUrl: LOGO });
  get.mockReset().mockImplementation(async () => archivo(PNG));
});

describe("GET /api/marca/logo/[userId]", () => {
  it("entrega el logo vigente, sin sesión, con su tipo y con caché", async () => {
    const r = await pedir("u1", "?v=abc");
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("image/png");
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
    expect(r.headers.get("cache-control")).toContain("public");
    expect(new Uint8Array(await r.arrayBuffer())).toEqual(PNG);
    expect(get).toHaveBeenCalledWith(LOGO, { access: "private" });
  });

  it("la petición no puede elegir otro archivo: solo se lee el que dice la base", async () => {
    await pedir("u1", `?v=x&url=${encodeURIComponent(`${HOST}/generations/g1/acta.html`)}`);
    expect(get.mock.calls.map((c) => c[0])).toEqual([LOGO]);
    for (const id of ["../u2", "u1/..", "u1%2F..", "", "a".repeat(200)]) {
      get.mockClear();
      expect((await pedir(id)).status, id).toBe(404);
      expect(get, id).not.toHaveBeenCalled();
    }
  });

  it("aunque la fila apuntara a otra cosa, no sale nada que no sea una imagen subida", async () => {
    for (const url of [`${HOST}/generations/g1/acta.html`, "https://servidor.example/logo.png", `${HOST}/subidas/u1/../../meetings/a.png`]) {
      get.mockClear();
      db.user.findUnique.mockResolvedValue({ logoBlobUrl: url });
      expect((await pedir("u1")).status, url).toBe(404);
      expect(get, url).not.toHaveBeenCalled();
    }
    db.user.findUnique.mockResolvedValue({ logoBlobUrl: LOGO });
    get.mockImplementation(async () => archivo("<html><script>alert(1)</script>"));
    expect((await pedir("u1")).status).toBe(404);
    get.mockImplementation(async () => archivo(PNG, 50 * 1024 * 1024));
    expect((await pedir("u1")).status).toBe(404);
  });

  it("sin cuenta, sin logo o sin archivo responde 404; si falla la base, 503 sin guardar en caché", async () => {
    db.user.findUnique.mockResolvedValueOnce(null);
    expect((await pedir("nadie")).status).toBe(404);
    db.user.findUnique.mockResolvedValueOnce({ logoBlobUrl: null });
    expect((await pedir("u1")).status).toBe(404);
    get.mockResolvedValueOnce(null);
    expect((await pedir("u1")).status).toBe(404);
    db.user.findUnique.mockRejectedValueOnce(new Error("sin base"));
    const r = await pedir("u1");
    expect(r.status).toBe(503);
    expect(r.headers.get("cache-control")).toBe("no-store");
  });
});
