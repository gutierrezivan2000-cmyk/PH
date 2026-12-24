import { describe, expect, it } from "vitest";
import {
  daysUntil,
  generateAutoItems,
  monthlyReportItem,
  parseFeatures,
  addBusinessDays,
  assemblyItems,
  evaluarAntelacion,
  fechaDeSegundaConvocatoria,
  terminosDeLaAsamblea,
} from "./compliance";

/** Un instante a esa hora de Bogotá. Las reglas usan el calendario de Bogotá, no el de la máquina que corre la prueba. */
const bogota = (fecha: string, hora = "12:00") => new Date(`${fecha}T${hora}:00-05:00`);

// Fixed reference date: 2026-07-18 (mid-July).
const TODAY = bogota("2026-07-18");

describe("daysUntil", () => {
  it("returns 0 for today", () => {
    expect(daysUntil("2026-07-18", TODAY)).toBe(0);
  });
  it("returns positive days for future dates", () => {
    expect(daysUntil("2026-07-25", TODAY)).toBe(7);
  });
  it("returns negative days for past dates", () => {
    expect(daysUntil("2026-07-10", TODAY)).toBe(-8);
  });
  it("ignores the time-of-day of the reference date", () => {
    // 11:59 p. m. en Bogotá ya es el 19 en UTC: sigue siendo el 18 para el administrador.
    expect(daysUntil("2026-07-19", bogota("2026-07-18", "23:59"))).toBe(1);
    expect(daysUntil("2026-07-19", bogota("2026-07-18", "00:01"))).toBe(1);
  });
});

describe("generateAutoItems — base obligations", () => {
  it("always includes asamblea (Mar 31) and presupuesto (Dec 15) in window", () => {
    const items = generateAutoItems({}, TODAY);
    const keys = items.map((i) => i.key);
    // July 2026: asamblea-2026 (Mar 31) is 109 days past → within 180-day window.
    expect(keys).toContain("asamblea-2026");
    expect(keys).toContain("presupuesto-2026");
    // asamblea-2027 (Mar 31 2027) is ~256 days ahead → within 365-day window.
    expect(keys).toContain("asamblea-2027");
    // 2025 items are more than 180 days past → excluded.
    expect(keys).not.toContain("asamblea-2025");
    expect(keys).not.toContain("presupuesto-2025");
  });

  it("emits no equipment items without features", () => {
    const items = generateAutoItems({}, TODAY);
    expect(items.some((i) => i.key.startsWith("ascensor"))).toBe(false);
    expect(items.some((i) => i.key.startsWith("piscina"))).toBe(false);
    expect(items.some((i) => i.key.startsWith("planta"))).toBe(false);
    expect(items.some((i) => i.key.startsWith("sgsst"))).toBe(false);
    expect(items.some((i) => i.key.startsWith("poliza"))).toBe(false);
  });

  it("handles null/undefined features", () => {
    expect(generateAutoItems(null, TODAY).length).toBeGreaterThan(0);
    expect(generateAutoItems(undefined, TODAY).length).toBeGreaterThan(0);
  });
});

describe("generateAutoItems — feature-driven obligations", () => {
  it("adds annual elevator certification when ascensor=true", () => {
    const items = generateAutoItems({ ascensor: true }, TODAY);
    const item = items.find((i) => i.key === "ascensor-2026");
    expect(item).toBeDefined();
    expect(item!.dueDate).toBe("2026-12-31");
    expect(item!.category).toBe("mantenimiento");
  });

  it("adds pool compliance when piscina=true", () => {
    const items = generateAutoItems({ piscina: true }, TODAY);
    expect(items.find((i) => i.key === "piscina-2026")).toBeDefined();
  });

  it("adds two semiannual power-plant items when plantaElectrica=true", () => {
    const items = generateAutoItems({ plantaElectrica: true }, TODAY);
    const s1 = items.find((i) => i.key === "planta-2026-s1");
    const s2 = items.find((i) => i.key === "planta-2026-s2");
    // s1 (Jun 30) is 18 days past → visible as overdue; s2 due Dec 31.
    expect(s1).toBeDefined();
    expect(s2).toBeDefined();
    expect(s1!.dueDate).toBe("2026-06-30");
    expect(s2!.dueDate).toBe("2026-12-31");
  });

  it("adds SG-SST self-assessment when empleadosDirectos=true", () => {
    const items = generateAutoItems({ empleadosDirectos: true }, TODAY);
    const item = items.find((i) => i.key === "sgsst-2026");
    expect(item).toBeDefined();
    expect(item!.category).toBe("sgsst");
  });

  it("generates yearly insurance renewal anchored to the expiry month/day", () => {
    const items = generateAutoItems({ polizaVence: "2026-09-15" }, TODAY);
    const item = items.find((i) => i.key === "poliza-2026");
    expect(item).toBeDefined();
    expect(item!.dueDate).toBe("2026-09-15");
    // Next year's renewal is within the 365-day window (Sep 2027 > Jul 2027 → out).
    // 2027-09-15 is 424 days away → excluded by the window.
    expect(items.find((i) => i.key === "poliza-2027")).toBeUndefined();
  });

  it("clamps the insurance day to short months (Jan 31 → Feb never overflows)", () => {
    // Anniversary Feb 29 in a non-leap year must clamp to Feb 28.
    const items = generateAutoItems({ polizaVence: "2024-02-29" }, bogota("2026-01-10"));
    const item = items.find((i) => i.key === "poliza-2026");
    expect(item).toBeDefined();
    expect(item!.dueDate).toBe("2026-02-28");
  });

  it("ignores malformed polizaVence values", () => {
    const items = generateAutoItems({ polizaVence: "no-es-fecha" }, TODAY);
    expect(items.some((i) => i.key.startsWith("poliza"))).toBe(false);
  });
});

