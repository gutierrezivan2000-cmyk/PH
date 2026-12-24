import { describe, expect, it } from "vitest";
import { correoDeConvocatoria, instanteDeFormulario, textoDeSegundaConvocatoria, transicionDeAsamblea } from "./convocatoria";

const bogota = (fecha: string, hora = "12:00") => new Date(`${fecha}T${hora}:00-05:00`);
const ASAMBLEA = { type: "ordinaria", date: bogota("2027-03-18", "19:00"), modality: "presencial", location: "Salón social", agenda: ["Verificación del quórum", "Presupuesto"] };

describe("correoDeConvocatoria", () => {
  it("lleva fecha y hora de Bogotá aunque el instante ya sea el día siguiente en UTC, lugar y orden del día numerado", () => {
    const { asunto, contenido } = correoDeConvocatoria(ASAMBLEA);
    expect(asunto).toContain("Asamblea General Ordinaria");
    expect(asunto).toContain("18 de marzo de 2027");
    expect(asunto.length).toBeLessThanOrEqual(150);
    expect(contenido).toMatch(/Hora: 7:00/);
    expect(contenido).toContain("Lugar: Salón social");
    expect(contenido).toContain("1. Verificación del quórum\n2. Presupuesto");
  });

  it("deja la constancia de la segunda convocatoria con su fecha, sin festivos, y a salvo el reglamento (Art. 41)", () => {
    // Jueves 18 de marzo: el lunes 22 es San José → viernes 19, martes 23, miércoles 24.
    const t = textoDeSegundaConvocatoria(ASAMBLEA.date);
    expect(t).toContain("miércoles, 24 de marzo de 2027");
    expect(t).toContain("8:00 p. m.");
    expect(t).toContain("salvo que el reglamento disponga otra cosa");
    expect(correoDeConvocatoria(ASAMBLEA).contenido).toContain(t);
  });

  it("no promete votar ni registrarse en la plataforma", () => {
    for (const modality of ["presencial", "virtual", "mixta"]) {
      expect(correoDeConvocatoria({ ...ASAMBLEA, modality }).contenido).not.toMatch(/votar en línea|votación electrónica|SOPH/i);
    }
  });

  it("la extraordinaria advierte que solo se decide sobre su orden del día", () => {
    expect(correoDeConvocatoria({ ...ASAMBLEA, type: "extraordinaria" }).contenido).toMatch(/solo se podrá decidir/);
    expect(correoDeConvocatoria(ASAMBLEA).contenido).not.toMatch(/solo se podrá decidir/);
  });
});

describe("instanteDeFormulario", () => {
  it("la hora escrita es la de Colombia, esté donde esté el navegador", () => {
    expect(instanteDeFormulario("2027-03-18T19:00")!.toISOString()).toBe("2027-03-19T00:00:00.000Z");
    expect(instanteDeFormulario("")).toBeNull();
    expect(instanteDeFormulario("2027-13-40T99:00")).toBeNull();
  });
});

describe("transicionDeAsamblea", () => {
  const ahora = bogota("2027-03-01");
  const base = { status: "convocada", date: bogota("2027-03-18", "19:00"), convokedAt: null, actaReadyAt: null };
  const enviada = bogota("2027-02-20");

  it("la fecha del envío se guarda una sola vez: reenviar no la mueve", () => {
    expect(transicionDeAsamblea(base, "mark_convoked", ahora)).toEqual({ ok: true, cambios: { convokedAt: ahora } });
    expect(transicionDeAsamblea({ ...base, convokedAt: enviada }, "mark_convoked", ahora)).toEqual({ ok: true, cambios: null });
  });

  it("no hay acta de una asamblea que no se ha hecho; el mismo día sí", () => {
    expect(transicionDeAsamblea(base, "acta_ready", ahora)).toMatchObject({ ok: false });
    const mismoDia = bogota("2027-03-18", "22:00");
    expect(transicionDeAsamblea(base, "acta_ready", mismoDia)).toEqual({ ok: true, cambios: { actaReadyAt: mismoDia, status: "realizada" } });
  });

  it("una cancelada no se convoca ni recibe acta, y restaurar vuelve al estado que tenía", () => {
    const cancelada = { ...base, status: "cancelada" };
    expect(transicionDeAsamblea(cancelada, "mark_convoked", ahora)).toMatchObject({ ok: false });
    expect(transicionDeAsamblea(cancelada, "acta_ready", bogota("2027-04-01"))).toMatchObject({ ok: false });
    expect(transicionDeAsamblea(cancelada, "restore", ahora)).toEqual({ ok: true, cambios: { status: "convocada" } });
  });

  it("restaurar una que NO está cancelada no la devuelve de «realizada» a «convocada»", () => {
    expect(transicionDeAsamblea({ ...base, status: "realizada", actaReadyAt: enviada }, "restore", ahora)).toEqual({ ok: true, cambios: null });
  });

  it("con acta publicada no se cancela", () => {
    expect(transicionDeAsamblea({ ...base, status: "realizada", actaReadyAt: enviada }, "cancel", ahora)).toMatchObject({ ok: false });
  });
});
