import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { db } = vi.hoisted(() => {
  // La ruta lee DEMO_MODE al cargarse: se fija antes de importarla.
  process.env.DEMO_MODE = "false";
  return {
    db: {
      user: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    },
  };
});
vi.mock("@/lib/cartera-server", () => ({ requireCartera: async () => ({ userId: "u1", accessStatus: "testing" }) }));
vi.mock("@/lib/db", () => ({ db }));
vi.mock("@/lib/ensure-admin-schema", () => ({ ensureAdminSchema: async () => {} }));
const epayco = vi.hoisted(() => ({ entrarAEpayco: vi.fn() }));
vi.mock("@/lib/epayco-ventana", () => epayco);

import { GET, POST } from "./route";
import { decryptSecret, encryptSecret } from "@/lib/secret-box";

// Cola inconfundible: si la API devolviera «los últimos 4» saldría "7731".
const P_KEY = "pk_secreta_de_prueba_ZZ9q_7731";
const COLA = "7731";
const PRIVADA = "priv_secreta_de_prueba_5520";

const post = (b: Record<string, unknown>) =>
  POST(new Request("http://x/api/pagos/config", { method: "POST", body: JSON.stringify(b) }) as never);

const fila = (epaycoPKey: string | null) => ({
  epaycoPublicKey: "pub_test_123",
  epaycoPCustId: "98765",
  epaycoPKey,
  epaycoTest: true,
});

let errores: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.stubEnv("AUTH_SECRET", "secreto-de-prueba-de-auth-para-derivar-la-clave");
  vi.stubEnv("ENCRYPTION_KEY", undefined as unknown as string);
  db.user.findUnique.mockReset();
  db.user.update.mockReset();
  db.user.updateMany.mockReset();
  db.user.update.mockResolvedValue({});
  epayco.entrarAEpayco.mockReset().mockResolvedValue({ estado: "ok", token: "t" });
  db.user.updateMany.mockResolvedValue({ count: 1 });
  errores = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  errores.mockRestore();
});
afterAll(() => vi.unstubAllEnvs());

/** Todo lo que el servidor pudo haber escrito en el log, como texto. */
const log = () => JSON.stringify(errores.mock.calls, (_k, v) => (v instanceof Error ? `${v.name}: ${v.message}` : v));

describe("GET /api/pagos/config nunca devuelve la P_KEY ni un fragmento", () => {
  it("con la llave cifrada solo responde un booleano", async () => {
    const guardada = encryptSecret(P_KEY);
    db.user.findUnique.mockResolvedValue(fila(guardada));
    const r = await GET();
    const texto = await r.text();
    const body = JSON.parse(texto);

    expect(r.status).toBe(200);
    expect(body).toEqual({
      configured: true,
      publicKey: "pub_test_123",
      pCustId: "98765",
      pKeyConfigured: true,
      pKeyIlegible: false,
      privateKeyConfigured: false,
      test: true,
    });
    expect(body).not.toHaveProperty("pKeyMasked");
    expect(body).not.toHaveProperty("pKey");
    // Ni la llave, ni sus últimos dígitos, ni el valor cifrado, ni el prefijo del cifrado.
    for (const prohibido of [P_KEY, COLA, guardada, "enc:v1", "••"]) expect(texto).not.toContain(prohibido);
    // Ya estaba cifrada: no hay nada que migrar.
    expect(db.user.updateMany).not.toHaveBeenCalled();
  });

  it("con una llave antigua en claro tampoco devuelve nada y, con MIGRAR_LLAVES_EPAYCO=true, la deja cifrada", async () => {
    vi.stubEnv("MIGRAR_LLAVES_EPAYCO", "true");
    db.user.findUnique.mockResolvedValue(fila(P_KEY));
    const r = await GET();
    const texto = await r.text();

    expect(JSON.parse(texto)).toMatchObject({ configured: true, pKeyConfigured: true, pKeyIlegible: false });
    for (const prohibido of [P_KEY, COLA, "••"]) expect(texto).not.toContain(prohibido);

    expect(db.user.updateMany).toHaveBeenCalledTimes(1);
    const arg = db.user.updateMany.mock.calls[0][0];
    // Compara y cambia: no pisa una llave nueva que se guarde justo en medio.
    expect(arg.where).toEqual({ id: "u1", epaycoPKey: P_KEY });
    expect(arg.data.epaycoPKey).toMatch(/^enc:v1:a:/);
    expect(arg.data.epaycoPKey).not.toContain(P_KEY);
    expect(decryptSecret(arg.data.epaycoPKey)).toBe(P_KEY);
  });

  it("si falla el re-guardado cifrado la petición sigue funcionando y el log no lleva la llave", async () => {
    db.user.findUnique.mockResolvedValue(fila(P_KEY));
    db.user.updateMany.mockRejectedValue(new Error(`fallo con where epaycoPKey = ${P_KEY}`));
    const r = await GET();
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ configured: true, pKeyConfigured: true });
    expect(log()).not.toContain(P_KEY);
    expect(log()).not.toContain(COLA);
  });

  it("si no hay con qué cifrar, la lectura sigue funcionando y no se escribe nada", async () => {
    vi.stubEnv("AUTH_SECRET", undefined as unknown as string);
    db.user.findUnique.mockResolvedValue(fila(P_KEY));
    const r = await GET();
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ configured: true, pKeyConfigured: true });
    expect(db.user.updateMany).not.toHaveBeenCalled();
    expect(log()).not.toContain(P_KEY);
  });

  it("sin llave guardada: pKeyConfigured false", async () => {
    db.user.findUnique.mockResolvedValue(fila(null));
    const body = await (await GET()).json();
    expect(body).toMatchObject({ configured: false, pKeyConfigured: false, pKeyIlegible: false });
    expect(body).not.toHaveProperty("pKeyMasked");
  });

  it("llave cifrada que ya no se puede leer: lo avisa sin devolver nada y registra solo el motivo", async () => {
    const guardada = encryptSecret(P_KEY);
    vi.stubEnv("AUTH_SECRET", "otro-secreto-de-auth-completamente-distinto");
    db.user.findUnique.mockResolvedValue(fila(guardada));
    const r = await GET();
    const texto = await r.text();
    expect(r.status).toBe(200);
    expect(JSON.parse(texto)).toMatchObject({ configured: false, pKeyConfigured: false, pKeyIlegible: true });
    for (const prohibido of [P_KEY, COLA, guardada]) {
      expect(texto).not.toContain(prohibido);
      expect(log()).not.toContain(prohibido);
    }
    expect(log()).toContain("decrypt_failed");
  });

  it("no está configurado si falta la llave pública o el P_CUST_ID, aunque la P_KEY sirva", async () => {
    db.user.findUnique.mockResolvedValue({ ...fila(encryptSecret(P_KEY)), epaycoPCustId: null });
    expect(await (await GET()).json()).toMatchObject({ configured: false, pKeyConfigured: true });
  });
});