describe("monthlyReportItem", () => {
  it("targets the current month with due date at month end", () => {
    const item = monthlyReportItem(TODAY);
    expect(item.key).toBe("informe-2026-7");
    expect(item.dueDate).toBe("2026-07-31");
    expect(item.category).toBe("informe");
  });

  it("handles February month-end", () => {
    const item = monthlyReportItem(bogota("2026-02-05"));
    expect(item.dueDate).toBe("2026-02-28");
  });

  it("la noche del último día del mes en Bogotá todavía es el informe de ese mes", () => {
    const item = monthlyReportItem(bogota("2026-07-31", "20:00")); // en UTC ya es 1 de agosto
    expect(item.key).toBe("informe-2026-7");
    expect(item.title).toContain("julio");
  });
});

describe("addBusinessDays", () => {
  it("salta fines de semana Y festivos: del viernes 17 de julio de 2026 al martes 21 (el lunes 20 es festivo)", () => {
    expect(addBusinessDays(bogota("2026-07-17"), 1).toISOString()).toBe("2026-07-22T04:59:59.999Z"); // fin del 21 en Bogotá
  });

  it("el día del vencimiento todavía no está vencido; al día siguiente sí", () => {
    const vence = addBusinessDays(bogota("2026-10-02", "21:00"), 15).getTime(); // radicada de noche
    expect(vence).toBe(bogota("2026-10-26").getTime() + (12 * 3600_000 - 1)); // 12 de octubre es festivo
    expect(vence < bogota("2026-10-26", "23:00").getTime()).toBe(false);
    expect(vence < bogota("2026-10-27", "00:01").getTime()).toBe(true);
  });
});

describe("terminosDeLaAsamblea", () => {
  it("20 días hábiles saltando Semana Santa y 2 meses de calendario", () => {
    // Miércoles 25 de marzo de 2026, 7 p. m.: no cuentan el 2 y 3 de abril.
    expect(terminosDeLaAsamblea(bogota("2026-03-25", "19:00"))).toEqual({
      reunion: "2026-03-25",
      acta: "2026-04-24",
      impugnacion: "2026-05-25",
    });
  });

  it("una asamblea de noche no se corre al día siguiente (7 p. m. en Bogotá ya es mañana en UTC)", () => {
    expect(terminosDeLaAsamblea(new Date("2026-03-26T00:00:00Z")).reunion).toBe("2026-03-25");
  });

  it("31 de diciembre + 2 meses es el último de febrero, no el 3 de marzo", () => {
    expect(terminosDeLaAsamblea(bogota("2026-12-31", "18:00")).impugnacion).toBe("2027-02-28");
  });
});

describe("fechaDeSegundaConvocatoria (Art. 41)", () => {
  it("es el tercer día hábil siguiente al de la reunión inicial", () => {
    expect(fechaDeSegundaConvocatoria("2027-03-10")).toBe("2027-03-15"); // miércoles → lunes
    expect(fechaDeSegundaConvocatoria("2027-03-18")).toBe("2027-03-24"); // jueves; el lunes 22 es San José
    expect(fechaDeSegundaConvocatoria("2027-03-24")).toBe("2027-03-31"); // Semana Santa
  });
});

