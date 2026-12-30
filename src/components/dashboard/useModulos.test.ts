import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MODO_DE_MODULO, MODULOS_PAUSADOS } from "@/lib/feature-flags";

vi.mock("next-auth/react", () => ({ useSession: () => ({ data: null }) }));

const pedir = vi.fn();
async function modulo() {
  vi.resetModules(); // la petición se recuerda por sesión: cada prueba empieza una nueva
  return import("./useModulos");
}
beforeEach(() => {
  pedir.mockReset();
  vi.stubGlobal("fetch", pedir);
});
afterEach(() => vi.unstubAllGlobals());

const respuesta = (ok: boolean, cuerpo: unknown) => ({ ok, json: async () => cuerpo });

describe("cargarModulos", () => {
  it.each([
    ["sin conexión", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["un 500", () => Promise.resolve(respuesta(false, { error: "x" }))],
    ["una respuesta sin módulos", () => Promise.resolve(respuesta(true, {}))],
  ])("%s no convierte los módulos en «Próximamente», y la siguiente pantalla lo reintenta", async (_caso, falla) => {
    const { cargarModulos, esVisible } = await modulo();
    pedir.mockImplementationOnce(falla);
    const m = await cargarModulos();
    expect(m).toBeNull();
    for (const k of MODULOS_PAUSADOS) expect(esVisible(m, k)).toBe(MODO_DE_MODULO[k] === "todos");

    pedir.mockResolvedValueOnce(respuesta(true, { modulos: { cartera: true }, planSuperior: ["cartera"] }));
    expect(await cargarModulos()).toEqual({ modulos: { cartera: true }, planSuperior: ["cartera"] });
    expect(pedir).toHaveBeenCalledTimes(2);
  });

  it("con respuesta manda el servidor y no se vuelve a pedir", async () => {
    const { cargarModulos, esVisible } = await modulo();
    pedir.mockResolvedValue(respuesta(true, { modulos: { cartera: false, pqrs: true } }));
    const [a, b] = await Promise.all([cargarModulos(), cargarModulos()]);
    expect(a).toBe(b);
    expect(pedir).toHaveBeenCalledTimes(1);
    expect([esVisible(a, "cartera", "admin"), esVisible(a, "pqrs")]).toEqual([false, true]);
  });
});
