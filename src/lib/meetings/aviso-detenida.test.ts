import { beforeEach, describe, expect, it, vi } from "vitest";

const { fake, enviar } = vi.hoisted(() => ({ fake: { db: null as unknown }, enviar: vi.fn() }));
vi.mock("@/lib/db", () => ({ get db() { return fake.db; } }));
vi.mock("resend", () => ({ Resend: class { emails = { send: (...a: unknown[]) => enviar(...a) }; } }));

import { fallar } from "./cola";
import { crearDbFalsa, type DbFalsa } from "./db-falsa";

const ID = "reunionprueba1";
let db: DbFalsa;

beforeEach(async () => {
  vi.stubEnv("RESEND_API_KEY", "re_prueba");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.co");
  vi.spyOn(console, "error").mockImplementation(() => {});
  enviar.mockReset().mockResolvedValue({ data: { id: "e" }, error: null });
  db = crearDbFalsa();
  fake.db = Object.assign(db, { user: { findFirst: async () => ({ email: "ana@x.co" }) } });
  await db.meeting.create({ data: { id: ID, userId: "u1", title: "Asamblea ordinaria", status: "procesando" } });
  for (const n of [1, 2]) {
    await db.meetingTask.create({ data: { id: `t${n}`, meetingId: ID, kind: "normalizar", key: `normalizar:${n}`, payload: {}, status: "en_curso", attempts: 1 } });
  }
});

const correos = () => enviar.mock.calls.map((c) => c[0] as { to: string; subject: string; html: string });

describe("una reunión que falla avisa por correo", () => {
  it("avisa a quien la grabó con el motivo, el enlace y qué hacer", async () => {
    await fallar("t1", "No pudimos leer el archivo.", { reintentable: false });
    expect(correos()).toHaveLength(1);
    const [m] = correos();
    expect(m.to).toBe("ana@x.co");
    expect(m.subject).toContain("Asamblea ordinaria");
    expect(m.html).toContain("No pudimos leer el archivo.");
    expect(m.html).toContain("Reintentar");
    expect(m.html).toContain(`https://app.co/dashboard/reuniones/${ID}`);
  });

  it("si fallan varias tareas de la misma reunión, sale un solo correo", async () => {
    await fallar("t1", "No pudimos leer el archivo.", { reintentable: false });
    await fallar("t2", "No pudimos leer el archivo.", { reintentable: false });
    expect(correos()).toHaveLength(1);
  });

  it("un fallo que se va a reintentar no avisa, y un correo que no sale no tumba la cola", async () => {
    expect(await fallar("t1", "red", { reintentable: true })).toBe("reintento");
    expect(correos()).toHaveLength(0);
    enviar.mockRejectedValue(new Error("proveedor caído"));
    expect(await fallar("t2", "No pudimos.", { reintentable: false })).toBe("fallida");
    expect((await db.meeting.findFirst({ where: { id: ID } }))?.status).toBe("error");
  });
});
