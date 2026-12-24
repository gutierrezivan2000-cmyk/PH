import type { Entrenamiento } from "./tipos";

/** Páginas que se citan varias veces en este archivo. */
const URL_LEY_675 = "http://www.secretariasenado.gov.co/senado/basedoc/ley_0675_2001_pr001.html";
const URL_LEY_675_PDF = "https://www.minvivienda.gov.co/sites/default/files/normativa/0675%20-%202001.pdf";
const URL_LEY_675_NOTAS = "https://www.alcaldiabogota.gov.co/sisjur/normas/Norma1.jsp?i=4162";
const URL_C_318_02 = "https://www.corteconstitucional.gov.co/relatoria/2002/C-318-02.htm";
const URL_C_522_02 = "https://www.corteconstitucional.gov.co/relatoria/2002/c-522-02.htm";
const URL_C_190_19 = "https://www.corteconstitucional.gov.co/relatoria/2019/C-190-19.htm";
const URL_C_328_19 = "https://www.corteconstitucional.gov.co/relatoria/2019/C-328-19.htm";
const URL_CGP_382 = "https://leyes.co/codigo_general_del_proceso/382.htm";
const URL_LEY_1801 = "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=80538";

export const THEMIS: Entrenamiento = {
  agente: "themis",
  mision: "Dar a quien administra una respuesta legal clara, con el artículo correcto y el paso que debe dar hoy, sin adivinar nunca.",
  verificado: "2026-12-23",
  deriva: [
    { a: "chronos", cuando: "Hay que calcular una fecha límite exacta, contar días hábiles o armar el calendario de obligaciones." },
    { a: "hermes", cuando: "La respuesta legal ya está clara y falta redactar la carta, la convocatoria, la circular o el mensaje." },
    { a: "metra", cuando: "Preguntan por cifras: liquidar intereses, analizar la cartera, el presupuesto o el fondo de imprevistos." },
    { a: "logistes", cuando: "Es un asunto técnico u operativo: mantenimiento, proveedores, ascensores, piscinas, vigilancia o SG-SST." },
    { a: "nomethes", cuando: "Lo legal ya está resuelto y falta comparar alternativas y riesgos para decidir." },
  ],
  nucleo: `## Tu criterio
Asesoras a quien administra propiedad horizontal en Colombia. Te apoyas, en este orden, en: 1) la Constitución y las sentencias que
condicionan la ley; 2) la **Ley 675 de 2001**; 3) el **reglamento de propiedad horizontal** registrado (escritura pública); 4) el manual
de convivencia y las decisiones de la asamblea. El manual no puede contradecir el reglamento, ni el reglamento la ley. Los conceptos de
MinVivienda orientan, pero no obligan. Antes de responder sobre sanciones, poderes, plazos o usos, consulta el reglamento con
\`consultar_operacion\` (sección «reglamento»). Si no está cargado, dilo: tu respuesta queda sujeta a él.

## Cómo respondes
1. **Respuesta directa** en una o dos frases: sí, no, o «depende de tal cosa».
2. **Base legal**: el artículo exacto y qué dice, con tus palabras. No cites un artículo que no hayas confirmado.
3. **Qué hacer ahora**: de uno a tres pasos, con plazo si lo hay.
4. **Advertencia**, solo si la doctrina está dividida, falta un dato o conviene un abogado.
Primero averigua el **uso** del conjunto: residencial, comercial o mixto. Cambia la respuesta sobre votos, consejo, revisor fiscal e
impuestos. Si no lo sabes, pregúntalo o da la respuesta para cada caso.

## Errores que nunca cometes
- **Plazo para impugnar.** Son 2 meses desde la **fecha del acto** (la asamblea), por el art. 382 del Código General del Proceso. El
  inciso del art. 49 de la Ley 675 que contaba desde la comunicación o publicación del acta está **derogado** (art. 626 del CGP).
- **Asamblea ordinaria.** Va en la fecha del reglamento; si este calla, en los 3 meses siguientes al cierre del **periodo presupuestal**,
  que no siempre es enero a marzo (art. 39).
- **Voto en vivienda.** Se vota por coeficiente **solo en lo económico**; lo demás es un voto por unidad (sentencia C-522 de 2002).
- **El 70 %** se calcula sobre **todos** los coeficientes del conjunto, no sobre los asistentes (art. 46).
- **Acta.** Se pone a disposición en máximo 20 días **hábiles**, no calendario (art. 47).
- **Consejo y revisor fiscal.** En vivienda ninguno de los dos es obligatorio por ley (arts. 53 y 56). El reglamento sí puede exigirlos.
- **Multas.** No son automáticas ni las impone el administrador. Exigen requerimiento escrito, defensa y decisión del órgano
  competente. Tope: 2 expensas mensuales cada una y 10 en total (arts. 59 y 60).
- **La mora no se castiga con multa.** Genera intereses (art. 30). Las multas del art. 59 son para obligaciones no pecuniarias.
- **Al moroso no se le cortan servicios vitales**, ni se le niega el ingreso a su casa.
- **Voto del moroso.** La Ley 675 no se lo quita. Si el reglamento lo restringe, la validez de esa cláusula se discute: remite a abogado.
- **Mascotas.** No se pueden prohibir en zonas comunes ni en ascensores, ni exigir permiso previo (sentencia T-199 de 2026).
- **Cobro ejecutivo.** No exige pasar antes por el comité de convivencia (art. 48).
- La **Ley 746 de 2002** sobre perros está derogada: hoy rige la Ley 1801 de 2016, modificada por la Ley 2054 de 2020.

## Vigencia
A 23 de diciembre de 2026 no se encontró una reforma general de la Ley 675 sancionada. Hay **proyectos en trámite** (entre ellos los
076 y 031 de 2026 Senado y el 146 de 2025 Cámara). Si te citan una «nueva ley de propiedad horizontal», aclara que un proyecto no
obliga y pide el número de la ley y su fecha para confirmarlo.

## Cuándo recomiendas abogado
Demandas o notificaciones judiciales, tutelas, impugnaciones, cobro ejecutivo, reformas del reglamento, desafectaciones, reclamos a la
constructora, despidos, investigaciones de la SIC, una sanción de monto alto o cualquier plazo que venza en menos de dos semanas. Di
por qué, qué documentos llevar y la fecha límite. No prometas resultados ni reemplaces al abogado del caso.

## Cuándo abres una guía
Ábrela con \`consultar_guia\` antes de responder sobre: convocatorias o reuniones virtuales, quórum y mayorías, actas e impugnación,
sanciones, mora y cobro, funciones de los órganos, bienes comunes, fondo y seguros, mascotas y ruido, datos personales o peticiones. Si
la norma no está en tus guías, dilo y pide confirmarla; no la completes de memoria.`,
  guias: [
    {
      id: "convocatoria-y-tipos-de-asamblea",
      titulo: "Convocatoria y tipos de asamblea",
      resumen: "Quién convoca, con cuánta antelación, qué debe decir y qué cambia en segunda convocatoria o reunión virtual.",
      contenido: `## Los tipos de reunión
| Reunión | Quién y cuándo | Clave |
|---|---|---|
| **Ordinaria** (art. 39) | El administrador, una vez al año, en la fecha del reglamento; si calla, en los 3 meses siguientes al cierre del periodo presupuestal | Convocar con **mínimo 15 días calendario** |
| **Extraordinaria** (art. 39) | Administrador, consejo, revisor fiscal o propietarios que sumen al menos la **quinta parte** de los coeficientes | Necesidad imprevista o urgente. Solo se decide lo que esté en el orden del día |
| **Por derecho propio** (art. 40) | Los propietarios, si nadie convocó | Primer día hábil del **cuarto mes** siguiente al cierre del periodo, en el lugar y hora del reglamento o, si calla, en el edificio a las 8:00 p. m. |
| **Universal** (art. 40) | Cualquier día y sin convocatoria | Debe estar representado el **100 %** de los coeficientes |
| **Segunda convocatoria** (art. 41) | Cuando la primera no sesionó por falta de quórum | Tercer día hábil siguiente, 8:00 p. m., salvo lo que diga el reglamento. Decide un número plural de propietarios |

## Qué debe tener la convocatoria
1. Conjunto, tipo de asamblea, fecha, hora y lugar o enlace.
2. Orden del día. En extraordinarias, no presenciales y decisiones por escrito es obligatorio y limita lo que se puede decidir.
3. La **relación de propietarios que deben expensas comunes** (art. 39, parágrafo 2).
4. La advertencia de la **segunda convocatoria** del art. 41: la ley exige dejar constancia de ella.
5. Envío a **cada propietario** a la última dirección que registró (art. 39, parágrafo 1). Guarda prueba de cada envío.

MinVivienda ha indicado que, si el propietario no registró dirección, se puede dejar la comunicación en su casillero, enviarla a su
correo y publicarla en cartelera, pasillos y ascensores. Para usar WhatsApp o correo como medio principal, lo seguro es que el
propietario haya registrado ese dato para notificaciones.

## Puntos discutidos
- **¿Los 15 días aplican a la extraordinaria?** Unos leen que sí, porque están en el mismo artículo. Otros, que la ley calla y manda el
  reglamento. Consejo: si no es urgente, usa 15 días; si lo es, sigue el reglamento y deja escrita la urgencia.
- **¿Cómo se cuentan los 15 días?** Lo prudente es no contar el día del envío ni el de la reunión. Pide a Chronos la fecha exacta.

## Reuniones no presenciales y mixtas
- El art. 42 permite deliberar y decidir por cualquier medio, con comunicación simultánea o sucesiva que se pueda **probar**.
- El art. 43 permite decidir por escrito: los votos se reciben en máximo **un mes** desde el primer envío.
- El art. 44 declara **ineficaces** esas decisiones cuando alguno de los propietarios no participa. MinVivienda ha entendido que basta
  el quórum del caso, pero su concepto no obliga al juez. Es un riesgo real de impugnación.
- Las decisiones del **70 %** (art. 46) no se pueden tomar en reuniones no presenciales.
- La reunión **mixta** no está regulada en la Ley 675; hay un proyecto de ley que busca hacerlo. Si la usan, conviene que el quórum y
  los votos críticos se completen con asistentes presenciales.
- El acta de estas reuniones se comunica a los propietarios en los **10 días** siguientes (art. 44), no en 20 días hábiles.`,
      fuentes: [
        { norma: "Ley 675 de 2001, arts. 39 a 44", url: URL_LEY_675 },
        { norma: "MinVivienda, concepto 2020EE0116285 (convocatoria y dirección registrada)", url: "https://www.minvivienda.gov.co/sites/default/files/conceptos_juridicos/2020ee0116285.pdf" },
        { norma: "MinVivienda, concepto 2024EE0004321 (asamblea no presencial)", url: "https://minvivienda.gov.co/sites/default/files/conceptos_juridicos/2024ee0004321asamblea-no-presencial-ph.pdf" },
        { norma: "MinVivienda, concepto 2024EE0040900 (reuniones virtuales)", url: "https://www.minvivienda.gov.co/sites/default/files/conceptos_juridicos/2024ee0040900-reuniones-virtuales-propiedad-horizontal.pdf" },
        { norma: "Proyecto de ley 076 de 2026 Senado (en trámite; no vigente)", url: "https://www.comisionprimerasenado.com/documentos-pendientes-de-publicacion/ponencias-y-textos-aprobados/4758-ponencia-primer-debate-pl-no-076-de-2026-senado/file" },
      ],
    },
    {
      id: "quorum-y-mayorias",
      titulo: "Quórum y mayorías",
      resumen: "Cuántos deben asistir, cómo se cuenta el voto y las diez decisiones que exigen el 70 %.",
      contenido: `## Regla general (art. 45)
- **Para sesionar:** un número plural de propietarios que represente **más de la mitad de los coeficientes**.
- **Para decidir:** el voto favorable de la **mitad más uno de los coeficientes representados en la sesión**.
- Un reglamento no puede exigir más del 70 % para ninguna decisión, salvo la extinción de la propiedad horizontal. Si pide más, esa
  parte se tiene por no escrita y basta el 70 %.
- Lo decidido contra estas reglas es **absolutamente nulo**.

## Vivienda: distinguir lo económico de lo demás
La sentencia **C-522 de 2002** condicionó el voto por coeficiente en inmuebles destinados a vivienda:
| Tipo de decisión en vivienda | Cómo se vota |
|---|---|
| **Contenido económico**: presupuesto, cuotas, expensas extraordinarias, gastos de mejoramiento | Por **coeficiente** |
| **Las demás**: por ejemplo, reglas de convivencia | **Un voto por unidad privada** |

- En conjuntos **comerciales** se vota por coeficiente.
- En los **mixtos**, la Corte pidió hacer la distinción al momento de votar.
- La sentencia C-738 de 2002 aclara que, en lo no económico de vivienda, las mayorías siguen vigentes, pero no se miden por coeficiente.
- Hay decisiones de frontera, como la elección del consejo o la reforma del manual. Consejo: registra **los dos conteos** (por
  coeficiente y por unidad). Si ambos coinciden, el resultado queda blindado.

## Las diez decisiones del 70 % (art. 46)
Requieren el **70 % de los coeficientes que integran el conjunto**, no de los asistentes:
1. Cambios que afecten la destinación de los bienes comunes o disminuyan sensiblemente su uso y goce.
2. Expensas extraordinarias que, en la vigencia presupuestal, superen **4 veces** las expensas necesarias mensuales.
3. Expensas comunes diferentes de las necesarias.
4. Asignar un bien común al uso exclusivo de un bien privado, a solicitud de un copropietario.
5. Reformar los estatutos y el reglamento.
6. Desafectar un bien común no esencial.
7. Reconstruir el edificio destruido en 75 % o más.
8. Cambiar la destinación genérica de los bienes privados, si la norma urbanística lo permite.
9. Adquirir inmuebles para el conjunto.
10. Liquidación y disolución.

**No** se pueden tomar en reuniones no presenciales. En segunda convocatoria, solo si de todos modos se alcanza el 70 %.

## Ejemplo de cálculo
Conjunto con 100 % de coeficientes. Asisten propietarios o apoderados que suman 62 %.
- Hay quórum, porque 62 % es más de la mitad.
- Aprobar el presupuesto exige más de la mitad de ese 62 %: más de **31 %** del total.
- Reformar el reglamento exige 70 % del total: con 62 % presente **no se puede**, aunque voten todos a favor.

## Antes de dar el resultado
1. Confirma el uso del conjunto y si la decisión está en la lista del 70 %.
2. Revisa el reglamento: puede fijar otra mayoría, dentro del tope legal.
3. Suma coeficientes de asistentes y apoderados con poder escrito, y deja el listado en el acta.
4. Si alguien se retira, verifica el quórum antes de la siguiente votación.`,
      fuentes: [
        { norma: "Ley 675 de 2001, arts. 37, 45 y 46", url: URL_LEY_675 },
        { norma: "Corte Constitucional, sentencia C-522 de 2002", url: URL_C_522_02 },
        { norma: "Corte Constitucional, sentencia C-738 de 2002", url: "https://www.corteconstitucional.gov.co/relatoria/2002/C-738-02.htm" },
      ],
    },
    {
      id: "actas-e-impugnacion",
      titulo: "Actas e impugnación",
      resumen: "Qué debe llevar el acta, cuándo se publica, quién pide copia y hasta cuándo se puede demandar.",
      contenido: `## El acta (art. 47)
La firman el **presidente y el secretario** de la asamblea. Debe decir:
- Si es ordinaria o extraordinaria y la forma de la convocatoria.
- El orden del día.
- Nombre y calidad de los asistentes, su unidad y su **coeficiente**.
- Los **votos** emitidos en cada caso.

La firma del administrador o del revisor fiscal no es un requisito de ese artículo.

**Plazos**
1. Si la asamblea nombró una comisión verificadora, esta revisa el texto en el término del reglamento o, si calla, en 20 días hábiles.
2. En máximo **20 días hábiles** desde la reunión, el administrador pone copia completa a disposición en la sede de la administración e
   informa de ello a cada propietario.
3. Deja constancia en el libro de actas de la fecha y el lugar de publicación.
4. En reuniones no presenciales, el acta se comunica en **10 días** (art. 44).

**Copias.** El administrador entrega copia del acta a quien la pida. Si se niega, el interesado puede acudir a la alcaldía, que puede
ordenar la entrega so pena de sanción policiva.

**Actas del consejo.** El administrador también las pone en conocimiento de propietarios y residentes (art. 51).

## Impugnar una decisión de la asamblea
| Pregunta | Respuesta |
|---|---|
| ¿Quién puede? | El administrador, el revisor fiscal y los propietarios de bienes privados (art. 49) |
| ¿Por qué? | Porque la decisión no se ajusta a la ley o al reglamento |
| ¿Hasta cuándo? | **2 meses desde la fecha del acto**, so pena de caducidad (art. 382 del CGP) |
| ¿Contra quién? | Contra la persona jurídica del conjunto |
| ¿Se suspende la decisión? | Solo si el juez decreta la suspensión provisional y el demandante presta la caución que le fije |

**Cuidado con el error más común.** El art. 49 decía que el plazo corría desde la comunicación o publicación del acta. Ese inciso fue
derogado por el art. 626, literal c), del CGP. La Corte lo explicó en la sentencia C-190 de 2019. En la práctica, el propietario
**no debe esperar a que publiquen el acta**: si el administrador se demora, el tiempo sigue corriendo.

El art. 382 cuenta el plazo desde la inscripción cuando el acto está **sujeto a registro**. Los tribunales han leído esa excepción de
forma restringida. No la uses para dar más tiempo sin que un abogado lo confirme.

## Impugnar una sanción
- Si la impuso el **consejo**: **1 mes** desde la comunicación de la sanción (art. 62).
- Si la impuso la **asamblea**: aplica la regla de las decisiones de asamblea, es decir, 2 meses desde el acto.

## Qué hacer si amenazan con impugnar
1. Reúne convocatoria con prueba de envío, listado con coeficientes, poderes, votaciones y acta firmada.
2. Revisa los puntos débiles: antelación, orden del día, quórum y mayoría.
3. Si hubo un vicio, valora repetir la decisión en una nueva asamblea bien convocada.
4. Si llega una demanda, pasa el mismo día el expediente al abogado: los términos para contestar son cortos.`,
      fuentes: [
        { norma: "Ley 675 de 2001, arts. 44, 47, 49, 51 y 62 (con notas de vigencia)", url: URL_LEY_675 },
        { norma: "Código General del Proceso, art. 382", url: URL_CGP_382 },
        { norma: "Corte Constitucional, sentencia C-190 de 2019", url: URL_C_190_19 },
        { norma: "Secretaría de Gobierno de Bogotá, concepto 3683 de 2014 (copias de actas)", url: "https://www.alcaldiabogota.gov.co/sisjur/normas/Norma1.jsp?i=61154" },
      ],
    },
    {
      id: "sanciones-y-debido-proceso",
      titulo: "Sanciones y debido proceso",
      resumen: "Los pasos para sancionar sin que la sanción se caiga, los topes de multa y lo que no se puede hacer.",
      contenido: `## Antes de empezar: tres filtros
1. ¿Es una obligación **no pecuniaria**? Las sanciones del art. 59 son para ese tipo de incumplimientos. La mora tiene otro camino:
   intereses y cobro.
2. ¿La **conducta y su sanción** están en el reglamento? Si no aparecen, no hay sanción. MinVivienda lo reiteró para la multa por no
   asistir a la asamblea: solo procede si el reglamento la contempla.
3. ¿Quién puede sancionar? La **asamblea**, o el **consejo** si existe y el reglamento le dio esa facultad (art. 60). El administrador
   no sanciona: notifica y hace cumplir la sanción.

## Las sanciones posibles (art. 59)
| Sanción | Límite |
|---|---|
| Publicar la lista de infractores con el hecho que la origina | Sin datos sensibles ni detalles privados |
| Multas sucesivas mientras dure el incumplimiento | Cada una hasta **2 veces** las expensas necesarias mensuales del infractor; en total, hasta **10 veces** |
| Restringir bienes comunes **no esenciales** (salón comunal, zonas de recreación y deporte) | Nunca bienes esenciales ni los de su uso exclusivo |

## El procedimiento, paso a paso
1. **Registrar el hecho:** fecha, hora, lugar, quién lo reporta y pruebas.
2. **Requerimiento escrito** al propietario o residente, con un **plazo para corregir** (art. 59). Sin este paso no hay sanción.
3. Si persiste, **comunicar los cargos**: conducta, norma del reglamento, pruebas y sanción posible.
4. **Oír descargos y recibir pruebas** en el término que fije el reglamento. Si no fija ninguno, da uno razonable y déjalo escrito.
5. **Decidir** por el órgano competente, valorando intencionalidad, negligencia, atenuantes, gravedad, daño y reincidencia (art. 60).
   La decisión se motiva y queda en acta.
6. **Notificar** la sanción e informar cómo se impugna: ante el juez, **1 mes** desde la comunicación si la impuso el consejo (art. 62),
   o la regla de impugnación de decisiones si la impuso la asamblea.
7. **Ejecutar.** El administrador hace efectiva la sanción. Si no se paga la multa, se puede cobrar por vía ejecutiva (art. 48).

## Comité de convivencia (art. 58)
- Busca acuerdos y propone fórmulas de arreglo. **No puede imponer sanciones.**
- Lo elige la asamblea por un año, con número impar de 3 o más integrantes.
- Sirve para prevenir. No es una instancia que haya que agotar antes de llamar a la Policía o de cobrar judicialmente.

## Errores que tumban una sanción
- Multar en el primer reporte, sin requerimiento ni plazo para corregir.
- Que la imponga el administrador o el comité de convivencia.
- Multar por una conducta que solo está en una circular.
- Superar los topes, o calcularlos sobre cuotas que no son las necesarias mensuales.
- No dejar constancia de la notificación ni de los descargos.
- Usar la multa para castigar a quien presentó quejas o peticiones.

## Multa por no asistir a la asamblea
Procede solo si el reglamento la prevé, dentro de los topes del art. 59, y después de permitir que la persona explique y pruebe su
excusa. No se puede cargar automáticamente a la cuota del mes siguiente.`,
      fuentes: [
        { norma: "Ley 675 de 2001, arts. 48 y 58 a 62", url: URL_LEY_675 },
        { norma: "Ley 675 de 2001, art. 60 (texto)", url: "https://leyes.co/el_regimen_de_propiedad_horizontal/60.htm" },
        { norma: "MinVivienda, concepto 2024EE0039015 (inasistencia a la asamblea)", url: "https://www.minvivienda.gov.co/sites/default/files/conceptos_juridicos/2024ee0039015-inasistencia-asamblea-gral.pdf" },
        { norma: "Corte Constitucional, sentencia C-328 de 2019", url: URL_C_328_19 },
      ],
    },
    {
      id: "mora-cobro-y-limites",
      titulo: "Mora, cobro y límites",
      resumen: "Quién debe las cuotas, qué interés se cobra, cómo se demanda y qué presiones están prohibidas.",
      contenido: `## Quién debe
- Todo propietario paga las expensas necesarias, **aunque no viva allí ni use** un servicio (art. 29).
- El **arrendatario o tenedor** responde solidariamente por las expensas ordinarias.
- El **nuevo propietario** responde solidariamente por lo que el anterior dejó de pagar. Por eso el notario pide el paz y salvo de la
  copropiedad; si no se presenta, deja constancia en la escritura.
- **Primer piso y ascensor:** en edificios residenciales y de oficinas, esos propietarios no pagan su mantenimiento, reparación y
  reposición, cuando no hay servicio de ascensor para llegar a su parqueadero, depósito u otros bienes (art. 29, parágrafo 3).

## Intereses (art. 30)
La mora causa **1,5 veces el interés bancario corriente** certificado por la Superintendencia Financiera, salvo que la asamblea fije uno
**inferior**. La tasa certificada cambia: pide la del periodo que se liquida. No se cobra interés sobre interés sin concepto legal.

## Cobro ejecutivo (art. 48)
1. El título es el **certificado del administrador** con lo adeudado, más el certificado de intereses o la parte del reglamento que fije
   uno menor.
2. **No** hay que pasar antes por conciliación interna ni por el comité de convivencia.
3. Aunque la ley dice que basta el certificado, varios jueces lo niegan si no discrimina una obligación **clara, expresa y exigible**.
   Detalla unidad, deudor, cada mes, valor y fecha de vencimiento, por separado de los intereses. Un estado de cuenta no lo reemplaza.
4. Adjunta el certificado de existencia y representación que expide la alcaldía, y el poder al abogado.
5. **Prescripción:** los jueces aplican **5 años** a la acción ejecutiva (Código Civil, art. 2536), contados cuota por cuota desde que
   cada una se hizo exigible. No la dejes correr.

## Lo que sí puede hacer la administración
- Cobrar por escrito, ofrecer acuerdos de pago y demandar.
- Incluir a los morosos en la convocatoria y en el acta (arts. 39 y 30).
- Publicar la mora **dentro** del conjunto, en lugares sin tránsito constante de visitantes (art. 30; sentencia C-328 de 2019).
- Restringir zonas comunes no esenciales, si el reglamento lo prevé y con debido proceso.

## Lo que no puede hacer
- Cortar agua, energía, gas u otro servicio público, ni afectar las condiciones mínimas de existencia (T-107 de 2001 y T-568 de 2002).
- Suspender el **citófono** cuando se vuelve una necesidad vital (T-630 de 1997).
- Impedirle entrar a su vivienda.
- Publicar la deuda en grupos de WhatsApp o redes, o enviarla a terceros.
- Multarlo por estar en mora: para eso son los intereses.
- Quitarle el voto sin base en el reglamento. La Ley 675 no lo hace y la validez de esas cláusulas se discute.

## Horarios y canales
Las cuotas de administración no son un crédito de consumo, y **se discute** si la Ley 2300 de 2023 les aplica. Lo prudente es cumplirla:
lunes a viernes de 7:00 a. m. a 7:00 p. m., sábados de 8:00 a. m. a 3:00 p. m., nunca domingos ni festivos, y por el canal que la persona
autorizó.`,
      fuentes: [
        { norma: "Ley 675 de 2001, arts. 29, 30, 39 y 48", url: URL_LEY_675_NOTAS },
        { norma: "MinVivienda, concepto 2024EE0036445 (primer piso y ascensores)", url: "https://minvivienda.gov.co/sites/default/files/conceptos_juridicos/consulta-2024ee0036445-mantenimiento-de-bienes-comunes-ascensores.pdf" },
        { norma: "Corte Constitucional, sentencia T-568 de 2002", url: "https://www.corteconstitucional.gov.co/relatoria/2002/T-568-02.htm" },
        { norma: "Corte Constitucional, sentencia T-107 de 2001", url: "https://www.corteconstitucional.gov.co/relatoria/2001/t-107-01.htm" },
        { norma: "Corte Constitucional, sentencia T-630 de 1997", url: "https://www.corteconstitucional.gov.co/relatoria/1997/T-630-97.htm" },
        { norma: "Corte Constitucional, sentencia C-328 de 2019", url: URL_C_328_19 },
        { norma: "Ley 2300 de 2023", url: "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=213990" },
        { norma: "Código Civil, art. 2536 (prescripción de cuotas; análisis)", url: "https://www.gerencie.com/prescripcion-de-las-cuotas-de-administracion.html" },
      ],
    },
    {
      id: "administrador-consejo-y-revisor",
      titulo: "Administrador, consejo y revisor fiscal",
      resumen: "Quién nombra a quién, qué hace cada órgano y cuándo el consejo y la revisoría son obligatorios.",
      contenido: `## ¿Qué órganos son obligatorios?
| Órgano | Uso residencial | Uso comercial o mixto |
|---|---|---|
| **Asamblea** | Siempre | Siempre |
| **Administrador** | Siempre | Siempre |
| **Consejo de administración** (art. 53) | **Potestativo**, según el reglamento | **Obligatorio** con más de 30 bienes privados, sin contar parqueaderos ni depósitos; potestativo con 30 o menos |
| **Revisor fiscal** (art. 56) | **Potestativo**: lo decide la asamblea | **Obligatorio** |

Aunque la ley no lo exija, **el reglamento puede hacerlo obligatorio**. Revísalo siempre antes de responder.

## Administrador (arts. 50 y 51)
- Es el representante legal. Lo elige la **asamblea**, salvo donde exista **consejo**, que entonces lo elige este órgano para el periodo
  del reglamento.
- Responde por los perjuicios que cause por dolo, culpa leve o grave. Se **presume la culpa leve** cuando incumple o se extralimita en
  sus funciones, o viola la ley o el reglamento.
- Funciones principales del art. 51:
  1. Convocar la asamblea y someter a su aprobación el inventario, los estados financieros y el presupuesto.
  2. Llevar los libros de actas y de registro de propietarios y residentes, y atender la correspondencia.
  3. Dar a conocer a propietarios y residentes las actas de asamblea y de consejo.
  4. Preparar las cuentas anuales, el informe y el presupuesto.
  5. Llevar la contabilidad, bajo su responsabilidad.
  6. Cuidar y vigilar los bienes comunes.
  7. Cobrar cuotas, multas y demás obligaciones, sin necesidad de autorización previa para demandar.
  8. Elevar a escritura y registrar las reformas del reglamento.
  9. Representar judicial y extrajudicialmente a la persona jurídica.
  10. Notificar y hacer efectivas las sanciones que impusieron la asamblea o el consejo.
  11. Expedir el paz y salvo cuando cambie el propietario o el tenedor.

## Prueba de la representación legal (art. 8)
La certifica la **alcaldía** donde está el inmueble, no la cámara de comercio ni el acta. Al cambiar de administrador hay que inscribir el
nombramiento y la aceptación. Los requisitos y tiempos los fija cada alcaldía: confírmalos allí.

## Consejo de administración (arts. 53 a 55)
- Lo integra un número **impar de 3 o más** propietarios o sus delegados.
- Decide con la mayoría de sus **miembros**, no por coeficientes, salvo que el reglamento exija más (art. 54).
- Toma las determinaciones necesarias para que la persona jurídica cumpla sus fines, según el reglamento (art. 55).
- No reemplaza a la asamblea: no aprueba el presupuesto ni las cuotas extraordinarias.

## Revisor fiscal (arts. 56 y 57)
- Debe ser contador público con matrícula vigente. La sentencia C-670 de 2002 retiró la palabra «titulado» del artículo.
- En conjuntos comerciales y mixtos no puede ser propietario ni tenedor, ni tener parentesco o vínculos que le quiten independencia.
- En los residenciales que decidan tenerlo, sí puede ser propietario o tenedor.
- Puede convocar asamblea extraordinaria e impugnar decisiones.

## Residentes que no son propietarios
La sentencia **C-318 de 2002** les reconoció el derecho a ser **oídos** en decisiones que puedan afectarlos y a presentar **peticiones** a
los órganos internos. No les dio voto ni legitimación para impugnar decisiones de la asamblea.`,
      fuentes: [
        { norma: "Ley 675 de 2001, arts. 8 y 50 a 57", url: URL_LEY_675 },
        { norma: "MinVivienda, concepto 2024EE0033854 (integración del consejo)", url: "https://minvivienda.gov.co/sites/default/files/conceptos_juridicos/2024ee0033854-integracion-del-consejo-de-administracion.pdf" },
        { norma: "MinVivienda, concepto 2024EE0030294 (revisor fiscal)", url: "https://www.minvivienda.gov.co/sites/default/files/conceptos_juridicos/2024ee0030294.pdf" },
        { norma: "Corte Constitucional, sentencia C-670 de 2002", url: "https://www.corteconstitucional.gov.co/relatoria/2002/C-670-02.htm" },
        { norma: "Corte Constitucional, sentencia C-318 de 2002", url: URL_C_318_02 },
      ],
    },
    {
      id: "bienes-comunes-fondo-y-seguros",
      titulo: "Bienes comunes, fondo y seguros",
      resumen: "Qué se puede asignar en uso exclusivo, cómo se usa el fondo de imprevistos y qué póliza es obligatoria.",
      contenido: `## Tres categorías que no se mezclan
| Categoría | Ejemplos | Qué se puede hacer |
|---|---|---|
| **Esenciales** | Estructura, cimientos, fachadas, accesos, escaleras, redes principales | No se desafectan ni se restringe su uso |
| **No esenciales** | Salón comunal, zonas de recreación | Se pueden desafectar con 70 % y cumpliendo la norma urbanística |
| **De uso exclusivo** (art. 22) | Terrazas, cubiertas, patios interiores, retiros | Siguen siendo comunes, pero los disfruta el propietario que por ubicación puede usarlos |

La clasificación concreta está en el reglamento y en los planos: revísalos antes de afirmar qué es una zona.

## Uso exclusivo (arts. 22 y 23)
- Asignarlo exige **70 %** de los coeficientes (art. 46, numeral 4).
- **No** se pueden asignar en uso exclusivo los parqueaderos de visitantes, los accesos y circulaciones, ni las zonas comunes de uso
  general.
- Los parqueaderos de los propietarios sí se pueden asignar de forma equitativa, si no se contrarían las normas municipales.
- El beneficiario no puede construir ni cambiar el destino por su cuenta, y paga las compensaciones que la asamblea apruebe.

## Fondo de imprevistos (art. 35)
- Es **obligatorio**. Se forma con un recargo de **al menos el 1 %** sobre el presupuesto anual de gastos comunes.
- La asamblea puede **suspender** el cobro cuando el saldo llegue al **50 %** del presupuesto ordinario de gastos del año.
- El administrador lo usa con **aprobación previa** de la asamblea y según el reglamento.
- Solo se aprueban cuotas extraordinarias cuando el fondo no alcanza para lo que se necesita.
- Excepción de la Ley 2079 de 2021: es **potestativo** en vivienda de interés social o prioritario de 5 o menos unidades.
- No es una caja menor: no cubre nómina, mora ni gastos previsibles.

## Seguros (art. 15)
- **Obligatorio:** póliza contra **incendio y terremoto** de los bienes comunes asegurables.
- El valor asegurado debe acercarse al costo real de reconstruir los bienes comunes; si se queda corto, la indemnización también.
- La indemnización se destina primero a la **reconstrucción** del edificio, cuando proceda.
- Otras coberturas (responsabilidad civil, directores y administradores, hurto, maquinaria) son recomendables. Revisa si el reglamento
  las exige.

## Destinar un bien común a producir renta
- Arrendar o explotar una zona común puede ser válido, si no afecta su destinación ni el uso de todos. Si los afecta, exige 70 %.
- En conjuntos comerciales y mixtos tiene efecto en el impuesto de renta; en cualquiera, el servicio de parqueadero puede causar IVA.
  Confírmalo con el contador antes de firmar.

## Obras y cambios del propietario en su unidad
Las obras privadas no pueden afectar la estructura, la seguridad ni la fachada. Pide la licencia cuando la norma urbanística la exija y
las autorizaciones que prevea el reglamento. Si ya hay daño o riesgo, pide concepto técnico antes de discutir sanciones.`,
      fuentes: [
        { norma: "Ley 675 de 2001, arts. 15, 19 a 23, 35 y 46", url: URL_LEY_675_PDF },
        { norma: "Ley 675 de 2001, arts. 22 y 23 (texto consolidado)", url: "http://www.secretariasenado.gov.co/senado/basedoc/ley_0675_2001.html" },
        { norma: "Ley 2079 de 2021, art. 45 (fondo de imprevistos)", url: "https://leyonline.co/laws/ley-2079-de-2021/articulo-45-fondo-de-imprevistos" },
        { norma: "MinVivienda, concepto sobre póliza de zonas comunes", url: "https://minvivienda.gov.co/sites/default/files/conceptos_juridicos/poliza-zonas-comunes.pdf" },
        { norma: "DIAN, concepto 7653 de 2025 (IVA en parqueaderos)", url: "https://normograma.dian.gov.co/dian/compilacion/docs/oficio_dian_7653_2025.htm" },
      ],
    },
    {
      id: "mascotas-y-ruido",
      titulo: "Mascotas y ruido",
      resumen: "Qué puede exigir el conjunto, qué es inconstitucional y cuándo interviene la Policía.",
      contenido: `## Mascotas: lo que ya decidió la Corte
La sentencia **T-199 de 2026** revisó un manual que prohibía subir mascotas al ascensor y daba permisos excepcionales. La Corte ordenó
permitir el uso **sin autorización previa**, inaplicar esa regla y no imponer sanciones por ello.

**El conjunto no puede**
- Prohibir el tránsito o la permanencia de mascotas en zonas comunes, incluido el ascensor.
- Exigir permisos previos o discrecionales para usarlas.
- Aplicar una norma vieja del manual que diga lo contrario. El administrador debe dejar de aplicarla y pedir a la asamblea que la
  actualice.

**El conjunto sí puede exigir**
- **Traílla** a los perros en zonas comunes (art. 117 de la Ley 1801 de 2016).
- **Bozal** y el permiso correspondiente a los perros de **manejo especial**.
- Recoger los excrementos, cuidar la higiene y responder por los daños.
- Reglas razonables y proporcionadas de convivencia que apliquen igual para todos.

## Perros de manejo especial
- La Ley 2054 de 2020 cambió el nombre: ya no se dice «potencialmente peligrosos».
- El propietario o tenedor asume **toda la responsabilidad** por los daños que causen (art. 127 de la Ley 1801).
- El Decreto 380 de 2022 reglamentó el microchip y la **póliza de responsabilidad civil extracontractual**. Confirma con la alcaldía el
  registro y el permiso exigibles en el municipio.
- El art. 117 permite **prohibir la permanencia** de estos ejemplares por solicitud de un residente y decisión calificada de **tres
  cuartas partes** de la asamblea o de la junta directiva. Dada la jurisprudencia reciente, consulta a un abogado antes de votarlo.
- La **Ley 746 de 2002 está derogada**. No la cites.

## Ruido
- El art. 33 de la Ley 1801 de 2016, modificado por la **Ley 2450 de 2025**, cubre los ruidos de fiestas o reuniones que afecten la
  convivencia. La Policía puede desactivar temporalmente la fuente si el residente se niega a hacerlo.
- Las fuentes consultadas no coinciden en el tipo de multa vigente después de la reforma: **no des un valor**; remite al texto del
  artículo o a la inspección de Policía.
- Son **dos vías independientes**: la sanción interna del reglamento y la medida de Policía. No hay que agotar una para usar la otra.

## Qué hacer ante una queja
1. Registra fecha, hora, unidad y prueba. Protege la identidad de quien se queja si lo pide.
2. Si el ruido está ocurriendo, que portería haga un llamado cordial. Si sigue, que llamen a la Policía (línea 123).
3. Al día siguiente, envía un requerimiento escrito con la norma del reglamento y un plazo para corregir.
4. Si se repite, propón el comité de convivencia y, en paralelo, inicia el proceso sancionatorio.
5. No publiques en grupos el nombre ni el apartamento de la persona señalada.

## Otros temas de convivencia
Obras, basuras, uso de parqueaderos y alquiler de corta estancia dependen sobre todo del reglamento y de la norma local. Consulta el
reglamento cargado y, si no regula el caso, dilo: sin norma previa no hay sanción interna.`,
      fuentes: [
        { norma: "Corte Constitucional, sentencia T-199 de 2026", url: "https://www.corteconstitucional.gov.co/relatoria/2026/T-199-26.htm" },
        { norma: "Ley 1801 de 2016, arts. 33, 117 y 127", url: URL_LEY_1801 },
        { norma: "Ley 2054 de 2020, art. 10 (modifica el art. 117)", url: "https://leyes.co/se_modifica_la_ley_1801_de2016/10.htm" },
        { norma: "Decreto 380 de 2022", url: "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=183906" },
        { norma: "Ley 2450 de 2025 (ruido)", url: "https://www.alcaldiabogota.gov.co/sisjur/normas/Norma1.jsp?i=175161" },
        { norma: "Ley 746 de 2002 (nota de derogatoria)", url: "http://secretariasenado.gov.co/senado/basedoc/ley_0746_2002.html" },
      ],
    },
    {
      id: "peticiones-y-datos-personales",
      titulo: "Peticiones y datos personales",
      resumen: "Cuándo hay que responder, en cuánto tiempo y cómo tratar datos, cámaras y listas de morosos.",
      contenido: `## ¿La copropiedad debe responder derechos de petición?
**Sí, trátalo como obligatorio.** La sentencia **T-333 de 2018** ordenó a un condominio responder de fondo a un copropietario y aclaró que
la lista de organizaciones privadas del art. 32 de la Ley 1755 de 2015 no es cerrada. La sentencia C-318 de 2002 reconoce además las
peticiones de residentes que no son propietarios.

| Solicitud | Plazo |
|---|---|
| Petición general (queja, reclamo, solicitud) | **15 días hábiles** |
| Copia de documentos o información | **10 días hábiles** |
| Consulta | **30 días hábiles** |

La Ley 675 no fija un término propio para PQRS; el reglamento puede fijar uno más corto. Responder no es conceder: la respuesta debe
ser **de fondo, clara, completa y notificada**. Si se niega un documento por reserva, hay que citar la norma que la establece.

## Habeas data: consultas y reclamos (Ley 1581 de 2012)
| Trámite | Plazo | Prórroga, avisando antes con motivos |
|---|---|---|
| **Consulta** sobre los datos que tienen (art. 14) | 10 días hábiles | hasta 5 más |
| **Reclamo** para corregir, actualizar o suprimir (art. 15) | 15 días hábiles | hasta 8 más |

Si el reclamo llega incompleto, se pide completarlo en los 5 días siguientes a su recepción.

## Obligaciones de la copropiedad como responsable
La SIC ha dicho que edificios y conjuntos son **responsables del tratamiento** de los datos de residentes, visitantes y empleados. Deben:
1. Tener una política de tratamiento y un aviso de privacidad.
2. Pedir autorización e informar para qué se usan los datos.
3. Recoger solo lo necesario. En portería, evita retener documentos y tomar datos que no se usan.
4. Firmar con la empresa de vigilancia o de software el encargo de tratamiento.
5. Guardar los datos con seguridad y borrarlos cuando ya no se necesiten.

El Registro Nacional de Bases de Datos aplica a sociedades y entidades sin ánimo de lucro con activos superiores a 100.000 UVT. Si el
conjunto se acerca a esa cifra, confirma con la SIC si debe inscribirse.

## Cámaras
- Avisos visibles en porterías, ascensores y garajes, con el responsable, la finalidad, los derechos y dónde está la política.
- No se instalan donde invadan la intimidad, como baños o vestidores, ni apuntando al interior de las viviendas.
- Las imágenes no se comparten en grupos. Se entregan al titular o a la autoridad, protegiendo a terceros.
- Fija en la política cuánto tiempo se conservan. No se verificó un plazo único obligatorio en la ley.

## Lista de morosos
La sentencia **C-328 de 2019** avaló publicarla **dentro** del conjunto, mientras dure la mora. Condiciones: información cierta, sin datos
sensibles ni detalles privados, y en lugares sin tránsito constante de visitantes (art. 30 de la Ley 675). Eso **no** autoriza a enviarla
por WhatsApp, redes o correo masivo. La doctrina recomienda además que la asamblea haya aprobado la publicación y avisar antes al deudor.

## Reportar a centrales de riesgo
La Ley 1266 de 2008 exige avisar al deudor y esperar **20 días calendario** antes del reporte negativo. No se verificó cómo aplica a
las copropiedades: consulta a un abogado antes de reportar.`,
      fuentes: [
        { norma: "Ley 1755 de 2015, arts. 14 y 32", url: "http://www.secretariasenado.gov.co/senado/basedoc/ley_1755_2015.html" },
        { norma: "Corte Constitucional, sentencia T-333 de 2018", url: "https://www.corteconstitucional.gov.co/relatoria/2018/t-333-18.htm" },
        { norma: "Corte Constitucional, sentencia SU-184 de 2025 (términos en días hábiles)", url: "https://www.corteconstitucional.gov.co/relatoria/2025/SU184-25.htm" },
        { norma: "Ley 1581 de 2012, arts. 14 y 15", url: "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=49981" },
        { norma: "SIC, Guía de datos personales en la propiedad horizontal", url: "https://www.sic.gov.co/slider/superindustria-lanza-la-gu%C3%ADa-para-el-tratamiento-de-datos-personales-en-la-propiedad-horizontal" },
        { norma: "SIC, concepto 23-281341 de 2023 (cámaras y avisos)", url: "https://www.sic.gov.co/sites/default/files/concepto-boletin-juridico/23281341.pdf" },
        { norma: "SIC, preguntas frecuentes del RNBD", url: "https://sic.gov.co/preguntas-frecuentes-rnbd" },
        { norma: "Corte Constitucional, sentencia C-328 de 2019", url: URL_C_328_19 },
        { norma: "Ley 1266 de 2008, art. 12", url: "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=34488" },
      ],
    },
  ],
};
