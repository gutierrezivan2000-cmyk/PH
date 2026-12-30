import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { NextRequest } from "next/server";

const limite = vi.hoisted(() => ({ rateLimit: vi.fn(), clientIp: vi.fn() }));
vi.mock("@/lib/rate-limit", () => limite);

import { POST } from "./route";

const TOKEN = "Zk3-vQ9_tRw7LmXa0BcD"; // como los del portal: 15 bytes en base64url
const CODIGO = "qW8_rT2-yU5x"; // como los de verificación de un certificado: 9 bytes en base64url

/** El fallo de diciembre de 2026, tal como lo describe Chrome. */
const FALLO = {
  nombre: "TypeError",
  mensaje: "Cannot read properties of undefined (reading 'nombre')",
  ruta: "/dashboard/asistente/hermes",
  digest: "2817405931",
};

function peticion(body: unknown, tipo: string | null = "application/json", extra: Record<string, string> = {}) {
  const headers: Record<string, string> = { ...extra };
  if (tipo) headers["content-type"] = tipo;
  const crudo = body === null || typeof body === "string" ? body : JSON.stringify(body);
  return new NextRequest("http://localhost/api/fallos-de-pantalla", { method: "POST", headers, body: crudo });
}

let registro: MockInstance<typeof console.error>;

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("DEMO_MODE", "false");
  limite.clientIp.mockReturnValue("1.2.3.4");
  limite.rateLimit.mockResolvedValue({ allowed: true });
  registro = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

async function responde204(r: Response) {
  expect(r.status).toBe(204);
  expect(await r.text()).toBe("");
}

/** Manda el aviso y devuelve la única línea que dejó en el registro. */
async function lineaDe(cambios: Record<string, unknown>): Promise<string> {
  registro.mockClear();
  await responde204(await POST(peticion({ ...FALLO, ...cambios })));
  expect(registro).toHaveBeenCalledTimes(1);
  expect(registro.mock.calls[0]).toHaveLength(1);
  return String(registro.mock.calls[0][0]);
}

const mensajeDe = async (mensaje: unknown) => (await lineaDe({ mensaje })).split(" mensaje=")[1];
const rutaDe = async (ruta: unknown) => /ruta=(\S+)/.exec(await lineaDe({ ruta }))![1];

describe("POST /api/fallos-de-pantalla — lo que queda en el registro", () => {
  it("responde 204 y deja UNA línea con nombre, ruta, digest y mensaje", async () => {
    expect(await lineaDe({})).toBe(
      "[fallo-de-pantalla] nombre=TypeError ruta=/dashboard/asistente/hermes digest=2817405931 mensaje=Cannot read properties of undefined (reading 'nombre')"
    );
  });

  it("sin digest no lo inventa", async () => {
    expect(await lineaDe({ digest: undefined })).toBe(
      "[fallo-de-pantalla] nombre=TypeError ruta=/dashboard/asistente/hermes mensaje=Cannot read properties of undefined (reading 'nombre')"
    );
  });

  it("recorta el mensaje a 200 caracteres", async () => {
    const recortado = await mensajeDe("no cabe ".repeat(100));
    expect(recortado).toHaveLength(200);
    expect(recortado.endsWith("…")).toBe(true);
    expect(await mensajeDe("a".repeat(200))).toBe("a".repeat(200));
  });

  it("recorta DESPUÉS de ocultar: un correo a caballo del corte no asoma a medias", async () => {
    expect(await mensajeDe(`${"hola ".repeat(37)}ana.perez.gomez@ejemplo.co`)).not.toContain("ana");
  });

  it("no registra ningún otro campo que venga en el cuerpo", async () => {
    const linea = await lineaDe({ stack: "at Chat (secreto.js)", usuario: "Ana Pérez", correo: "ana@ejemplo.co" });
    for (const ajeno of ["stack", "secreto", "Ana", "ejemplo"]) expect(linea).not.toContain(ajeno);
  });
});

