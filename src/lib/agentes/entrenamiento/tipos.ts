/**
 * El entrenamiento con el que llega cada agente, antes de que la persona le cuente nada. Tiene dos capas:
 *  - `nucleo`: criterio del oficio que va SIEMPRE en sus instrucciones (bloque cacheado): reglas firmes, errores que no debe
 *    cometer, cómo responde.
 *  - `guias`: biblioteca que el agente abre con la herramienta `consultar_guia` cuando el tema lo pide (paso a paso, plazos,
 *    modelos de texto, listas de verificación). En sus instrucciones solo va el índice.
 *
 * Regla de contenido: toda cifra, plazo o artículo de ley lleva su fuente en `fuentes` y se comprobó en la fecha `verificado`. Lo que
 * no se pudo comprobar no se escribe como un hecho: se le dice al agente que lo confirme con la persona o con la norma.
 * La pantalla del asistente muestra títulos, resúmenes y fuentes: el cliente ve con qué está preparado cada agente.
 */
import type { AgentId } from "@/lib/agents";

export type Fuente = {
  /** Como se cita: «Ley 675 de 2001, art. 45». */
  norma: string;
  /** Página donde se comprobó (preferir suin-juriscol, funcionpublica, secretariasenado, superfinanciera, dian, mintrabajo). */
  url: string;
};

export type Guia = {
  /** Identificador corto en minúsculas y con guiones, único dentro del agente: «quorum-y-mayorias». */
  id: string;
  /** Título para la persona: «Quórum y mayorías». */
  titulo: string;
  /** Una frase (máx. 120 caracteres): qué resuelve. La leen la persona y el agente en el índice. */
  resumen: string;
  /** Markdown, entre 200 y 700 palabras. Práctico: pasos, tabla, modelo de texto o lista de verificación. */
  contenido: string;
  fuentes: Fuente[];
};

export type Entrenamiento = {
  agente: AgentId;
  /** Una frase: el trabajo que se le encarga. */
  mision: string;
  /** Markdown, entre 450 y 900 palabras. */
  nucleo: string;
  /** Entre 6 y 9 guías. */
  guias: Guia[];
  /** A qué compañero mandar lo que no es suyo. */
  deriva: { a: AgentId; cuando: string }[];
  /** Fecha en que se comprobaron las normas (AAAA-MM-DD). */
  verificado: string;
};