describe("POST /api/pagos/config guarda la P_KEY siempre cifrada", () => {
  it("una llave nueva se escribe cifrada y descifra al valor original (recortado)", async () => {
    const r = await post({ publicKey: "pub_test_123", pCustId: "98765", privateKey: PRIVADA, pKey: `  ${P_KEY}  `, test: true });
    expect(r.status).toBe(200);
    const { data, where } = db.user.update.mock.calls[0][0];
    expect(where).toEqual({ id: "u1" });
    expect(data.epaycoPKey).toMatch(/^enc:v1:a:/);
    expect(data.epaycoPKey).not.toContain(P_KEY);
    expect(decryptSecret(data.epaycoPKey)).toBe(P_KEY);
    expect(data.epaycoPublicKey).toBe("pub_test_123");
    expect(data.epaycoPCustId).toBe("98765");
  });

  it("con ENCRYPTION_KEY definida se usa esa clave (marcador «k»)", async () => {
    vi.stubEnv("ENCRYPTION_KEY", "c".repeat(64));
    await post({ publicKey: "pub", pCustId: "1", privateKey: PRIVADA, pKey: P_KEY });
    const { data } = db.user.update.mock.calls[0][0];
    expect(data.epaycoPKey).toMatch(/^enc:v1:k:/);
    expect(decryptSecret(data.epaycoPKey)).toBe(P_KEY);
  });

  it.each([[undefined], [""], ["   "], ["••••7731"]])(
    "si no llega una llave nueva (%j) se conserva la guardada: no se toca la columna",
    async (pKey) => {
      db.user.findUnique.mockResolvedValue({ epaycoPKey: encryptSecret(P_KEY) });
      const r = await post({ publicKey: "pub", pCustId: "1", privateKey: PRIVADA, pKey });
      expect(r.status).toBe(200);
      expect(db.user.update.mock.calls[0][0].data).not.toHaveProperty("epaycoPKey");
    }
  );

  it("sin ENCRYPTION_KEY ni AUTH_SECRET responde un error claro y no escribe nada (nunca en claro)", async () => {
    vi.stubEnv("AUTH_SECRET", undefined as unknown as string);
    const r = await post({ publicKey: "pub", pCustId: "1", privateKey: PRIVADA, pKey: P_KEY });
    const texto = await r.text();
    expect(r.status).toBe(500);
    expect(JSON.parse(texto).error).toContain("clave de cifrado");
    expect(db.user.update).not.toHaveBeenCalled();
    for (const prohibido of [P_KEY, COLA]) {
      expect(texto).not.toContain(prohibido);
      expect(log()).not.toContain(prohibido);
    }
  });

  it("con una ENCRYPTION_KEY inválida tampoco escribe nada", async () => {
    vi.stubEnv("ENCRYPTION_KEY", "corta");
    const r = await post({ publicKey: "pub", pCustId: "1", privateKey: PRIVADA, pKey: P_KEY });
    expect(r.status).toBe(500);
    expect(db.user.update).not.toHaveBeenCalled();
  });
});

