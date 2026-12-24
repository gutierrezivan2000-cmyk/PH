/**
 * ¿Quién atiende esto? La persona escribe lo que necesita en un solo cuadro (Inicio, buscador) y aquí se elige el especialista.
 *
 * Es una función pura y local (sin IA ni red): responde mientras se escribe, no cuesta nada y siempre se puede corregir a mano. Suma
 * puntos por palabra o expresión del oficio; ante un empate o un texto sin pistas responde Themis, la más general.
 */
import type { AgentId } from "@/lib/agents";

type Pista = [RegExp, number];

/* Los textos se comparan sin tildes y en minúsculas. El peso alto es para lo que solo puede ser de un especialista. */
const PISTAS: Record<AgentId, Pista[]> = {
  themis: [
    [/\bley(es)?\b|\blegal(es)?\b|\bnorma(s|tiva)?\b|\barticulo\b|\bart\.?\b/, 2],
    [/\breglamento\b|\bclausula\b|\bmanual de convivencia\b/, 3],
    [/\bquorum\b|\bmayoria(s)?\b|\bcoeficiente(s)? de votacion\b|\bimpugna/, 4],
    [/\bsancion(es|ar)?\b|\bmulta(s|r)?\b|\bdebido proceso\b/, 3],
    [/\bpoder(es)?\b|\bdemanda\b|\btutela\b|\bjuridic|\babogado\b|\bcontrato\b/, 2],
    [/\basamblea(s)?\b|\bacta(s)?\b|\bconsejo\b|\brevisor fiscal\b|\bhabeas data\b/, 2],
    [/\bpuedo\b|\bse puede\b|\bes legal\b|\bobligator/, 1],
  ],
  chronos: [
    [/\bplazo(s)?\b|\bvenc(e|en|imiento|imientos|ida|idas)\b/, 4],
    [/\bcalendario\b|\bcronograma\b|\bagenda(r)?\b|\brecordatorio(s)?\b|\brecuerda(me)?\b/, 4],
    [/\bcuando\b|\bfecha(s)?\b|\bcuantos dias\b|\bcuanto tiempo\b|\bdias habiles\b|\bfestivo(s)?\b/, 3],
    [/\bproximo mes\b|\beste mes\b|\beste ano\b/, 1],
  ],
  metra: [
    [/\bpresupuesto(s)?\b|\bcartera\b|\bmora\b|\bmoroso(s)?\b|\brecaudo\b/, 3],
    [/\bcuota(s)?\b|\bexpensa(s)?\b|\bfondo de imprevistos\b|\binteres(es)?\b/, 3],
    [/\bfinanci|\bbalance\b|\bflujo de caja\b|\bcontab|\bimpuesto(s)?\b|\biva\b|\bretencion\b/, 4],
    [/\bproyec(cion|ta|tar)\b|\bcalcul(a|ar|o)\b|\bcuanto (deb|cuesta|cobr|sube|deberia)/, 2],
    [/\bdeb(e|en) (la|el|los|las|mas|dinero|plata)\b|\bquien(es)? deb/, 4],
  ],
  nomethes: [
    [/\bcompar(a|ar|ame|acion|ativo)\b|\bcotizacion(es)?\b|\bpropuesta(s)?\b/, 4],
    [/\bconviene\b|\bmejor opcion\b|\bque (es|seria) mejor\b|\bdecid(ir|e|o)\b|\bdecision(es)?\b|\balternativa(s)?\b/, 4],
    [/\bprioriz|\briesgo(s)?\b|\bpros\b|\bcontras\b|\bcambiar de (proveedor|empresa|administra)/, 3],
    [/\bconflicto(s)?\b|\bmediar\b/, 2],
  ],
  hermes: [
    [/\bredact(a|ar|ame)\b|\bescrib(e|ir|eme)\b/, 3],
    [/\bcomunicado(s)?\b|\bcircular(es)?\b|\baviso(s)?\b|\bboletin\b/, 4],
    // «Avísales a los residentes que…»: lo que se pide es el mensaje, no el tema del que trata.
    [/\bavis(a|ar|ale|ales|arle|arles)\b|\bcuentales\b|\binform(a|ar|ale|ales)\b (a |que)|\bd(ile|iles)\b/, 5],
    [/\bcarta(s)?\b|\bcorreo(s)?\b|\bmensaje(s)?\b|\bwhatsapp\b|\bconvocatoria\b/, 3],
    [/\brespond(e|er|ele|erle)\b|\brespuesta\b|\bcontest(a|ar)\b/, 3],
    [/\bpqrs?\b|\bqueja(s)?\b|\breclamo(s)?\b|\bpeticion(es)?\b/, 2],
  ],
  logistes: [
    [/\bmantenimiento(s)?\b|\bascensor(es)?\b|\bbomba(s)?\b|\bplanta electrica\b|\btanque(s)?\b|\bpiscina\b/, 4],
    [/\bproveedor(es)?\b|\bcontratista(s)?\b|\bvigilan(cia|te|tes)\b|\baseo\b|\bporteria\b|\bporter[oa]s?\b/, 3],
    [/\bsg-?sst\b|\bemergencia(s)?\b|\bincendio\b|\bextintor(es)?\b|\bcamaras?\b|\bseguro(s)?\b|\bpoliza(s)?\b/, 3],
    [/\binventario\b|\bzona(s)? comun(es)?\b|\bfachada\b|\bimpermeabiliz|\bhumedad(es)?\b|\bfuga(s)?\b|\bdano(s)?\b|\barregl/, 3],
  ],
};

export function normalizar(texto: string): string {
  return texto.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

const ORDEN: AgentId[] = ["themis", "chronos", "metra", "nomethes", "hermes", "logistes"];

/** El especialista para un pedido y si hay pistas suficientes (`seguro`) o es la elección por omisión. */
export function elegirAgente(texto: string): { agente: AgentId; seguro: boolean } {
  const t = normalizar(texto);
  let mejor: AgentId = "themis";
  let puntos = 0;
  for (const id of ORDEN) {
    const p = PISTAS[id].reduce((n, [re, peso]) => n + (re.test(t) ? peso : 0), 0);
    if (p > puntos) {
      mejor = id;
      puntos = p;
    }
  }
  return { agente: mejor, seguro: puntos >= 3 };
}
