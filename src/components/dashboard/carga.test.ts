import { afterEach, describe, expect, it, vi } from "vitest";
import { accionDe, falloDe, pedirDatos } from "./carga";

afterEach(() => vi.unstubAllGlobals());
const responder = (r: Response | Error) => vi.stubGlobal("fetch", async () => { if (r instanceof Error) throw r; return r; });

describe("pedirDatos: un fallo nunca pasa por una lista vacía", () => {
  it("con el plan vencido dice lo del servidor y ofrece los planes, aunque la respuesta no traiga código", async () => {
    responder(Response.json({ error: "Tu plan venció. Renueva en Suscripción para seguir usando SOPH.IA." }, { status: 403 }));
    const r = await pedirDatos("/api/pqrs");
    expect(r).toMatchObject({ ok: false, fallo: { texto: expect.stringContaining("Tu plan venció"), salida: "planes" } });
    expect(!r.ok && accionDe(r.fallo)).toEqual({ etiqueta: "Ver planes", href: "/dashboard/suscripcion" });
  });
  it("un error del servidor o de la red se puede reintentar", async () => {
    responder(Response.json({ error: "Error al cargar las PQRS" }, { status: 500 }));
    expect(await pedirDatos("/x")).toMatchObject({ ok: false, fallo: { texto: "Error al cargar las PQRS", salida: "reintentar" } });
    responder(new TypeError("Failed to fetch"));
    expect(await pedirDatos("/x")).toMatchObject({ ok: false, fallo: { texto: expect.stringContaining("internet"), salida: "reintentar" } });
    responder(new Response("<html>Bad gateway</html>", { status: 200 }));
    expect(await pedirDatos("/x")).toMatchObject({ ok: false, fallo: { salida: "reintentar" } });
  });
  it("sin sesión manda a ingresar", () => {
    expect(accionDe(falloDe(401, { error: "No autorizado" }))).toEqual({ etiqueta: "Ingresar", href: "/login" });
  });
  it("una respuesta buena llega tal cual", async () => {
    responder(Response.json([{ id: "p1" }]));
    expect(await pedirDatos("/api/properties")).toEqual({ ok: true, datos: [{ id: "p1" }] });
    expect(accionDe(null)).toBeUndefined();
  });
});
