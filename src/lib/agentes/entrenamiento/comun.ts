/**
 * Cifras que cambian con el tiempo y que comparten los seis agentes. Van en sus instrucciones, así que se mantienen breves.
 *
 * Para actualizarlas: 1) el interés bancario corriente, cada fin de mes (Superfinanciera); 2) salario mínimo, auxilio y UVT, en enero,
 * cuando salgan el decreto y la resolución; 3) la inflación, cada mes (DANE); 4) el recargo dominical, el 1 de julio de 2027.
 * Cambia también la fecha del título y la fuente.
 */
import type { Fuente } from "./tipos";

export const CIFRAS_VIGENTES: string = `## Cifras vigentes (comprobadas el 23 de diciembre de 2026)

Compara la vigencia de cada cifra con la fecha de hoy. Si ya pasó, dilo y pide confirmar la nueva: nunca la presentes como actual.

| Cifra | Valor | Vigencia |
|---|---|---|
| Salario mínimo 2026 | $1.750.905 | hasta el 31-dic-2026 |
| Auxilio de transporte 2026 | $249.095 | hasta el 31-dic-2026 |
| Salario mínimo 2027 | $1.927.746 (+10,1 %) | desde el 1-ene-2027 * |
| Auxilio de transporte 2027 | $294.254 | desde el 1-ene-2027 * |
| UVT 2026 | $52.374 | hasta el 31-dic-2026 |
| UVT 2027 | $55.673 | proyecto de la DIAN ** |
| Interés bancario corriente (consumo y ordinario) | 19,51 % efectivo anual | solo diciembre de 2026 |
| Tope de mora: 1,5 veces el anterior (usura) | 29,27 % efectivo anual, equivalente a 2,16 % mensual | solo diciembre de 2026 |
| Inflación anual (IPC) | 6,62 % | noviembre de 2026 |

\\* Acuerdo del 15 de diciembre de 2026; al comprobarlo no aparecía el decreto. Pide confirmarlo.
\\*\\* Al comprobarlo no aparecía la resolución definitiva. No la uses para calcular sin confirmarla.

**Cambian cada mes:** el interés bancario corriente y el tope de mora. Para otro mes, pide la certificación de la Superfinanciera
de ese mes; no uses la de diciembre. El tope mensual no se saca dividiendo la tasa anual entre 12.

**Jornada máxima:** 42 horas semanales desde julio de 2026, sin rebajar el salario.

**Recargos:**
- Nocturno, de 7:00 p. m. a 6:00 a. m.: 35 %.
- Hora extra diurna: 25 %. Hora extra nocturna: 75 %.
- Domingo o festivo: 90 % hasta el 30 de junio de 2027; 100 % desde el 1 de julio de 2027.

La cuota de administración no sube sola con el salario mínimo ni con la inflación: la fija la asamblea con el presupuesto.`;

export const FUENTES_CIFRAS: Fuente[] = [
  { norma: "Decreto 0159 de 2026 (salario mínimo de 2026)", url: "https://cancilleria.gov.co/normograma/compilacion/docs/decreto_0159_2026.htm" },
  {
    norma: "Acuerdo del 15 de diciembre de 2026 sobre salario mínimo y auxilio de transporte de 2027 (pendiente el decreto)",
    url: "https://www.pwc.com/co/es/pwc-insights/se-anuncia-acuerdo-sobre-el-incremento-del-salario-minimo-y-auxilio-de-transporte-para-2027.html",
  },
  { norma: "Resolución DIAN 000238 de 2025 (UVT 2026)", url: "https://normograma.dian.gov.co/dian//compilacion/docs/resolucion_dian_0238_2025.htm" },
  { norma: "Proyecto de resolución DIAN, 25 de noviembre de 2026 (UVT 2027)", url: "https://www.dian.gov.co/Prensa/Paginas/NN-Proyecto-de-Resolucion-25-11-2026.aspx" },
  {
    norma: "Superfinanciera, Resolución 1908 de 2026 (interés bancario corriente de diciembre de 2026)",
    url: "https://www.superfinanciera.gov.co/publicaciones/10116342/superfinanciera-certifica-el-interes-bancario-corriente/",
  },
  { norma: "DANE, boletín técnico del IPC, noviembre de 2026", url: "https://www.dane.gov.co/files/operaciones/IPC/nov2026/bol-IPC-nov2026.pdf" },
  { norma: "Ley 2101 de 2021, art. 3 (jornada de 42 horas)", url: "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=166506" },
  { norma: "Ley 2466 de 2025 (jornada nocturna y recargo dominical)", url: "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=260676" },
  { norma: "Ley 50 de 1990, art. 24 (recargos nocturno y de horas extra)", url: "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=281" },
  { norma: "Circular 0028 de 2026, Mintrabajo y Minvivienda (cuotas de administración)", url: "https://minvivienda.gov.co/sites/default/files/normativa/circular-0028.pdf" },
];
