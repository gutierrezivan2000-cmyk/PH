import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { URL_CHECKOUT_EPAYCO, cargarEpayco, olvidarCargaEpayco, type ApiEpayco } from "./epayco-cliente";

/** Un <script> de mentira: guarda los oyentes para poder disparar «load» o «error» a mano. */
class ScriptFalso {
  id = "";
  src = "";
  async = false;
  quitado = false;
  oyentes: Record<string, () => void> = {};
  addEventListener(tipo: string, fn: () => void) {
    this.oyentes[tipo] = fn;
  }
  remove() {
    this.quitado = true;
  }
}

function crearEntorno() {
  const scripts: ScriptFalso[] = [];
  const doc = {
    body: { appendChild: (s: ScriptFalso) => void scripts.push(s) },
    createElement: () => new ScriptFalso(),
    getElementById: (id: string) => scripts.find((s) => s.id === id && !s.quitado) ?? null,
  } as unknown as Document;
  const api = { checkout: { configure: vi.fn() } } as unknown as ApiEpayco;
  const win = {
    ePayco: undefined as ApiEpayco | undefined,
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms) as unknown as number,
    clearTimeout: (id: number) => clearTimeout(id),
  } as unknown as Window;
  return { doc, win, scripts, api };
}

beforeEach(() => olvidarCargaEpayco());
afterEach(() => vi.useRealTimers());

describe("cargarEpayco", () => {
  it("dos pedidos a la vez comparten una sola descarga", async () => {
    const { doc, win, scripts, api } = crearEntorno();
    const [a, b] = [cargarEpayco(doc, win), cargarEpayco(doc, win)];
    expect(scripts).toHaveLength(1);
    expect(scripts[0].src).toBe(URL_CHECKOUT_EPAYCO);
    win.ePayco = api;
    scripts[0].oyentes.load();
    expect(await a).toBe(api);
    expect(await b).toBe(api);
    expect(await cargarEpayco(doc, win)).toBe(api);
    expect(scripts).toHaveLength(1);
  });

  it("si lo bloquean falla enseguida, y el segundo intento vuelve a descargarlo en vez de quedarse esperando", async () => {
    const { doc, win, scripts, api } = crearEntorno();
    const primero = cargarEpayco(doc, win);
    scripts[0].oyentes.error();
    await expect(primero).rejects.toThrow("no pudo descargarlo");
    expect(scripts[0].quitado).toBe(true);

    const segundo = cargarEpayco(doc, win);
    expect(scripts).toHaveLength(2);
    win.ePayco = api;
    scripts[1].oyentes.load();
    expect(await segundo).toBe(api);
  });

  it("un script vacío (lo que dejan algunos bloqueadores) también es un fallo", async () => {
    const { doc, win, scripts } = crearEntorno();
    const p = cargarEpayco(doc, win);
    scripts[0].oyentes.load();
    await expect(p).rejects.toThrow("no expuso la API");
  });

  it("si la red lo deja colgado, se da por perdido a los 15 segundos", async () => {
    vi.useFakeTimers();
    const { doc, win } = crearEntorno();
    const p = cargarEpayco(doc, win);
    const fallo = expect(p).rejects.toThrow("tardó demasiado");
    await vi.advanceTimersByTimeAsync(15_000);
    await fallo;
  });
});