describe("evaluarAntelacion (Art. 39)", () => {
  const nivel = (tipo: string, reunion: string, envio: string) => evaluarAntelacion(tipo, reunion, envio).nivel;
  it("ordinaria: menos de 15 no alcanza, 15 justos avisa y 16 cumple", () => {
    expect(nivel("ordinaria", "2027-03-20", "2027-03-06")).toBe("insuficiente"); // 14
    expect(nivel("ordinaria", "2027-03-20", "2027-03-05")).toBe("justa"); // 15
    expect(nivel("ordinaria", "2027-03-20", "2027-03-04")).toBe("cumple"); // 16
    expect(evaluarAntelacion("ordinaria", "2027-03-20", "2027-03-06").titulo).toBe("Convocas con 14 días de antelación.");
  });
  it("extraordinaria: no se inventa un mínimo legal que la ley no fija", () => {
    const r = evaluarAntelacion("extraordinaria", "2027-03-20", "2027-03-18");
    expect(r.nivel).toBe("sin_minimo");
    expect(r.texto).toMatch(/no fija un mínimo/);
    expect(r.texto).not.toMatch(/15 días/);
  });
  it("una fecha pasada se dice como tal", () => {
    expect(nivel("ordinaria", "2027-03-01", "2027-03-05")).toBe("pasada");
  });
});

describe("assemblyItems", () => {
  const base = {
    id: "asm1",
    type: "ordinaria",
    date: bogota("2026-03-25", "19:00"), // miércoles, 7 p. m. (en UTC ya es 26)
    status: "convocada",
    convokedAt: null as Date | null,
    actaReadyAt: null as Date | null,
  };

  it("antes de la reunión: solo la convocatoria, con un día de margen sobre los 15 de ley", () => {
    const items = assemblyItems(base, bogota("2026-03-01"));
    const keys = items.map((i) => i.key);
    expect(keys).toContain("asamblea-conv-asm1");
    expect(keys).not.toContain("asamblea-acta-asm1");
    const conv = items.find((i) => i.key === "asamblea-conv-asm1")!;
    expect(conv.dueDate).toBe("2026-03-09"); // 25 de marzo − 16
    expect(conv.autoDone).toBe(false);
  });

  it("convocatoria marks auto-done once convokedAt is set", () => {
    const items = assemblyItems(
      { ...base, convokedAt: bogota("2026-03-05") },
      bogota("2026-03-06")
    );
    expect(items.find((i) => i.key === "asamblea-conv-asm1")!.autoDone).toBe(true);
  });

  it("after the meeting: acta due in 20 business days + impugnación in 2 months", () => {
    const items = assemblyItems(base, bogota("2026-04-01"));
    const acta = items.find((i) => i.key === "asamblea-acta-asm1")!;
    const impug = items.find((i) => i.key === "asamblea-impug-asm1")!;
    expect(acta.dueDate).toBe("2026-04-24"); // 20 días hábiles, sin Jueves ni Viernes Santo
    expect(impug.dueDate).toBe("2026-05-25"); // 2 meses
    expect(acta.autoDone).toBe(false);
  });

  it("acta item auto-done when actaReadyAt is set", () => {
    const items = assemblyItems(
      { ...base, status: "realizada", actaReadyAt: bogota("2026-04-02") },
      bogota("2026-04-03")
    );
    expect(items.find((i) => i.key === "asamblea-acta-asm1")!.autoDone).toBe(true);
  });

  it("extraordinaria has no 15-day convocatoria item", () => {
    const items = assemblyItems(
      { ...base, type: "extraordinaria" },
      bogota("2026-03-01")
    );
    expect(items.some((i) => i.key.startsWith("asamblea-conv"))).toBe(false);
  });

  it("cancelled assemblies produce nothing", () => {
    expect(assemblyItems({ ...base, status: "cancelada" }, bogota("2026-03-01"))).toEqual([]);
  });
});

describe("parseFeatures", () => {
  it("returns empty profile for null/garbage input", () => {
    expect(parseFeatures(null)).toEqual({});
    expect(parseFeatures("x")).toEqual({});
    expect(parseFeatures([1, 2])).toEqual({});
    expect(parseFeatures("x").ascensor).toBeFalsy();
  });

  it("keeps only well-formed values", () => {
    const parsed = parseFeatures({
      ascensor: true,
      piscina: "yes", // not a boolean → false
      polizaVence: "2026-05-01",
    });
    expect(parsed.ascensor).toBe(true);
    expect(parsed.piscina).toBe(false);
    expect(parsed.polizaVence).toBe("2026-05-01");
  });

  it("rejects malformed dates", () => {
    expect(parseFeatures({ polizaVence: "01/05/2026" }).polizaVence).toBeNull();
  });
});
