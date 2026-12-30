import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/agentes/eventos", () => ({ registrarEvento: async () => {} }));

import { vistaDelPago } from "./pagos-residentes";
import { portalDeRegreso, recordarPortal } from "./portal-de-regreso";

describe("vistaDelPago: lo que lee el residente al volver de ePayco", () => {
  it.each(["2", "4", "6", "9", "10", "11"])("código %s (rechazado, fallido, vencido, cancelado): dice que no se pagó", (cod) => {
    expect(vistaDelPago({ x_cod_response: cod }, "rechazada")).toBe("sin_cobro");
    expect(vistaDelPago({ x_cod_response: Number(cod) }, null)).toBe("sin_cobro");
  });
  it("en proceso no es ni aprobado ni rechazado", () => {
    expect(vistaDelPago({ x_cod_response: "3" }, "pendiente")).toBe("en_proceso");
  });
  it("aprobado solo si se abona; de prueba, por revisar o de otro comercio se dice lo que es", () => {
    expect(vistaDelPago({ x_cod_response: "1" }, "acreditada")).toBe("aprobado");
    expect(vistaDelPago({ x_cod_response: "1" }, "ya_acreditada")).toBe("aprobado");
    expect(vistaDelPago({ x_cod_response: "1", x_test_request: "TRUE" }, null)).toBe("prueba");
    expect(vistaDelPago({ x_cod_response: "1" }, "revision")).toBe("por_revisar");
    expect(vistaDelPago({ x_cod_response: "1" }, "ajena")).toBe("confirmando");
  });
  it("si ePayco no dice el estado, no se afirma nada", () => {
    expect(vistaDelPago({}, null)).toBe("confirmando");
  });
});

describe("portalDeRegreso", () => {
  afterEach(() => vi.unstubAllGlobals());
  const almacen = () => {
    const m = new Map<string, string>();
    vi.stubGlobal("sessionStorage", { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) });
  };
  it("vuelve al portal del que salió el pago", () => {
    almacen();
    expect(portalDeRegreso()).toBeNull();
    recordarPortal("abcdefghij1234567890");
    expect(portalDeRegreso()).toBe("/u/abcdefghij1234567890");
  });
  it("algo que no es un enlace de portal no lleva a ninguna parte, y sin almacenamiento no falla", () => {
    almacen();
    recordarPortal("../../otro-sitio-cualquiera");
    expect(portalDeRegreso()).toBeNull();
    vi.stubGlobal("sessionStorage", undefined);
    expect(() => recordarPortal("abcdefghij1234567890")).not.toThrow();
    expect(portalDeRegreso()).toBeNull();
  });
});
