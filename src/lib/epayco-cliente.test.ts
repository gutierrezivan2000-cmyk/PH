import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { abrirVentanaDePago, cargarEpayco, olvidarCargaEpayco, referenciaDe, URL_EPAYCO, type ApiEpayco } from "./epayco-cliente";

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
    const [a, b] = [cargarEpayco("nueva", doc, win), cargarEpayco("nueva", doc, win)];
    expect(scripts).toHaveLength(1);
    expect(scripts[0].src).toBe(URL_EPAYCO.nueva);
    win.ePayco = api;
    scripts[0].oyentes.load();
    expect(await a).toBe(api);
    expect(await b).toBe(api);
    expect(await cargarEpayco("nueva", doc, win)).toBe(api);
    expect(scripts).toHaveLength(1);
  });

  it("si lo bloquean falla enseguida, y el segundo intento vuelve a descargarlo en vez de quedarse esperando", async () => {
    const { doc, win, scripts, api } = crearEntorno();
    const primero = cargarEpayco("nueva", doc, win);
    scripts[0].oyentes.error();
    await expect(primero).rejects.toThrow("no pudo descargarlo");
    expect(scripts[0].quitado).toBe(true);

    const segundo = cargarEpayco("nueva", doc, win);
    expect(scripts).toHaveLength(2);
    win.ePayco = api;
    scripts[1].oyentes.load();
    expect(await segundo).toBe(api);
  });

  it("un script vacío (lo que dejan algunos bloqueadores) también es un fallo", async () => {
    const { doc, win, scripts } = crearEntorno();
    const p = cargarEpayco("nueva", doc, win);
    scripts[0].oyentes.load();
    await expect(p).rejects.toThrow("no expuso la API");
  });

  it("si la red lo deja colgado, se da por perdido a los 15 segundos", async () => {
    vi.useFakeTimers();
    const { doc, win } = crearEntorno();
    const p = cargarEpayco("nueva", doc, win);
    const fallo = expect(p).rejects.toThrow("tardó demasiado");
    await vi.advanceTimersByTimeAsync(15_000);
    await fallo;
  });
});

describe("cambiar de ventana", () => {
  it("la nueva y la anterior nunca conviven: usan el mismo nombre en la página", async () => {
    const { doc, win, scripts, api } = crearEntorno();
    const nueva = cargarEpayco("nueva", doc, win);
    win.ePayco = api;
    scripts[0].oyentes.load();
    await nueva;

    const clasica = cargarEpayco("clasica", doc, win);
    expect(scripts[0].quitado).toBe(true);
    expect(win.ePayco).toBeUndefined();
    expect(scripts[1].src).toBe("https://checkout.epayco.co/checkout.js");
    const otra = { checkout: { configure: vi.fn() } } as unknown as ApiEpayco;
    win.ePayco = otra;
    scripts[1].oyentes.load();
    expect(await clasica).toBe(otra);
  });
});

describe("abrirVentanaDePago", () => {
  /** Pone la API en la página en cuanto se «descarga» el script. */
  function conApi() {
    const { doc, win, scripts } = crearEntorno();
    const ventana = { open: vi.fn(), setHooks: vi.fn() };
    const configure = vi.fn(() => ventana);
    const agregar = doc.body.appendChild.bind(doc.body);
    doc.body.appendChild = ((s: never) => {
      agregar(s);
      queueMicrotask(() => {
        win.ePayco = { checkout: { configure } } as unknown as ApiEpayco;
        scripts.at(-1)!.oyentes.load();
      });
    }) as never;
    vi.stubGlobal("document", doc);
    vi.stubGlobal("window", win);
    return { scripts, configure, ventana };
  }
  afterEach(() => vi.unstubAllGlobals());

  it("con sesión abre la nueva: solo lleva el identificador, y al cerrar entrega la referencia del pago", async () => {
    const { scripts, configure, ventana } = conApi();
    const alCerrar = vi.fn();
    const alFallar = vi.fn();
    await abrirVentanaDePago({ pruebas: false, sesion: "68eefce71d65f1d39c0f6dad" }, { alCerrar, alFallar });
    expect(scripts[0].src).toBe(URL_EPAYCO.nueva);
    expect(configure).toHaveBeenCalledWith({ sessionId: "68eefce71d65f1d39c0f6dad", type: "onpage", test: false });
    expect(ventana.open).toHaveBeenCalledWith();
    const g = ventana.setHooks.mock.calls[0][0];
    g.onClosed();
    expect(alCerrar).toHaveBeenLastCalledWith(null);
    g.onResponse({ data: { x_ref_payco: 123456 } });
    g.onClosed();
    expect(alCerrar).toHaveBeenLastCalledWith("123456");
    g.onErrors();
    expect(alFallar).toHaveBeenCalledOnce();
  });

  it("sin sesión abre la anterior con sus datos", async () => {
    const { scripts, configure, ventana } = conApi();
    await abrirVentanaDePago({ pruebas: true, clasica: { llave: "pub", datos: { invoice: "f1" } } });
    expect(scripts[0].src).toBe(URL_EPAYCO.clasica);
    expect(configure).toHaveBeenCalledWith({ key: "pub", test: true });
    expect(ventana.open).toHaveBeenCalledWith({ invoice: "f1" });
  });
});

it("referenciaDe solo acepta lo que parece una referencia", () => {
  expect(referenciaDe({ ref_payco: "68fb83729d094878e015be00" })).toBe("68fb83729d094878e015be00");
  for (const malo of [null, "x", {}, { ref_payco: "undefined&a=1" }, { ref_payco: "../x" }, { data: { otro: 1 } }]) expect(referenciaDe(malo)).toBeNull();
});
