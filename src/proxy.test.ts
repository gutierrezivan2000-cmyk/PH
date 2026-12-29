import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { destinoSeguro } from "@/lib/destino-seguro";
import { proxy } from "./proxy";

const entrar = (ruta: string, cookie?: string) => {
  const r = proxy(new NextRequest(`https://app.ejemplo.co${ruta}`, cookie ? { headers: { cookie } } : undefined));
  const a = r.headers.get("location");
  return a ? new URL(a) : null;
};

describe("proxy: volver a la página pedida después de entrar", () => {
  it("quien vuelve de pagar sin sesión conserva la referencia de su pago", () => {
    const a = entrar("/dashboard/epayco/response?ref_payco=abc123")!;
    expect(a.origin + a.pathname).toBe("https://app.ejemplo.co/login");
    expect(a.searchParams.get("callbackUrl")).toBe("/dashboard/epayco/response?ref_payco=abc123");
    expect(destinoSeguro(a.searchParams.get("callbackUrl"))).toBe("/dashboard/epayco/response?ref_payco=abc123");
  });

  it("solo viaja la ruta de esta aplicación: nunca un dominio, ni la marca interna de Next", () => {
    const destino = entrar("/dashboard/cartera?propiedad=p1&_rsc=xyz&x=https://otro.co")!.searchParams.get("callbackUrl")!;
    expect(destino.startsWith("/dashboard/cartera?")).toBe(true);
    expect(destino).not.toContain("_rsc");
    expect(new URL(destino, "https://app.ejemplo.co").origin).toBe("https://app.ejemplo.co");
  });

  it("el inicio va sin parámetro; con sesión no se desvía", () => {
    expect(entrar("/dashboard")!.search).toBe("");
    expect(entrar("/dashboard/cartera", "authjs.session-token=x")).toBeNull();
  });
});