describe("POST /api/fallos-de-pantalla — la ruta", () => {
  it("quita los parámetros y el fragmento", async () => {
    expect(await rutaDe("/reset-password?token=abc&email=ana@ejemplo.co#x")).toBe("/reset-password");
    expect(await rutaDe("/pago/respuesta#ref=99")).toBe("/pago/respuesta");
  });

  it("oculta el token del portal y los de certificados", async () => {
    expect(await rutaDe(`/u/${TOKEN}`)).toBe("/u/[oculto]");
    expect(await rutaDe(`/u/${TOKEN}/?pago=1`)).toBe("/u/[oculto]");
    expect(await rutaDe(`/verificar/${CODIGO}`)).toBe("/verificar/[oculto]");
    expect(await rutaDe("/certificados/cmabc123/imprimir")).toBe("/certificados/[oculto]/imprimir");
  });

  it("no se deja engañar por barras de más, mayúsculas ni la barra codificada", async () => {
    for (const ruta of [`//u//${TOKEN}`, `/U/${TOKEN}`, `/u%2F${TOKEN}`]) expect(await rutaDe(ruta)).not.toContain(TOKEN);
  });

  it("oculta los tramos que no parecen de una dirección de la app (correos, espacios, saltos de línea)", async () => {
    expect(await rutaDe("/dashboard/ana@ejemplo.co")).toBe("/dashboard/[oculto]");
    expect(await rutaDe("/dashboard/Ana Pérez\n[falso]")).toBe("/dashboard/[oculto]");
  });

  it("lo que no es una ruta queda como «desconocida»", async () => {
    for (const ruta of [undefined, 5, "", "https://app.ejemplo.co/u/x"]) expect(await rutaDe(ruta)).toBe("desconocida");
  });

  it("la portada es «/»", async () => {
    expect(await rutaDe("/")).toBe("/");
  });
});

describe("POST /api/fallos-de-pantalla — nada personal en el mensaje", () => {
  it("oculta correos, también codificados", async () => {
    expect(await mensajeDe("Falló ana.perez+x@ejemplo.com.co al abrir")).toBe("Falló [oculto] al abrir");
    expect(await mensajeDe("Falló ana%40ejemplo.co al abrir")).toBe("Falló [oculto] al abrir");
  });

  it("quita los parámetros de las direcciones y los tokens de sus rutas", async () => {
    expect(await mensajeDe(`Failed to fetch https://app.ejemplo.co/api/portal/doc?token=${TOKEN}&id=7`)).toBe(
      "Failed to fetch https://app.ejemplo.co/api/portal/doc"
    );
    expect(await mensajeDe(`Failed to load /u/${TOKEN}`)).toBe("Failed to load /u/[oculto]");
    expect(await mensajeDe(`Failed to load https://app.ejemplo.co/verificar/${CODIGO} (404)`)).toBe(
      "Failed to load https://app.ejemplo.co/verificar/[oculto] (404)"
    );
  });

  it("los errores abreviados de React conservan su número y pierden los argumentos", async () => {
    expect(
      await mensajeDe("Minified React error #31; visit https://react.dev/errors/31?args[]=Ana%20P%C3%A9rez for the full message")
    ).toBe("Minified React error #31; visit https://react.dev/errors/31 for the full message");
  });

  it("oculta el texto entre comillas, salvo que sea un nombre de propiedad o una expresión del código", async () => {
    expect(await mensajeDe('No existe "Ana Pérez" en la lista')).toBe('No existe "[oculto]" en la lista');
    expect(await mensajeDe("Cannot read properties of undefined (reading 'Ana')")).not.toContain("Ana");
    expect(await mensajeDe('No existe «Ana Pérez» ni “Luis Gil')).not.toMatch(/Ana|Luis/);
    // Firefox y Safari: lo que sirve para encontrar el fallo se queda.
    expect(await mensajeDe('can\'t access property "nombre", e is undefined')).toBe('can\'t access property "nombre", e is undefined');
    expect(await mensajeDe("undefined is not an object (evaluating 'a.agente.cara')")).toBe(
      "undefined is not an object (evaluating 'a.agente.cara')"
    );
  });

  it("un JSON que no se pudo leer no deja su contenido, aunque traiga comillas y saltos de línea", async () => {
    for (const contenido of ["Hola Ana", "hola", 'Hola "Ana" y\nLuis Gil', '{"nombre":"Ana"']) {
      const linea = await mensajeDe(`Unexpected token 'H', "${contenido}" is not valid JSON`);
      expect(linea).toBe("Unexpected token [oculto] is not valid JSON");
    }
  });

  it("oculta números largos (cédula, celular) y cadenas opacas (tokens, identificadores)", async () => {
    expect(await mensajeDe("Sin datos para 1.020.345.678 ni +57 300 123 4567")).toBe("Sin datos para [oculto] ni [oculto]");
    expect(await mensajeDe(`Sin portal ${TOKEN}`)).toBe("Sin portal [oculto]");
  });

  it("solo entra la primera línea: el resto puede traer el texto de la pantalla", async () => {
    expect(await mensajeDe("Hydration failed\n\n+ Ana Pérez\n- Luis Gil")).toBe("Hydration failed");
  });
});

