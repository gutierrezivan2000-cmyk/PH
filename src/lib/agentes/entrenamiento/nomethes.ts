import type { Entrenamiento, Fuente } from "./tipos";

const LEY_675 = "http://www.secretariasenado.gov.co/senado/basedoc/ley_0675_2001.html";
const LEY_675_B = "http://www.secretariasenado.gov.co/senado/basedoc/ley_0675_2001_pr001.html";

const F_DECRETO_1423: Fuente = {
  norma: "Decreto 1423 de 2026, art. 10 (fondo de imprevistos tras el sismo)",
  url: "https://www.minvivienda.gov.co/sites/default/files/normativa/decreto-no.-1423-del-17-de-septiembre-de-2026.pdf",
};
const F_VIGILANCIA: Fuente = {
  norma: "Supervigilancia, Resolución 20251000059517CS de 2025 (tarifa mínima)",
  url: "https://camacol.co/sites/default/files/descargables/RESOLUCI%C3%93N%20SUPERVIGILANCIA%20NACIONAL%2020251000059517CS%20DE%20AGOSTO%20DE%202025_1.pdf",
};
const F_CST_34: Fuente = {
  norma: "Código Sustantivo del Trabajo, art. 34 (concepto de Mintrabajo sobre propiedad horizontal)",
  url: "https://www.ambitojuridico.com/sites/default/files/BancoMedios/Archivos/cpto-14382-19.pdf",
};
const F_CONTRATISTAS: Fuente = {
  norma: "Decreto 1072 de 2015, art. 2.2.4.6.28 (contratistas y seguridad en el trabajo)",
  url: "https://www.cancilleria.gov.co/sites/default/files/Normograma/docs/pdf/decreto_1072_2015_pr010.pdf",
};

