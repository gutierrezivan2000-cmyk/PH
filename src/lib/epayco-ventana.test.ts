import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { entrarAEpayco, prepararVentana, type DatosDelPago } from "./epayco-ventana";

const LLAVES = { publica: "pub_1", privada: "priv_SECRETA" };
const PAGO: DatosDelPago = {
  factura: "ph-u1-1", nombre: "Plan Pro", descripcion: "Hasta 3 propiedades", monto: 99900, confirmacion: "https://app.co/api/epayco/confirmation",
  respuesta: "https://app.co/r", extras: { extra1: "u1", extra2: "plan-pro-ph" }, comprador: { nombre: "Ana", correo: "ana@x.co" },
};
const SESION = { success: true, data: { sessionId: "68eefce71d65f1d39c0f6dad", token: "t" } };

const fetchFalso = vi.fn();
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status });
const cuerpoDe = (n: number) => JSON.parse(fetchFalso.mock.calls[n][1].body);
let errores: ReturnType<typeof vi.spyOn>;
let avisos: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  fetchFalso.mockReset();
  vi.stubGlobal("fetch", fetchFalso);
  errores = vi.spyOn(console, "error").mockImplementation(() => {});
  avisos = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  errores.mockRestore();
  avisos.mockRestore();
});

describe("la ventana nueva", () => {
  it("crea la sesión como pide la guía de ePayco y al navegador solo le llega su identificador", async () => {
    fetchFalso.mockResolvedValueOnce(json({ token: "tok" })).mockResolvedValueOnce(json(SESION));
    const v = await prepararVentana(LLAVES, PAGO, false);
    expect(v).toEqual({ pruebas: false, sesion: "68eefce71d65f1d39c0f6dad" });

    const [entrar, crear] = fetchFalso.mock.calls;
    expect(entrar[0]).toBe("https://apify.epayco.co/login");
    expect(entrar[1].headers.Authorization).toBe(`Basic ${Buffer.from("pub_1:priv_SECRETA").toString("base64")}`);
    expect(crear[0]).toBe("https://apify.epayco.co/payment/session/create");
    expect(crear[1].headers.Authorization).toBe("Bearer tok");
    expect(cuerpoDe(1)).toEqual({
      checkout_version: "2", name: "Plan Pro", description: "Hasta 3 propiedades", currency: "COP", amount: 99900, lang: "ES", country: "CO",
      invoice: "ph-u1-1", confirmation: PAGO.confirmacion, response: PAGO.respuesta, method: "POST", extras: PAGO.extras, billing: { email: "ana@x.co", name: "Ana" },
    });
  });

  it("si no admite los datos del comprador a medias, la pide sin ellos", async () => {
    fetchFalso.mockResolvedValueOnce(json({ token: "tok" })).mockResolvedValueOnce(json({ success: false, titleResponse: "Validation" }, 400)).mockResolvedValueOnce(json(SESION));
    expect(await prepararVentana(LLAVES, PAGO, true)).toEqual({ pruebas: true, sesion: "68eefce71d65f1d39c0f6dad" });
    expect(cuerpoDe(2)).not.toHaveProperty("billing");
  });
});

describe("la ventana anterior, de respaldo", () => {
  const casos: [string, () => void, string][] = [
    ["las llaves no son correctas", () => fetchFalso.mockResolvedValueOnce(json({ success: false }, 401)), "no aceptó las llaves"],
    ["ePayco está caído", () => fetchFalso.mockRejectedValueOnce(new Error("ECONNREFUSED")), "no respondió al entrar"],
    ["rechaza la sesión", () => fetchFalso.mockResolvedValueOnce(json({ token: "t" })).mockImplementation(async () => json({ success: false, titleResponse: "Error" }, 422)), "422: Error"],
    ["responde algo que no es una sesión", () => fetchFalso.mockResolvedValueOnce(json({ token: "t" })).mockImplementation(async () => json({ success: true, data: { sessionId: "<x>" } })), "no creó la sesión"],
    ["se cae al crearla", () => fetchFalso.mockResolvedValueOnce(json({ token: "t" })).mockRejectedValueOnce(new Error("timeout")), "no respondió al crear"],
  ];
  it.each(casos)("si %s se puede pagar igual, y queda registrado sin llaves ni datos de quien paga", async (_n, preparar, motivo) => {
    preparar();
    const v = await prepararVentana(LLAVES, PAGO, false);
    expect(v).toMatchObject({ pruebas: false, clasica: { llave: "pub_1", datos: { invoice: "ph-u1-1", amount: "99900", currency: "cop", external: "false", extra2: "plan-pro-ph", email_billing: "ana@x.co" } } });
    const log = JSON.stringify(errores.mock.calls);
    expect(log).toContain(motivo);
    for (const s of ["priv_SECRETA", "ana@x.co", Buffer.from("pub_1:priv_SECRETA").toString("base64")]) expect(log + JSON.stringify(v).replace(/"email_billing":"[^"]*"/, "")).not.toContain(s);
  });
  it("sin llave privada ni siquiera se intenta", async () => {
    expect(await prepararVentana({ publica: "pub_1", privada: null }, PAGO, true)).toHaveProperty("clasica");
    expect(fetchFalso).not.toHaveBeenCalled();
  });
});

describe("entrarAEpayco", () => {
  it.each([
    [() => json({ token: "t" }), "ok"],
    [() => json({ success: false, titleResponse: "Unauthorized" }, 401), "rechazadas"],
    [() => json({ success: false }), "rechazadas"],
    [() => json({ message: "caído" }, 503), "sin_respuesta"],
    [() => json({}, 429), "sin_respuesta"],
    [() => new Response("<html>403</html>", { status: 403 }), "sin_respuesta"],
  ])("solo dice que las llaves están mal si ePayco lo dice (%#)", async (r, estado) => {
    fetchFalso.mockResolvedValueOnce(r());
    expect((await entrarAEpayco(LLAVES)).estado).toBe(estado);
  });
});