describe("POST /api/pagos/config solo guarda una configuración completa", () => {
  it.each([
    [{ publicKey: "", pCustId: "", pKey: "" }, "la Public Key, la Private Key, el P_CUST_ID_CLIENTE y la P_KEY"],
    [{ publicKey: "pub", privateKey: PRIVADA, pCustId: "1", pKey: "" }, "la P_KEY"],
    [{ publicKey: "pub", pCustId: "1", pKey: P_KEY }, "la Private Key"],
    [{ publicKey: "  ", pCustId: "1", privateKey: PRIVADA, pKey: P_KEY }, "la Public Key"],
    [{ privateKey: PRIVADA, pKey: P_KEY }, "la Public Key y el P_CUST_ID_CLIENTE"],
  ])("%j: 400 que dice qué falta, y no se escribe nada", async (cuerpo, falta) => {
    db.user.findUnique.mockResolvedValue({ epaycoPKey: null });
    const r = await post(cuerpo);
    expect(r.status).toBe(400);
    expect((await r.json()).error).toMatch(new RegExp(`^Faltan? ${falta}\\. No se cambió nada`));
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it("un formulario que llegó en blanco no borra las llaves que ya funcionaban", async () => {
    db.user.findUnique.mockResolvedValue({ epaycoPKey: encryptSecret(P_KEY) });
    expect((await post({ publicKey: "", pCustId: "", pKey: "" })).status).toBe(400);
    expect((await post({ publicKey: "", pCustId: "", pKey: "otra-llave" })).status).toBe(400);
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it("si la P_KEY guardada ya no se puede leer, hay que volver a ingresarla", async () => {
    const guardada = encryptSecret(P_KEY);
    vi.stubEnv("AUTH_SECRET", "otro-secreto-de-auth-completamente-distinto");
    db.user.findUnique.mockResolvedValue({ epaycoPKey: guardada });
    const r = await post({ publicKey: "pub", pCustId: "1", pKey: "" });
    expect(r.status).toBe(400);
    expect((await r.json()).error).toContain("la P_KEY");
  });

  it("desconectar deja de abrir pagos nuevos, pero conserva con qué abonar los que ya están en camino", async () => {
    const r = await post({ desconectar: true });
    expect(await r.json()).toEqual({ ok: true, configured: false });
    expect(db.user.update).toHaveBeenCalledWith({ where: { id: "u1" }, data: { epaycoPublicKey: null, epaycoPrivateKey: null }, select: { id: true } });
  });
});

describe("POST /api/pagos/config con la Private Key", () => {
  const completa = { publicKey: "pub", privateKey: `  ${PRIVADA} `, pCustId: "1", pKey: P_KEY };

  it("la comprueba con ePayco, la guarda cifrada y no la devuelve", async () => {
    const r = await post(completa);
    const texto = await r.text();
    expect(JSON.parse(texto)).toEqual({ ok: true, configured: true, comprobadas: true });
    expect(epayco.entrarAEpayco).toHaveBeenCalledWith({ publica: "pub", privada: PRIVADA });
    const { data } = db.user.update.mock.calls[0][0];
    expect(data.epaycoPrivateKey).toMatch(/^enc:v1:/);
    expect(decryptSecret(data.epaycoPrivateKey)).toBe(PRIVADA);
    expect(texto + log()).not.toContain(PRIVADA);
  });

  it("si ePayco no la reconoce no se guarda nada", async () => {
    epayco.entrarAEpayco.mockResolvedValue({ estado: "rechazadas" });
    const r = await post(completa);
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ code: "rechazadas", error: expect.stringContaining("No se cambió nada") });
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it("si ePayco no contesta se guarda y se avisa que quedó sin comprobar", async () => {
    epayco.entrarAEpayco.mockResolvedValue({ estado: "sin_respuesta" });
    expect(await (await post(completa)).json()).toMatchObject({ ok: true, comprobadas: false });
    expect(db.user.update).toHaveBeenCalledOnce();
  });

  it("cambiar solo el modo de pruebas conserva las llaves y no las vuelve a comprobar", async () => {
    db.user.findUnique.mockResolvedValue({ epaycoPublicKey: "pub", epaycoPKey: encryptSecret(P_KEY), epaycoPrivateKey: encryptSecret(PRIVADA) });
    expect((await post({ publicKey: "pub", pCustId: "1", pKey: "", privateKey: "", test: false })).status).toBe(200);
    expect(epayco.entrarAEpayco).not.toHaveBeenCalled();
    expect(db.user.update.mock.calls[0][0].data).toEqual({ epaycoPublicKey: "pub", epaycoPCustId: "1", epaycoTest: false });
  });
});
