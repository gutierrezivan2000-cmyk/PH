import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { avisarFallo } from "./fallos-de-pantalla-cliente";
import { MAX_BYTES_AVISO } from "./fallos-de-pantalla";

const TOKEN = "Zk3-vQ9_tRw7LmXa0BcD";
const red = vi.fn();

beforeEach(() => {
  red.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", red);
  vi.stubGlobal("window", { location: { pathname: `/u/${TOKEN}`, search: "?correo=ana@ejemplo.co", href: "https://x.co/no-usar" } });
});

afterEach(() => vi.unstubAllGlobals());

const cuerpoEnviado = (n = 0) => JSON.parse(red.mock.calls[n][1].body);

describe("avisarFallo — lo que sale del navegador", () => {
  it("manda nombre, mensaje, ruta y digest, ya sin el token de la dirección", () => {
    avisarFallo(Object.assign(new TypeError("Cannot read properties of undefined (reading 'nombre')"), { digest: "2817405931" }));
    expect(red).toHaveBeenCalledTimes(1);
    expect(red.mock.calls[0][0]).toBe("/api/fallos-de-pantalla");
    expect(cuerpoEnviado()).toEqual({
      nombre: "TypeError",
      mensaje: "Cannot read properties of undefined (reading 'nombre')",
      ruta: "/u/[oculto]",
      digest: "2817405931",
    });
  });

  it("sobrevive a que la persona recargue enseguida y no manda la dirección como referente", () => {
    avisarFallo(new Error("x"));
    expect(red.mock.calls[0][1]).toMatchObject({
      method: "POST",
      keepalive: true,
      referrerPolicy: "no-referrer",
      headers: { "Content-Type": "application/json" },
    });
  });

  it("lo que no es un Error también se avisa, sin volcar el objeto", () => {
    avisarFallo("se rompió");
    avisarFallo({ nombre: "Ana Pérez", cedula: "1020345678" });
    avisarFallo(undefined);
    expect(red).toHaveBeenCalledTimes(3);
    expect(cuerpoEnviado(0)).toMatchObject({ nombre: "Error", mensaje: "se rompió" });
    expect(cuerpoEnviado(1)).toMatchObject({ nombre: "Error", mensaje: "(sin mensaje)" });
    expect(cuerpoEnviado(2)).toMatchObject({ nombre: "Error", mensaje: "(sin mensaje)" });
  });

  it("por largo que sea el error, el aviso cabe en el tope del servidor", () => {
    window.location.pathname = `/${"tramo/".repeat(500)}`;
    avisarFallo(new Error("\ud83c\ude00\ud800ñ".repeat(50_000)));
    expect(new TextEncoder().encode(red.mock.calls[0][1].body).byteLength).toBeLessThanOrEqual(MAX_BYTES_AVISO);
  });
});

describe("avisarFallo — una vez por fallo y sin estorbar", () => {
  it("el mismo fallo dibujado dos veces se avisa una sola vez; otro fallo igual, sí se avisa", () => {
    const fallo = new Error("x");
    avisarFallo(fallo);
    avisarFallo(fallo);
    expect(red).toHaveBeenCalledTimes(1);
    avisarFallo(new Error("x"));
    expect(red).toHaveBeenCalledTimes(2);
  });

  it("sin red no lanza ni deja una promesa rechazada sin atender", async () => {
    const sinAtender = vi.fn();
    process.on("unhandledRejection", sinAtender);
    red.mockRejectedValue(new TypeError("Failed to fetch"));
    expect(() => avisarFallo(new Error("x"))).not.toThrow();
    await new Promise((listo) => setTimeout(listo, 0));
    process.off("unhandledRejection", sinAtender);
    expect(sinAtender).not.toHaveBeenCalled();
  });

  it("si fetch no existe o el error es tramposo, tampoco lanza", () => {
    const tramposo = Object.defineProperty({}, "message", { get: () => { throw new Error("no"); } });
    expect(() => avisarFallo(tramposo)).not.toThrow();
    vi.stubGlobal("fetch", undefined);
    expect(() => avisarFallo(new Error("x"))).not.toThrow();
  });
});
