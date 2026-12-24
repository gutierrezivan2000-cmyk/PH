import { describe, expect, it } from "vitest";
import {
  diasEntre,
  diasHabilesEntre,
  domingoDePascua,
  esDiaHabil,
  esFestivo,
  fechaEnBogota,
  festivosDeColombia,
  sumarDias,
  sumarDiasHabiles,
  sumarMeses,
} from "./dias-habiles";

const fechas = (anio: number) => festivosDeColombia(anio).map((f) => f.fecha);

describe("festivos de Colombia", () => {
  it("Pascua: fechas conocidas", () => {
    expect([2024, 2025, 2026, 2027, 2028, 2030].map(domingoDePascua)).toEqual([
      "2024-03-31", "2025-04-20", "2026-04-05", "2027-03-28", "2028-04-16", "2030-04-21",
    ]);
  });

  it("2026: los 18 de siempre más el nuevo del 9 de julio (Ley 2578 de 2026), que ese año se corrió al lunes 13", () => {
    expect(fechas(2026)).toEqual([
      "2026-01-01", "2026-01-12", "2026-03-23", "2026-04-02", "2026-04-03", "2026-05-01", "2026-05-18", "2026-06-08",
      "2026-06-15", "2026-06-29", "2026-07-13", "2026-07-20", "2026-08-07", "2026-08-17", "2026-10-12", "2026-11-02",
      "2026-11-16", "2026-12-08", "2026-12-25",
    ]);
  });

  it("2027: 19 festivos; los fijos que caen en sábado (1 de mayo, 7 de agosto, 25 de diciembre) no se corren", () => {
    expect(fechas(2027)).toEqual([
      "2027-01-01", "2027-01-11", "2027-03-22", "2027-03-25", "2027-03-26", "2027-05-01", "2027-05-10", "2027-05-31",
      "2027-06-07", "2027-07-05", "2027-07-12", "2027-07-20", "2027-08-07", "2027-08-16", "2027-10-18", "2027-11-01",
      "2027-11-15", "2027-12-08", "2027-12-25",
    ]);
  });

  it("antes de 2026 el 9 de julio no era festivo (y siguen siendo 18)", () => {
    expect(fechas(2025)).toHaveLength(18);
    expect(fechas(2025).some((f) => f.startsWith("2025-07-1"))).toBe(false);
  });

  it("los de Ley Emiliani siempre son lunes", () => {
    const corridos = ["Reyes Magos", "San José", "Ascensión del Señor", "Corpus Christi", "Sagrado Corazón", "San Pedro y San Pablo",
      "Virgen de Chiquinquirá", "Asunción de la Virgen", "Día de la Raza", "Todos los Santos", "Independencia de Cartagena"];
    for (let anio = 2026; anio <= 2040; anio++) {
      for (const f of festivosDeColombia(anio).filter((x) => corridos.includes(x.nombre))) {
        expect(new Date(`${f.fecha}T12:00:00Z`).getUTCDay(), `${f.nombre} ${anio}`).toBe(1);
      }
    }
  });
});

describe("días hábiles", () => {
  it("ni sábados, ni domingos, ni festivos", () => {
    expect(esDiaHabil("2026-07-17")).toBe(true); // viernes
    expect(esDiaHabil("2026-07-18")).toBe(false);
    expect(esDiaHabil("2026-07-19")).toBe(false);
    expect(esFestivo("2026-07-20")).toBe(true);
    expect(esDiaHabil("2026-07-20")).toBe(false);
    expect(esDiaHabil("2026-07-21")).toBe(true);
  });

  it("no cuenta el día de partida y salta la Semana Santa", () => {
    // Miércoles 1 de abril de 2026: jueves y viernes santos no cuentan → lunes 6.
    expect(sumarDiasHabiles("2026-04-01", 1)).toBe("2026-04-06");
    expect(sumarDiasHabiles("2027-03-24", 1)).toBe("2027-03-29");
  });

  it("15 días hábiles cruzando el fin de año", () => {
    // Lunes 14 de diciembre de 2026: no cuentan el 25 de diciembre, el 1 de enero ni los fines de semana.
    expect(sumarDiasHabiles("2026-12-14", 15)).toBe("2027-01-06");
  });

  it("15 días hábiles en julio de 2026 saltan los DOS lunes festivos (13 y 20)", () => {
    expect(sumarDiasHabiles("2026-07-06", 15)).toBe("2026-07-29");
  });

  it("radicar en sábado o en domingo da el mismo vencimiento que el viernes anterior", () => {
    const viernes = sumarDiasHabiles("2026-10-02", 15);
    expect(sumarDiasHabiles("2026-10-03", 15)).toBe(viernes);
    expect(sumarDiasHabiles("2026-10-04", 15)).toBe(viernes);
  });

  it("diasHabilesEntre es la vuelta de sumarDiasHabiles y es negativo cuando ya pasó", () => {
    for (const d of ["2026-03-30", "2026-07-01", "2026-12-18", "2027-03-19"]) {
      expect(diasHabilesEntre(d, sumarDiasHabiles(d, 15))).toBe(15);
    }
    expect(diasHabilesEntre("2026-07-17", "2026-07-17")).toBe(0);
    expect(diasHabilesEntre("2026-07-22", "2026-07-17")).toBe(-2); // martes 21 y miércoles 22 (el lunes 20 es festivo)
  });
});

describe("fechas de calendario", () => {
  it("la fecha es la de Bogotá: 7 p. m. allá ya es el día siguiente en UTC", () => {
    expect(fechaEnBogota(new Date("2026-03-26T00:00:00Z"))).toBe("2026-03-25");
    expect(fechaEnBogota(new Date("2026-03-26T04:59:59Z"))).toBe("2026-03-25");
    expect(fechaEnBogota(new Date("2026-03-26T05:00:00Z"))).toBe("2026-03-26");
  });

  it("sumarMeses cae en el último día cuando el mes de llegada es más corto", () => {
    expect(sumarMeses("2026-12-31", 2)).toBe("2027-02-28");
    expect(sumarMeses("2027-12-31", 2)).toBe("2028-02-29");
    expect(sumarMeses("2026-03-25", 2)).toBe("2026-05-25");
    expect(sumarMeses("2026-11-30", 2)).toBe("2027-01-30");
  });

  it("sumarDias y diasEntre", () => {
    expect(sumarDias("2026-03-25", -16)).toBe("2026-03-09");
    expect(diasEntre("2026-03-09", "2026-03-25")).toBe(16);
    expect(diasEntre("2026-03-25", "2026-03-09")).toBe(-16);
  });

  it("una fecha mal escrita no pasa callada", () => {
    expect(() => sumarDias("2026/03/25", 1)).toThrow(/inválida/);
  });
});
