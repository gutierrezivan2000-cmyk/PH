import { describe, expect, it } from "vitest";
import { AGENTS, AGENT_IDS } from "@/lib/agents";
import { ENTRENAMIENTOS, buscarGuia, instruccionesDe, leerGuia } from ".";

describe("entrenamiento precargado de los seis agentes", () => {
  it.each(AGENT_IDS)("%s llega con criterio, guías completas y fuentes", (id) => {
    const e = ENTRENAMIENTOS[id];
    expect(e.agente).toBe(id);
    expect(e.verificado).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(e.nucleo.length).toBeGreaterThan(2000);
    expect(e.guias.length).toBeGreaterThanOrEqual(6);
    expect(new Set(e.guias.map((g) => g.id)).size).toBe(e.guias.length);
    for (const g of e.guias) {
      expect(g.id, g.id).toMatch(/^[a-z0-9-]+$/);
      expect(g.resumen.length, g.id).toBeLessThanOrEqual(130);
      expect(g.contenido.length, g.id).toBeGreaterThan(900);
      expect(g.fuentes.length, g.id).toBeGreaterThan(0);
      for (const f of g.fuentes) expect(() => new URL(f.url), f.norma).not.toThrow();
    }
    for (const d of e.deriva) expect(d.a).not.toBe(id);
  });

  it("las instrucciones traen el índice propio, el de los compañeros y las cifras, y caben en el presupuesto", () => {
    for (const id of AGENT_IDS) {
      const t = instruccionesDe(id);
      expect(t).toContain(`Eres ${AGENTS[id].name}`);
      for (const g of ENTRENAMIENTOS[id].guias) expect(t).toContain(`- ${g.id}:`);
      expect(t).toContain("Cifras vigentes");
      expect(t.length, id).toBeLessThan(18_000); // ≈ 5.000 tokens, en el bloque con caché
    }
  });

  it("abre una guía propia, la de un compañero, y explica qué hay si no existe", () => {
    const propia = ENTRENAMIENTOS.themis.guias[0];
    expect(buscarGuia("themis", propia.id)?.guia).toBe(propia);
    expect(buscarGuia("hermes", `themis/${propia.id}`)?.agente).toBe("themis");
    expect(buscarGuia("themis", "nadie/x")).toBeNull();
    expect(leerGuia("themis", { guia: propia.id }).texto).toContain("Fuentes");
    expect(leerGuia("themis", { guia: "no-existe" })).toMatchObject({ esError: true });
    expect(leerGuia("themis", {}).esError).toBe(true);
  });

  /* Errores que la app ya tuvo: estas frases no pueden volver a aparecer en ninguna guía. */
  it("no repite los errores legales conocidos", () => {
    for (const id of AGENT_IDS) {
      const todo = [ENTRENAMIENTOS[id].nucleo, ...ENTRENAMIENTOS[id].guias.map((g) => g.contenido)].join("\n");
      expect(todo, id).not.toMatch(/acta[^.\n]{0,60}(en|m[aá]ximo) 20 d[ií]as calendario/i);
      expect(todo, id).not.toMatch(/qu[oó]rum[^.\n]{0,40}\(art\.? 39\)/i);
      expect(todo, id).not.toMatch(/Ley 2050 de 2020/);
    }
  });
});