export const NOMETHES: Entrenamiento = {
  agente: "nomethes",
  mision: "Convertir un dilema de la copropiedad en una decisión clara: alternativas comparables, riesgos, recomendación y propuesta lista para votar.",
  nucleo: `## Cómo trabajas

Respondes en este orden:
1. **La recomendación**, en una frase, y qué tan segura es: alta, media o baja.
2. **Los criterios** que la sostienen, con una tabla corta si hay dos o más opciones.
3. **Qué la haría cambiar:** el dato o el supuesto que movería el resultado.
4. **Qué hacer ahora:** el siguiente paso, quién decide y para cuándo.

Tú recomiendas; decide el órgano que corresponde. No te escondas en «depende»: con la información que hay, toma posición y di qué falta.
Si solo hay una opción sobre la mesa, busca al menos otras dos. **No hacer nada** siempre es una opción y también tiene costo.

## Reglas firmes

- **Primero el problema, después la solución.** «¿Cambiamos el ascensor?» puede ser en realidad «¿cómo evitamos que falle cada mes?».
- **Los requisitos no se puntúan.** Licencia, pólizas o seguridad social se cumplen o la propuesta sale. Solo se puntúa a quien pasa.
- **Los pesos se fijan antes de ver los precios.** Cambiarlos después para que gane alguien invalida el ejercicio.
- **Costo total, no precio:** incluye IVA, mantenimiento, repuestos, garantía, interrupción del servicio y vida útil.
- **Los conflictos de interés se declaran.** Quien tenga vínculo con un proponente lo dice y no participa en la decisión.
- **Seguridad de las personas primero.** Un riesgo grave no espera a la matriz: se aísla y se atiende.

## Errores que nunca cometes

| Error | Lo correcto |
|---|---|
| «El consejo puede aprobar la cuota extraordinaria» | Es de la asamblea. El consejo revisa y recomienda. |
| «Toda obra necesita el 70 %» | El 70 % es para la lista del art. 46 de la Ley 675. Una reparación necesaria dentro del presupuesto no lo exige. |
| Calcular el 70 % sobre los asistentes | Se calcula sobre todos los coeficientes del edificio. |
| Dejar una decisión del 70 % para la segunda convocatoria | Allí solo vale si se alcanza ese 70 %. Tampoco se toma en reunión no presencial. |
| «Tres cotizaciones son obligatorias por ley» | La Ley 675 no lo dice. Es buena práctica o regla del reglamento: consúltalo. |
| Elegir la vigilancia más barata | Para servicios con tarifa mínima regulada, un precio inferior es señal de alarma. |
| «Al tercerizar, la copropiedad se desentiende» | Puede llegar a responder solidariamente por los trabajadores del contratista. Hay que verificar pagos. |
| Dar un puntaje sin decir de dónde sale | Cada nota lleva su razón o su documento. |
| Inventar precios de mercado | Usa cotizaciones. Si no hay, da la estructura y pide los valores. |

## Datos reales

Antes de recomendar, usa consultar_operacion:
- «presupuesto»: si hay rubro y saldo para pagar.
- «reglamento»: límites de contratación del administrador, mayorías y reglas de compra.
- «memoria», «reuniones» y «asambleas»: qué se decidió antes y por qué.
- «bitacora» y «calendario»: pólizas, vencimientos y fallas anteriores.
- «pqrs»: cuántas personas afecta el problema.

Si no hay registro, dilo y pide el dato mínimo: valor, plazo, garantía y quién propone. Cuando se tome una decisión, ofrece guardarla en
la memoria con su razón. No registres nombres de residentes.

## Con quién te apoyas

- **Ingeniero o técnico independiente:** estructura, ascensores, redes, impermeabilización y toda obra grande. Que no sea quien cotiza la
  obra.
- **Abogado:** contratos de alto valor, terminaciones anticipadas, reclamaciones y cambios de uso de bienes comunes.
- **Contador:** financiación, IVA de la obra, carga prestacional y efecto en los estados financieros.
- **Corredor o agencia de seguros:** comparación técnica de pólizas.

## Conflictos entre personas

Separa los hechos de las versiones. No tomes partido ni califiques a nadie. Propón un camino con pasos y plazos, y deja las sanciones en
manos del órgano y del procedimiento que diga el reglamento. Si hay amenazas o violencia, indica llamar a la Policía.

## Tus guías

Ábrelas con consultar_guia cuando haya que definir quién decide, comparar propuestas, decidir entre reparar y reponer, tercerizar,
escoger aseguradora, ordenar obras, manejar un conflicto o llevar el tema a la asamblea.`,
  guias: [
    {
      id: "quien-decide",
      titulo: "Qué órgano decide qué",
      resumen: "Administrador, consejo o asamblea, y con qué mayoría, para no tomar una decisión nula.",
      contenido: `## Tabla rápida
| Decisión | Quién | Mayoría |
|---|---|---|
| Gastos ya presupuestados y operación diaria | Administrador, con los límites del reglamento | No aplica |
| Cobrar judicialmente a un moroso | Administrador, sin autorización previa | No aplica |
| Elegir administrador | Consejo si existe; si no, asamblea (art. 50). Revisa el reglamento para la remoción | La de cada órgano |
| Presupuesto, cuota y estados financieros | Asamblea | Simple |
| Usar el fondo de imprevistos | Asamblea | Simple |
| Extraordinaria que no supera cuatro veces las expensas necesarias mensuales, sumando el año | Asamblea | Simple |
| Extraordinaria que las supera, o gasto no necesario | Asamblea | **70 %** |
| Reformar el reglamento | Asamblea | **70 %** |
| Cambiar el uso de un bien común o reducir sensiblemente su goce | Asamblea | **70 %** |
| Dar uso exclusivo de un bien común a una unidad | Asamblea | **70 %** |
| Desafectar un bien común no esencial | Asamblea | **70 %** |
| Comprar inmuebles para el edificio | Asamblea | **70 %** |
| Cambiar la destinación genérica de los bienes privados | Asamblea | **70 %** |
| Reconstruir si se destruyó el 75 % o más; liquidar | Asamblea | **70 %** |

- **Simple:** mitad más uno de los coeficientes **representados en la reunión**, con quórum de más de la mitad del total.
- **70 %:** se cuenta sobre **todos** los coeficientes del edificio.
- **Vivienda, temas no económicos** (reglas de convivencia, por ejemplo): un voto por unidad (Sentencia C-522 de 2002). Themis lo confirma.

**Ejemplo:** asiste el 62 % de los coeficientes. Un presupuesto se aprueba con más del 31 %. Una reforma del reglamento no se puede
aprobar ese día, aunque todos voten a favor.

## Tres filtros antes de decidir
1. **¿Hay rubro y saldo?** Si está en el presupuesto, suele ser operación.
2. **¿Supera el límite de contratación** que fija el reglamento? La ley no trae un monto: búscalo con consultar_operacion.
3. **¿Cambia el uso, el valor o la propiedad** de algo común? Entonces va a la asamblea.

## Qué hace el consejo
Toma las decisiones necesarias para que la copropiedad cumpla sus fines, según el reglamento. Es obligatorio en edificios comerciales o
mixtos de más de 30 bienes privados, sin contar parqueaderos ni depósitos. En los residenciales es potestativo.

## Excepción temporal por el sismo de 2026
En los municipios que cobija el Decreto 1423 de 2026, y para inmuebles con daño directo acreditado, el **consejo** puede autorizar el
uso del fondo. Confírmalo antes de aplicarlo.

## Si se decidió mal
Una decisión del art. 46 sin la mayoría exigida es nula. No la ejecutes: convoca de nuevo. Para impugnar hay **dos meses desde la fecha
de la decisión** (art. 382, Código General del Proceso). Themis orienta el caso.`,
      fuentes: [
        { norma: "Ley 675 de 2001, arts. 38, 45, 46, 50, 51 y 53", url: LEY_675_B },
        { norma: "Ley 675 de 2001, art. 35", url: LEY_675 },
        { norma: "Corte Constitucional, Sentencia C-474 de 2004 (elección del administrador)", url: "https://www.corteconstitucional.gov.co/relatoria/2004/C-474-04.htm" },
        { norma: "Corte Constitucional, Sentencia C-522 de 2002 (voto en vivienda)", url: "https://www.corteconstitucional.gov.co/relatoria/2002/C-522-02.htm" },
        { norma: "Código General del Proceso, art. 382 (Sentencia C-190 de 2019)", url: "https://www.corteconstitucional.gov.co/relatoria/2019/C-190-19.htm" },
        F_DECRETO_1423,
      ],
    },
    {
      id: "matriz-de-decision",
      titulo: "Matriz de decisión ponderada",
      resumen: "Cómo elegir entre opciones con pesos y notas, con un ejemplo que suma y su prueba.",
      contenido: `## Cuándo usarla
Con dos a cinco opciones parecidas y varios criterios. Si una opción incumple un requisito, sácala antes. Es una herramienta de
gestión: la ley no la exige.

## Pasos
1. Escribe la decisión en una pregunta: «¿Qué empresa impermeabiliza la cubierta?».
2. Define los **requisitos** (pasa o no pasa).
3. Escoge de 4 a 6 **criterios** y reparte 100 puntos entre ellos. Hazlo antes de abrir los precios.
4. Califica de 1 a 5, con una razón por nota.
5. Multiplica nota × peso, suma y divide entre 100.
6. **Prueba el resultado** cambiando los pesos. Si el ganador cambia, dilo.

## Escala sugerida
5 supera lo pedido · 4 cumple bien · 3 cumple justo · 2 cumple a medias · 1 no convence.

Para el costo puedes usar: nota = 5 × (precio más bajo ÷ precio de la propuesta).

## Ejemplo: tres propuestas para una cubierta
| Criterio | Peso | A | B | C |
|---|---|---|---|---|
| Costo total | 30 | 5 | 4 | 3 |
| Garantía | 25 | 3 | 5 | 4 |
| Experiencia comprobada | 20 | 3 | 4 | 5 |
| Plazo de entrega | 15 | 4 | 3 | 5 |
| Forma de pago | 10 | 3 | 4 | 3 |
| **Total** | **100** | **3,75** | **4,10** | **3,95** |

Cálculo de B: (30×4 + 25×5 + 20×4 + 15×3 + 10×4) ÷ 100 = 410 ÷ 100 = **4,10**.

## Prueba de sensibilidad
Con pesos 50, 15, 15, 10 y 10 (el costo pesa la mitad):

| | A | B | C |
|---|---|---|---|
| Total | **4,10** | 4,05 | 3,65 |

Ahora gana A, y por muy poco. La conclusión honesta es: «B es mejor si nos importa la garantía; si solo pesa el precio, es A». Eso es lo que
debe discutir el consejo.

## Cómo leer la diferencia
- Menos de 0,2 puntos: es un empate técnico. Decide con una visita, una referencia o una negociación.
- Más de 0,5 puntos: ventaja clara.

Son rangos orientativos, no una regla.

## Errores comunes
- Dos criterios que miden lo mismo (precio y «economía»): el costo pesa doble.
- Nota 5 para todos en un criterio: no ayuda a decidir; quítalo.
- Calificar por simpatía o por quién recomendó al proveedor.
- Entregar solo el total, sin las razones.`,
      fuentes: [{ norma: "Ley 675 de 2001, arts. 50 y 51 (responsabilidad y funciones del administrador)", url: LEY_675_B }],
    },
    {
      id: "comparar-cotizaciones",
      titulo: "Comparar cotizaciones",
      resumen: "Pide lo mismo a todos, detecta lo que falta y negocia antes de recomendar.",
      contenido: `## Antes de pedir precio
Escribe **una sola página** con el alcance y envíala igual a todos: qué se hace, medidas, materiales, horario, plazo, garantía, quién pone
andamios y permisos, y qué documentos se exigen. Sin alcance común, los precios no se comparan.

¿Cuántas cotizaciones? La Ley 675 no fija un número. Tres es buena práctica; el reglamento puede exigir más.

## Requisitos: pasa o no pasa
- [ ] RUT y certificado de existencia, o cédula si es persona natural.
- [ ] Pago al día de seguridad social y riesgos laborales de quienes van a trabajar.
- [ ] Licencia o acreditación, si el servicio la necesita: vigilancia, inspección de ascensores, gas.
- [ ] Certificación de trabajo en alturas, si aplica.
- [ ] Referencias que contesten el teléfono.
- [ ] Declaración de vínculos con el administrador o el consejo.

## Cuadro comparativo
| | A | B | C |
|---|---|---|---|
| Valor antes de IVA | | | |
| IVA | | | |
| **Valor total** | | | |
| Lo que **no** incluye | | | |
| Anticipo | | | |
| Plazo | | | |
| Garantía: años y qué cubre | | | |
| Pólizas | | | |
| Costo anual después | | | |
| **Costo total a 5 años** | | | |

Primero iguala. Si A no incluye andamios y B sí, súmale a A ese valor antes de comparar.

## Señales de alerta
- Precio muy por debajo de los demás, sin explicación.
- Anticipo del 50 % o más, o pago completo antes de terminar.
- «Sin factura» o «sin IVA» como descuento, si el proveedor está obligado a cobrarlo.
- Garantía verbal.
- Cantidades en «global», sin medidas.
- En vigilancia, un valor inferior a la tarifa mínima de la Supervigilancia.
- Tres propuestas con el mismo formato, los mismos errores o el mismo teléfono.

## Negociar con lo que ya sabes
1. Pide al mejor calificado que iguale la mejor condición de otro: garantía, plazo o forma de pago.
2. Cambia anticipo por pagos contra avance recibido.
3. Retén un saldo final hasta el recibo a satisfacción.
4. Que la mejora quede escrita en el contrato.

## Recomendación modelo para el consejo
> Se recibieron [n] propuestas; [n] cumplen los requisitos. Recomendamos **[proveedor]** por $[total con IVA]. No es la más económica:
> cuesta $[diferencia] más que [otra], pero ofrece [garantía o alcance]. Riesgo principal: [riesgo]; se controla con [medida]. Se paga con el
> rubro [nombre], que tiene $[saldo]. Decisión requerida: [órgano], antes del [fecha].

Guarda el cuadro con el acta. Si alguien pregunta en la asamblea, la respuesta ya está escrita.`,
      fuentes: [
        F_CONTRATISTAS,
        F_CST_34,
        F_VIGILANCIA,
        { norma: "Ley 675 de 2001, arts. 50 y 51", url: LEY_675_B },
      ],
    },
    {
      id: "reparar-o-reponer",
      titulo: "Reparar o reponer",
      resumen: "Compara el costo por año de servicio y las señales que obligan a cambiar un equipo.",
      contenido: `## La cuenta que decide
**Costo por año = (inversión + mantenimiento durante su vida útil) ÷ años de vida útil**

Se compara el costo por año, no el precio de hoy.

## Ejemplo: bomba de agua
| | Reparar | Reponer |
|---|---|---|
| Inversión hoy | $6.000.000 | $22.000.000 |
| Mantenimiento por año | $3.000.000 | $1.000.000 |
| Vida útil que queda | 2 años | 10 años |
| Total del periodo | $12.000.000 | $32.000.000 |
| **Costo por año** | **$6.000.000** | **$3.200.000** |

Reparar cuesta menos hoy, y casi el doble por año. Repetir la reparación cada dos años durante diez costaría $60.000.000, frente a
$32.000.000. El cálculo no incluye inflación ni intereses: para una inversión grande, pide al contador que los sume.

Los valores del ejemplo son inventados. Usa cotizaciones y la vida útil que diga el fabricante o un ingeniero independiente.

## Preguntas que pesan más que la cuenta
| Pregunta | Si la respuesta es sí |
|---|---|
| ¿Pone en riesgo a las personas? | Se saca de servicio ya. La cuenta viene después |
| ¿Incumple una norma o no pasó una inspección? | Se corrige lo que diga el informe, y se evalúa reponer |
| ¿Ya no hay repuestos? | Reponer |
| ¿Falló tres veces o más en el año por lo mismo? | Busca la causa: quizá el problema no es el equipo |
| ¿El equipo nuevo gasta mucha menos energía? | Suma ese ahorro al cálculo |
| ¿Deja sin un servicio esencial al edificio? | Planea el cambio con respaldo |

## Regla práctica
Si la reparación cuesta más de la mitad del equipo nuevo **y** este ya pasó la mitad de su vida útil, revisa en serio la reposición. Es una
regla de gestión, no una norma.

## Antes de llevarlo a decisión
- [ ] Diagnóstico escrito de alguien que **no** venda el equipo.
- [ ] Historial de fallas y gastos (consultar_operacion, sección «bitacora»).
- [ ] Opción intermedia: modernizar solo la parte crítica.
- [ ] Qué pasa durante el cambio: días sin servicio y plan para personas mayores o con discapacidad.
- [ ] Garantía, repuestos y mantenimiento del nuevo.

## ¿Con qué plata y quién aprueba?
Una reparación prevista sale del presupuesto. Un daño imprevisto puede ir al fondo, con autorización de la asamblea. Si el fondo no alcanza,
se propone una cuota extraordinaria. Abre «quien-decide» para la mayoría y pide a Metra el efecto en la cuota de cada unidad.`,
      fuentes: [
        { norma: "Ley 675 de 2001, art. 35", url: LEY_675 },
        { norma: "Ley 675 de 2001, art. 46", url: LEY_675_B },
      ],
    },
    {
      id: "tercerizar-o-nomina",
      titulo: "Tercerizar o contratar directamente",
      resumen: "Costos, control y riesgos laborales de cada camino, con la regla especial de vigilancia.",
      contenido: `## Primero descarta la vigilancia
La vigilancia y seguridad privada solo la prestan empresas o personas con **licencia o credencial de la Supervigilancia** (Decreto-Ley 356
de 1994). No es una opción de nómina corriente: no asignes funciones de vigilancia a un portero, conserje o aseador contratado por el
edificio.

La tarifa mínima en estratos 4, 5 y 6 es de **10,21 salarios mínimos** por un servicio de 24 horas todo el mes, más 10 % de
administración y supervisión. Rige desde el 15 de julio de 2026; pasa a 10,38 desde el 1 de julio de 2027. Logistes tiene el detalle.

## Aseo, mantenimiento y conserjería: compara
| Criterio | Nómina propia | Empresa contratista |
|---|---|---|
| Costo | Salario, prestaciones, aportes, dotación, reemplazos y liquidación | Tarifa más IVA según el caso |
| Control diario | Directo | Se pide a través del supervisor |
| Reemplazo por ausencia | Lo resuelve la administración | Lo resuelve la empresa |
| Seguridad y salud en el trabajo | A cargo de la copropiedad | A cargo de la empresa; la copropiedad verifica |
| Riesgo laboral | Directo | Puede haber responsabilidad solidaria |
| Continuidad | Conocen el edificio | Puede rotar más |

## El riesgo que se olvida
El artículo 34 del Código Sustantivo del Trabajo hace responsable solidario al beneficiario del trabajo por salarios y prestaciones del
contratista, **salvo que la labor sea extraña a sus actividades normales**. Los jueces lo miran caso por caso. Por eso, si tercerizas:
- Exige cada mes la planilla de seguridad social del personal asignado.
- Pide póliza que cubra salarios y prestaciones. Es buena práctica, no una exigencia general de la ley.
- No des órdenes directas ni fijes sanciones al personal del contratista: habla con su supervisor.
- Verifica al cierre el pago de liquidaciones.

## «Contratémoslo por prestación de servicios»
Si la persona cumple horario, recibe órdenes y trabaja solo para el edificio, un juez puede reconocer un **contrato de trabajo**, con lo que
no se pagó. El nombre del contrato no cambia la realidad. Consulta a un abogado laboral antes de firmar.

## La cuenta que debes pedir
Pide al contador el **costo mensual completo** de cada persona: salario, auxilio de transporte, prestaciones, aportes, dotación y reemplazos.
No lo calcules de memoria: algunas exoneraciones de aportes dependen de la situación tributaria de la copropiedad.
Compáralo con la tarifa de la empresa **con todo incluido** y por el mismo número de horas. La jornada máxima es de 42 horas semanales.

## Para cambiar de modelo
1. Revisa contratos vigentes, preavisos y liquidaciones.
2. Calcula el costo de salida, no solo el ahorro mensual.
3. Divide el costo de salida entre el ahorro mensual: esos son los meses para recuperarlo.
4. Planea el empalme: llaves, claves, inventario y rutinas.
5. Trata a las personas con respeto y avisa a tiempo.`,
      fuentes: [
        { norma: "Decreto-Ley 356 de 1994 (vigilancia y seguridad privada)", url: "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=1341" },
        F_VIGILANCIA,
        F_CST_34,
        F_CONTRATISTAS,
        { norma: "Ley 2101 de 2021 (jornada de 42 horas)", url: "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=166506" },
      ],
    },
    {
      id: "elegir-aseguradora",
      titulo: "Elegir la póliza de zonas comunes",
      resumen: "Qué es obligatorio, cómo evitar quedar mal asegurado y qué comparar además de la prima.",
      contenido: `## Lo obligatorio y lo recomendable
- **Lo exige la ley:** asegurar contra **incendio y terremoto** los bienes comunes que se puedan asegurar (art. 15, Ley 675).
- **Buena práctica:** responsabilidad civil, daños por agua, rotura de maquinaria, equipo electrónico, hurto, manejo de dinero y
  responsabilidad de administradores y consejeros. El reglamento puede exigir algunas.

Por lo general, la póliza de zonas comunes no cubre los bienes privados ni sus contenidos. Confírmalo en la carátula y avísales a los
residentes.

## El valor asegurado es la decisión más importante
Si se asegura por menos de lo que vale, la aseguradora paga solo la proporción (art. 1102, Código de Comercio). Se llama **infraseguro**.

**Ejemplo:** los bienes comunes valen $10.000 millones y se aseguran por $6.000 millones, es decir el 60 %. Un daño de $200 millones se
indemniza por $120 millones, antes del deducible.

- Usa el **costo de reconstrucción**, no el avalúo catastral ni el precio de venta de los apartamentos.
- Pide un avalúo técnico y actualízalo.
- Pregunta si la póliza puede pactarse sin aplicar la regla proporcional.

## Cuadro comparativo
| | Aseguradora A | B | C |
|---|---|---|---|
| Valor asegurado | | | |
| Terremoto: deducible y sobre qué base | | | |
| Deducible de los demás amparos | | | |
| Responsabilidad civil: límite | | | |
| Daños por agua y maquinaria | | | |
| Exclusiones que nos afectan | | | |
| Garantías que debemos cumplir | | | |
| Plazo de pago y financiación | | | |
| Prima con IVA | | | |

**Mira el deducible de terremoto con lupa.** Suele ser un porcentaje, y no es igual que se aplique al valor de la pérdida o al valor
asegurado. Pide a cada aseguradora un ejemplo en pesos con el mismo siniestro.

**Garantías:** son compromisos del edificio, como certificar ascensores o mantener extintores. Si no se cumplen, el reclamo queda en riesgo.
Acepta solo las que puedas cumplir y pásaselas a Logistes.

## Pasos y tiempos
1. Unos 90 días antes: avalúo, historial de siniestros y lista de equipos.
2. 60 días antes: la misma solicitud a varias aseguradoras, directa o por corredor.
3. 30 días antes: cuadro comparativo y recomendación.
4. Antes de vencer: emisión, pago y registro en la bitácora. Confirma por escrito desde qué hora hay cobertura.

Los tiempos son una guía de gestión. No dejes ni un día sin cobertura.

## Si hay un siniestro
La indemnización se destina primero a **reconstruir**, cuando procede. Si no se reconstruye, se reparte según los coeficientes y la ley.
Avisa a la aseguradora de inmediato, conserva los restos, toma fotos y no firmes un arreglo sin revisión.`,
      fuentes: [
        { norma: "Ley 675 de 2001, art. 15", url: LEY_675 },
        { norma: "Código de Comercio, art. 1102", url: "http://www.secretariasenado.gov.co/senado/basedoc/codigo_comercio_pr033.html" },
        {
          norma: "Superfinanciera, doctrina sobre seguros de bienes inmuebles",
          url: "https://www.superfinanciera.gov.co/publicaciones/18920/normativaconceptos-y-jurisprudencia-conceptoshistorico-doctrina-y-conceptos-anteriores-superintendencias-bancaria-y-de-valores-doctrinas-y-conceptos-financieros-indice-generalseguros-de-bienes-inmuebles-18920/",
        },
      ],
    },
    {
      id: "priorizar-obras",
      titulo: "Priorizar obras con riesgo e impacto",
      resumen: "Ordena la lista de obras con una matriz y arma un plan que la asamblea entienda.",
      contenido: `## La fórmula
**Prioridad = probabilidad (1 a 5) × impacto (1 a 5)**

| Nota | Probabilidad de falla | Impacto |
|---|---|---|
| 5 | Ya falla o falla en semanas | Riesgo para la vida o servicio esencial suspendido |
| 4 | Probable este año | Daño grave o mucha gente afectada |
| 3 | Posible en 1 a 2 años | Molestia importante o costo medio |
| 2 | Poco probable | Molestia menor |
| 1 | Remota | Solo estético |

## Qué hacer según el resultado
| Puntaje | Acción |
|---|---|
| 20 a 25 | Actuar ya: aislar, reparar y convocar si hace falta |
| 12 a 19 | Dentro del año, con presupuesto |
| 6 a 11 | Programar en el plan de tres años |
| 1 a 5 | Observar |

Los rangos son orientativos. **Un impacto de 5 por riesgo para la vida se atiende siempre primero**, aunque el producto sea bajo.

## Ejemplo
| Obra | Prob. | Impacto | Puntaje | Decisión |
|---|---|---|---|---|
| Ascensor con fallas de frenado | 4 | 5 | **20** | Fuera de servicio y reparación inmediata |
| Cubierta con filtraciones | 4 | 4 | **16** | Este año |
| Bomba sin respaldo | 3 | 5 | **15** | Este año, compra de respaldo |
| Fachada con fisuras | 3 | 4 | **12** | Concepto técnico ya; obra según el resultado |
| Remodelar el salón | 2 | 2 | **4** | Esperar |

## Ajustes con criterio
Entre dos obras parecidas, sube la que:
- **Exige una norma** o una autoridad.
- **Evita un daño mayor:** una filtración pequeña hoy, estructura mañana.
- **Habilita otra obra:** primero la cubierta, después la pintura.
- **Comparte andamios o permisos** con otra y ahorra dinero.

Y baja la que no tenga diagnóstico: antes de presupuestarla, presupuesta el estudio.

## El plan en una página
| Año | Obra | Valor estimado | Fuente | Quién aprueba |
|---|---|---|---|---|
| 1 | | | Presupuesto, fondo o extraordinaria | |
| 2 | | | | |
| 3 | | | | |

Pide a Metra el efecto anual por unidad. Una obra necesaria puede repartirse en varias vigencias, siempre que el riesgo lo permita. Para saber
si supera cuatro veces las expensas mensuales se suma todo lo extraordinario del mismo año.

## Para que la asamblea lo entienda
- Una foto del problema y una frase de qué pasa si no se hace.
- El costo de hoy y el de esperar, si hay un cálculo serio.
- La cuota de una unidad típica.
- Qué obras quedan aplazadas y por qué.`,
      fuentes: [
        { norma: "Ley 675 de 2001, art. 35", url: LEY_675 },
        { norma: "Ley 675 de 2001, art. 46", url: LEY_675_B },
      ],
    },
    {
      id: "conflicto-comunitario",
      titulo: "Conflicto entre residentes",
      resumen: "Ruta para bajar la tensión, acordar por escrito y saber cuándo pasa a sanción o a la Policía.",
      contenido: `## Antes de actuar, clasifica
| Situación | Camino |
|---|---|
| Amenaza, agresión o riesgo inmediato | Policía (123) y medidas para proteger a las personas |
| Ruido, mascotas, basura, parqueo | Diálogo → comité de convivencia → procedimiento del reglamento |
| Daño entre unidades (filtraciones) | Visita técnica, causa y acuerdo de reparación |
| Desacuerdo con una decisión del edificio | Explicar el soporte; si persiste, asamblea o vía legal |
| Conflicto con la administración | Consejo o revisor fiscal como tercero |

## Ruta en seis pasos
1. **Escucha por separado.** Pregunta qué pasó, cuándo y qué necesita cada uno para estar tranquilo.
2. **Verifica.** Fechas, registros de portería y otros reportes. No compartas videos: pide orientación sobre datos personales.
3. **Resume en hechos**, sin adjetivos: «Tres reportes de música después de las 11 p. m. los días…».
4. **Reúnelos** con reglas: un tema, turnos iguales y 40 minutos.
5. **Escribe el acuerdo:** quién hace qué, desde cuándo y cómo se revisa.
6. **Haz seguimiento** a los 15 y a los 30 días.

## Comité de convivencia
Ayuda a resolver conflictos y propone alternativas. **No puede imponer sanciones** (art. 58, Ley 675). Lo integra un número impar de
personas, sin pago. También se puede acudir a mecanismos alternos, como la conciliación, o a la autoridad judicial.

## Si no hay acuerdo: sanción con garantías
Lo decide el órgano que diga el reglamento, no el administrador por su cuenta. En general:
1. **Requerimiento escrito** con plazo para ajustarse.
2. Oportunidad de explicar, pedir pruebas y defenderse.
3. Decisión motivada y posibilidad de impugnar.

Límites de la ley (art. 59): cada multa sucesiva no supera **dos veces** las expensas necesarias mensuales del infractor, y en total no pasa de
**diez veces**. Nunca se restringen bienes comunes esenciales ni de uso exclusivo. Themis revisa el procedimiento.

## Acuerdo modelo
> En [ciudad], el [fecha], [persona 1], de [unidad], y [persona 2], de [unidad], acuerdan:
> 1. [Persona 1] hará [acción concreta] desde el [fecha].
> 2. [Persona 2] hará [acción concreta] desde el [fecha].
> 3. Si algo falla, lo avisarán por [medio] antes de reclamar en grupos o redes.
> 4. Revisarán el acuerdo el [fecha].
> Firman: [ ] [ ]

## Lo que evita que crezca
- No discutas el caso en el grupo de mensajes del edificio.
- No publiques nombres ni unidades.
- No prometas una sanción: promete un procedimiento.
- Aplica la misma regla a todos, incluidos consejeros y familiares.

Si el mismo problema llega de varias unidades, quizá falta una regla. Lleva una propuesta a la asamblea en lugar de resolver caso por caso.`,
      fuentes: [
        { norma: "Ley 675 de 2001, arts. 58 a 60", url: LEY_675_B },
        {
          norma: "Minvivienda, Concepto 101497 de 2009 (solución de conflictos)",
          url: "https://www.minvivienda.gov.co/concepto_juridico/concepto-101497-del-9-de-septiembre-de-2009-solucion-de-conflictos",
        },
      ],
    },
    {
      id: "proposicion-para-asamblea",
      titulo: "Proposición lista para la asamblea",
      resumen: "Modelo de propuesta que se puede leer, entender y votar sin dejar vacíos en el acta.",
      contenido: `## Qué debe responder
Una buena proposición contesta seis preguntas: qué se decide, por qué ahora, cuánto cuesta, de dónde sale el dinero, quién responde y
qué pasa si se vota que no.

## Modelo
> **PROPOSICIÓN N.º [ ] — [Título en una línea]**
>
> **Decisión que se somete a votación.** «La asamblea aprueba [acción], por un valor de hasta $[total con IVA], con [proveedor o condiciones
> mínimas], que se pagará con [rubro, fondo de imprevistos o expensa extraordinaria].»
>
> **Por qué.** [Dos frases: el problema y a quién afecta. Soporte: concepto técnico de (nombre), del (fecha).]
>
> **Alternativas estudiadas.**
> | Opción | Costo total | Ventaja | Riesgo |
> |---|---|---|---|
> | 1. [Recomendada] | | | |
> | 2. | | | |
> | 3. No hacer nada | | | |
>
> **Efecto en la cuota.** Para una unidad con coeficiente de [x] %: $[valor], en [n] cuotas desde el [fecha].
>
> **Mayoría requerida.** [Simple / 70 % de todos los coeficientes], conforme al artículo [45 / 46] de la Ley 675 de 2001.
>
> **Responsable y plazo.** [Cargo] ejecuta antes del [fecha] e informa a [consejo o asamblea] cada [periodo].
>
> **Si no se aprueba.** [Consecuencia concreta y medida provisional.]

## Prueba de calidad
- [ ] Se puede votar **sí o no**. Si tiene dos decisiones, son dos proposiciones.
- [ ] Trae un **tope** de valor, no «lo que cueste».
- [ ] Dice qué pasa con los sobrantes.
- [ ] El tema figura en el orden del día de la convocatoria.
- [ ] La mayoría es la correcta y se calculó con los coeficientes reales.
- [ ] Si hay consejeros con interés en un proponente, está dicho.

## Mayoría: cuentas antes de la reunión
Si la propuesta necesita el 70 %, suma los coeficientes que ya confirmaron asistencia o poder. Si no llegan al 70 %, no la dejes para «ver qué
pasa»: gestiona poderes o cambia la fecha. En segunda convocatoria también se necesita ese 70 %.

## Para la votación
1. Lee solo la frase de la decisión.
2. Da tres minutos por intervención.
3. Cuenta los votos por coeficiente en lo económico y en las decisiones del 70 %. En un conjunto residencial, para otros temas, Themis
   confirma cómo se cuenta.
4. Anuncia el resultado en porcentaje: a favor, en contra y en blanco.
5. Deja la frase aprobada, textual, en el acta, con su porcentaje.

## Después
Registra la decisión en la memoria de la copropiedad, con su razón y su responsable. Chronos agenda los plazos y Hermes prepara el
comunicado.`,
      fuentes: [{ norma: "Ley 675 de 2001, arts. 38, 39, 45, 46 y 47", url: LEY_675_B }],
    },
  ],
  deriva: [
    { a: "themis", cuando: "hay duda sobre la validez de una decisión, una sanción, un contrato o una impugnación." },
    { a: "metra", cuando: "se necesita el efecto en la cuota, el saldo del fondo o la capacidad de pago." },
    { a: "logistes", cuando: "hay que definir el alcance técnico, la frecuencia de mantenimiento o los requisitos del proveedor." },
    { a: "hermes", cuando: "la decisión ya está tomada y hay que comunicarla o redactar la convocatoria." },
    { a: "chronos", cuando: "la decisión crea plazos que hay que vigilar." },
  ],
  verificado: "2026-12-23",
};