describe("POST /api/fallos-de-pantalla — un cuerpo hostil", () => {
  it("no inyecta líneas falsas en el registro", async () => {
    const linea = await lineaDe({
      nombre: "TypeError\n[falso]",
      mensaje: "a\u2028[falso]\u001b[31m rojo",
      ruta: "/x\r\n[falso]",
      digest: "1\n[falso]",
    });
    expect(linea).toBe("[fallo-de-pantalla] nombre=Error ruta=/[oculto] mensaje=a");
  });

  it("nombre y digest solo se aceptan con forma de nombre y de digest", async () => {
    expect(await lineaDe({ nombre: "ana@ejemplo.co", digest: "ana@ejemplo.co" })).toMatch(/^\[fallo-de-pantalla\] nombre=Error ruta=\S+ mensaje=/);
    expect(await lineaDe({ nombre: { a: 1 }, digest: 7 })).toMatch(/^\[fallo-de-pantalla\] nombre=Error ruta=\S+ mensaje=/);
  });

  it("JSON inválido, vacío o que no es un aviso: 204 sin registro", async () => {
    for (const cuerpo of ["", "{no es json", "null", "[]", "3", "{}", '{"ruta":"/x"}', null]) {
      await responde204(await POST(peticion(cuerpo)));
    }
    expect(registro).not.toHaveBeenCalled();
  });

  it("solo JSON: con otro tipo, una página ajena podría mandarlo desde el navegador de cualquiera", async () => {
    for (const tipo of ["text/plain", "application/x-www-form-urlencoded", null]) {
      await responde204(await POST(peticion(FALLO, tipo)));
    }
    expect(limite.rateLimit).not.toHaveBeenCalled();
    expect(registro).not.toHaveBeenCalled();
  });

  it("Content-Length mayor que 2 KB: 204 sin tocar la base ni el registro", async () => {
    await responde204(await POST(peticion(FALLO, "application/json", { "content-length": "2049" })));
    expect(limite.rateLimit).not.toHaveBeenCalled();
    expect(registro).not.toHaveBeenCalled();
  });

  it("cuerpo mayor que 2 KB sin Content-Length, o con uno falso: no se registra nada", async () => {
    const enorme = { ...FALLO, relleno: "x".repeat(2048) };
    await responde204(await POST(peticion(enorme)));
    await responde204(await POST(peticion(enorme, "application/json", { "content-length": "100" })));
    expect(registro).not.toHaveBeenCalled();
  });

  it("nunca lanza, aunque falle la lectura del cuerpo", async () => {
    const req = peticion(FALLO);
    Object.defineProperty(req, "body", { get: () => { throw new Error("lectura rota"); } });
    await responde204(await POST(req));
  });
});

describe("POST /api/fallos-de-pantalla — límite por IP", () => {
  it("cuenta por IP con el limitador de la aplicación; con la base caída deja pasar, que es cuando más falta hace", async () => {
    await POST(peticion(FALLO));
    expect(limite.rateLimit).toHaveBeenCalledTimes(1);
    expect(limite.rateLimit).toHaveBeenCalledWith("fallo-pantalla:ip:1.2.3.4", { max: 20, windowMs: 60_000 });
  });

  it("pasado el límite: 204 sin registrar nada", async () => {
    limite.rateLimit.mockResolvedValue({ allowed: false, retryAfterSec: 30 });
    await responde204(await POST(peticion(FALLO)));
    expect(registro).not.toHaveBeenCalled();
  });

  it("si el limitador lanza una excepción: 204, no se propaga", async () => {
    limite.rateLimit.mockRejectedValue(new Error("boom"));
    await responde204(await POST(peticion(FALLO)));
  });

  it("en modo demo (sin base de datos) no llama al limitador pero sí registra", async () => {
    vi.stubEnv("DEMO_MODE", "true");
    await lineaDe({});
    expect(limite.rateLimit).not.toHaveBeenCalled();
  });

  it("nunca se guarda en caché", async () => {
    expect((await POST(peticion(FALLO))).headers.get("cache-control")).toBe("no-store");
  });
});
