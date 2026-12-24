import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const lote = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("resend", () => ({
  Resend: class {
    batch = lote;
    emails = { send: vi.fn() };
  },
}));

const params = (recipients: string[], extra = {}) => ({
  recipients, subject: "Corte de agua", contentHtml: "<p>Hola</p>", propertyName: "Los Pinos", senderName: "Admin", replyTo: "admin@x.co", ...extra,
});
const correos = (n: number) => Array.from({ length: n }, (_, i) => `u${i}@x.co`);
const bien = { data: { data: [] }, error: null };
const mal = (name: string, statusCode = 429) => ({ data: null, error: { name, message: name, statusCode } });

async function enviar(p: ReturnType<typeof params>) {
  const { sendAnnouncementEmails } = await import("./email");
  const promesa = sendAnnouncementEmails(p);
  await vi.runAllTimersAsync();
  return promesa;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("RESEND_API_KEY", "re_prueba");
  vi.spyOn(console, "error").mockImplementation(() => {});
  lote.send.mockReset().mockResolvedValue(bien);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("sendAnnouncementEmails: lotes", () => {
  it("250 destinatarios salen en 3 lotes, cada uno con su clave de idempotencia y sin que nadie vea a los demás", async () => {
    const r = await enviar(params(correos(250), { clave: "comunicado-an1" }));
    expect(r).toEqual({ sent: 250, failed: 0, fallidos: [] });
    expect(lote.send.mock.calls.map((c) => c[0].length)).toEqual([100, 100, 50]);
    expect(lote.send.mock.calls.map((c) => c[1].idempotencyKey)).toEqual(["comunicado-an1/0", "comunicado-an1/1", "comunicado-an1/2"]);
    expect(lote.send.mock.calls[0][0][0].to).toBe("u0@x.co");
  });

  it("un límite de ritmo se reintenta con la MISMA clave (el proveedor no lo repite) y no se pierde el lote", async () => {
    lote.send.mockResolvedValueOnce(mal("rate_limit_exceeded")).mockResolvedValueOnce(bien);
    const r = await enviar(params(correos(3), { clave: "c1" }));
    expect(r.sent).toBe(3);
    expect(lote.send.mock.calls.map((c) => c[1].idempotencyKey)).toEqual(["c1/0", "c1/0"]);
  });

  it("una red caída (el cliente lanza) también se reintenta", async () => {
    lote.send.mockRejectedValueOnce(new Error("ECONNRESET")).mockResolvedValueOnce(bien);
    expect((await enviar(params(correos(2)))).sent).toBe(2);
  });

  it("una dirección que el proveedor rechaza no tumba el lote: salen las demás y se dice cuál falló", async () => {
    lote.send
      .mockResolvedValueOnce(mal("validation_error", 422))
      .mockResolvedValueOnce({ data: { data: [{ id: "1" }], errors: [{ index: 1, message: "Invalid `to` field" }] }, error: null });
    const r = await enviar(params(["a@x.co", "raro@x.co", "c@x.co"]));
    expect(r).toEqual({ sent: 2, failed: 1, fallidos: ["raro@x.co"] });
    expect(lote.send.mock.calls[1][1].batchValidation).toBe("permissive");
  });

  it("lo que no se arregla reintentando (cuota del proveedor, llave inválida) no se repite", async () => {
    lote.send.mockResolvedValue(mal("daily_quota_exceeded"));
    const r = await enviar(params(correos(2)));
    expect(r).toMatchObject({ sent: 0, failed: 2 });
    expect(lote.send).toHaveBeenCalledTimes(1);
  });

  it("si un lote falla del todo, los demás siguen y los fallidos son solo los suyos", async () => {
    lote.send.mockImplementation(async (_m: unknown, o: { idempotencyKey: string }) => (o.idempotencyKey.endsWith("/1") ? mal("internal_server_error", 500) : bien));
    const r = await enviar(params(correos(210)));
    expect(r.sent).toBe(110);
    expect(r.fallidos[0]).toBe("u100@x.co");
    expect(r.fallidos).toHaveLength(100);
  });

  it("dice cómo dejar de recibirlo (pie y List-Unsubscribe hacia la administración) y escapa lo que escribe la gente", async () => {
    await enviar(params(["a@x.co"], { subject: "<b>Hola</b>" }));
    const m = lote.send.mock.calls[0][0][0];
    expect(m.headers["List-Unsubscribe"]).toMatch(/^<mailto:admin@x\.co\?subject=/);
    expect(m.html).toContain("pídele a la administración que lo retire");
    expect(m.html).toContain("&lt;b&gt;Hola&lt;/b&gt;");
  });
});
