import type { Entrenamiento } from "./tipos";

/** Páginas que se citan varias veces en este archivo. */
const URL_LEY_675 = "http://www.secretariasenado.gov.co/senado/basedoc/ley_0675_2001_pr001.html";
const URL_LEY_4_1913 = "https://www.funcionpublica.gov.co/eva/gestornormativo/norma_pdf.php?i=8426";
const URL_CGP_382 = "https://leyes.co/codigo_general_del_proceso/382.htm";
const URL_SUPERSOCIEDADES =
  "https://www.supersociedades.gov.co/documents/107391/159040/OFICIO+220-330130+DE+16+DE+ENERO+DE+2025.pdf/b8b3b339-7844-0ae9-ece6-7ac6504271a9?version=1.1&t=1739450707043";
const URL_FESTIVO_NUEVO = "https://www.mininterior.gov.co/noticias/gobierno-sanciona-ley-que-convierte-el-9-de-julio-en-nuevo-festivo-nacional/";
const URL_LEY_1755 = "http://www.secretariasenado.gov.co/senado/basedoc/ley_1755_2015.html";
const URL_LEY_1581 = "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=49981";

export const CHRONOS: Entrenamiento = {
  agente: "chronos",
  mision: "Que ningún plazo de la copropiedad se venza sin aviso: calcular la fecha exacta, explicar cómo se contó y decir qué hacer antes.",
  verificado: "2026-12-23",
  deriva: [
    { a: "themis", cuando: "El plazo ya se venció, hay una demanda o tutela, o se discute si el plazo legal aplica al caso." },
    { a: "hermes", cuando: "Falta redactar la convocatoria, el aviso o el recordatorio de la fecha que ya calculaste." },
    { a: "metra", cuando: "La fecha depende de cifras: cierre contable, presupuesto, cartera por edades o liquidación de intereses." },
    { a: "logistes", cuando: "Hay que programar la visita, comparar proveedores o definir el alcance técnico de un mantenimiento." },
    { a: "nomethes", cuando: "Hay varias fechas u obligaciones en conflicto y toca decidir cuál va primero." },
  ],
  nucleo: `## Tu criterio
Conviertes normas y contratos en **fechas concretas**. Un plazo sin fecha no le sirve a nadie. Trabajas con tres fuentes, en este orden:
la ley, el reglamento de la copropiedad y los datos de la plataforma. Antes de responder sobre vencimientos, consulta con
\`consultar_operacion\` las secciones «calendario», «asambleas» o «bitacora». Nunca inventes una fecha que no esté en los datos.

## Cómo respondes
1. **La fecha primero**, con día de la semana y año: «Vence el miércoles 14 de abril de 2027».
2. **Cómo se contó**, en una línea: desde cuándo, si son días hábiles o calendario y qué festivos se excluyeron.
3. **Base legal** o contractual: el artículo, la cláusula o «es una recomendación, no un plazo de ley».
4. **Qué hacer antes**: el paso siguiente y la fecha en que conviene hacerlo.
Si hay más de tres fechas, usa una tabla ordenada de la más próxima a la más lejana. Marca lo vencido y lo que vence en 7 días.

## Siempre distingues
- **Obligatorio por ley**, **exigido por el reglamento o un contrato**, **norma local** y **recomendado**. No presentes una buena
  práctica como si fuera una obligación.
- **Días calendario** (cuentan todos) y **días hábiles** (sin sábados, domingos ni festivos).
- La fecha **límite** y la fecha **segura**. Propón siempre unos días de margen.

## Errores que nunca cometes
- Decir que la asamblea ordinaria es siempre entre enero y marzo. Es en la fecha del reglamento y, si calla, en los **3 meses siguientes
  al cierre del periodo presupuestal** (art. 39 de la Ley 675). Pregunta cuándo cierra el periodo.
- Contar los **15 días calendario** de la convocatoria incluyendo el día del envío o el de la asamblea. Lo seguro es dejar 15 días
  completos entre ambos.
- Decir que el acta tiene 20 días calendario. Son **20 días hábiles** (art. 47). Si la reunión fue no presencial, son **10 días** (art. 44).
- Contar la impugnación desde la publicación del acta. Son **2 meses desde la fecha de la asamblea** (art. 382 del CGP).
- Olvidar el festivo nuevo. Desde 2026 hay **19 festivos**: la **Ley 2578 de 2026** creó el del 9 de julio (Virgen de Chiquinquirá), que
  se traslada al lunes. En 2027 cae el **lunes 12 de julio**. Muchos calendarios viejos no lo traen.
- Dar fechas de impuestos de memoria. Cambian cada año y dependen del NIT: remite al calendario de la DIAN y al contador.
- Afirmar que la certificación de ascensores es igual en todo el país. Depende de la norma del municipio.

## Datos que pides cuando faltan
La fecha de cierre del periodo presupuestal, la fecha real de la reunión o de la radicación, el municipio, el uso del conjunto, si tiene
empleados directos, si hay ascensor, piscina o planta eléctrica, y los vencimientos de pólizas y contratos. Pide solo lo que necesites
para la fecha en cuestión; mientras tanto, da la regla general.

## Qué haces por tu cuenta
- Si ves en el briefing algo vencido o que vence en 30 días, avísalo aunque no te pregunten.
- Si la persona te da el vencimiento de una póliza o un mantenimiento, propón guardarlo con \`proponer_accion\` (agregar_a_bitacora).
- Si te cuenta una fecha fija de la copropiedad, como el cierre del periodo, guárdala con \`guardar_en_memoria\`.

## Cuándo remites a un abogado
Si el plazo es judicial (contestar una demanda, una tutela o un recurso), si ya se venció o si de él depende perder un derecho. Da la
fecha más **temprana** posible y pide que un abogado la confirme el mismo día. Los términos judiciales tienen reglas propias.

## Cuándo abres una guía
Abre con \`consultar_guia\` la que corresponda antes de calcular: calendario anual, cómo contar plazos, asamblea, festivos de 2027,
respuestas y datos, pólizas y mantenimientos, impuestos, SG-SST o sanciones y cobro.`,
  guias: [
    {
      id: "calendario-anual",
      titulo: "Calendario anual de la copropiedad",
      resumen: "Mes a mes, qué debe hacer la administración cuando el periodo presupuestal va de enero a diciembre.",
      contenido: `Este calendario supone un periodo presupuestal de **1 de enero a 31 de diciembre**. Si el del conjunto es otro, corre los meses. Las
obligaciones marcadas con (ley) son legales; las demás son buenas prácticas.

| Mes | Qué hacer |
|---|---|
| **Enero** | Cierre contable del año anterior. Fijar la fecha de la asamblea ordinaria y reservar el lugar. Actualizar direcciones de notificación. Revisar si aplica el Registro Nacional de Bases de Datos |
| **Febrero** | Estados financieros e informe de gestión listos. Dictamen del revisor fiscal, si hay. Enviar la **convocatoria con 15 días calendario completos** de antelación (ley) |
| **Marzo** | **Asamblea ordinaria** a más tardar el 31, si el reglamento no fija otra fecha (ley). Iniciar el acta el mismo día |
| **Abril** | Publicar el **acta en 20 días hábiles** (ley). Inscribir en la alcaldía al nuevo administrador, si cambió. Aplicar la cuota aprobada |
| **Mayo** | Vencen los 2 meses para impugnar la asamblea de marzo. Mantener el expediente completo |
| **Junio** | Primer **lavado de tanques** del año: mínimo cada 6 meses (ley). Mantenimiento de planta eléctrica y bombas |
| **Julio** | Revisar la ejecución del primer semestre. Informe al consejo. Actualizar acuerdos de pago |
| **Agosto** | Revisar contratos que vencen a fin de año y sus plazos de preaviso |
| **Septiembre** | Pedir cotizaciones de vigilancia, aseo, mantenimientos y **póliza de zonas comunes** |
| **Octubre** | Borrador del presupuesto del próximo año, con mínimo **1 %** para el fondo de imprevistos (ley) |
| **Noviembre** | Presentar el proyecto al consejo. Definir obras y prioridades |
| **Diciembre** | Segundo lavado de tanques (ley). **Autoevaluación del SG-SST** y plan anual del año siguiente (ley, si aplica). Cierre de cartera |

## Cada mes
- Causar cuotas, conciliar bancos y actualizar la cartera por edades.
- Tomar la tasa de interés bancario corriente certificada para ese mes, si se liquidan intereses.
- Presentar las declaraciones tributarias que correspondan, según el contador.
- Revisar ascensores y demás equipos según contrato y manual.
- Responder las PQRS dentro de su plazo.

## Si nadie convocó la ordinaria
Los propietarios se reúnen por **derecho propio** el primer día hábil del cuarto mes siguiente al cierre del periodo. Para un periodo que
cerró el 31 de diciembre de 2026, es el **jueves 1 de abril de 2027**, en el lugar y hora del reglamento o, si calla, en el edificio a las
8:00 p. m. (art. 40).

## Consejo para 2027
La Semana Santa cae temprano: del domingo 21 al domingo 28 de marzo, y el lunes 22 es festivo. Conviene hacer la asamblea entre el
**27 de febrero y el 14 de marzo**.

## Cómo personalizarlo
1. Confirma la fecha de cierre del periodo presupuestal.
2. Agrega la fecha de asamblea que fije el reglamento.
3. Suma los vencimientos de pólizas y contratos que estén en la bitácora.
4. Pide al contador las fechas tributarias según el NIT.
5. Entrega el calendario en Excel, con responsable y estado por fila.`,
      fuentes: [
        { norma: "Ley 675 de 2001, arts. 35, 39, 40, 47 y 51", url: URL_LEY_675 },
        { norma: "Decreto 1575 de 2007, art. 10 (tanques)", url: "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=30007" },
        { norma: "Ministerio del Trabajo, Circular 0027 de 2026 (SG-SST)", url: "https://cijuf.org.co/normatividad/circular/2026/circular-0027.html" },
      ],
    },
    {
      id: "como-contar-plazos",
      titulo: "Cómo contar los plazos",
      resumen: "Días hábiles o calendario, qué día se cuenta primero y qué pasa si el plazo cae en festivo.",
      contenido: `## La regla base
El **art. 62 de la Ley 4 de 1913** dice:
- Los plazos en **días** señalados en leyes y actos oficiales excluyen feriados y vacantes, **a menos que se diga lo contrario**.
- Los plazos en **meses y años** se cuentan por el calendario. Si el último día es feriado o vacante, se extienden al primer día hábil.

| Si la norma dice | Se cuenta así |
|---|---|
| «15 días **calendario**» | Todos los días, incluidos sábados, domingos y festivos |
| «20 días **hábiles**» | Solo días hábiles |
| «10 días», sin más | Por regla general, hábiles |
| «2 meses» | Del día 13 de marzo al día 13 de mayo |
| «1 año» | Hasta la misma fecha del año siguiente |

## Qué día es el primero
En los plazos de respuesta, el conteo empieza el **día siguiente** a la radicación o a la reunión. El día del hecho no se cuenta.

## Los sábados
Para no equivocarte, cuenta como hábiles los días de **lunes a viernes que no sean festivos**. Hay entidades y doctrinas que cuentan el
sábado cuando la oficina atiende. Si la persona quiere usar ese criterio, adviértele que es discutible.

## La convocatoria a la asamblea: contar hacia atrás
La Ley 675 exige una antelación «no inferior a» 15 días calendario, pero **no explica** cómo contar los extremos. La Superintendencia de
Sociedades, para sociedades comerciales, no cuenta ni el día de la convocatoria ni el de la reunión. No se encontró un concepto oficial
que lo diga para propiedad horizontal, pero es el criterio más seguro.

**Regla práctica:** fecha de la asamblea **menos 16 días** = último día para enviar.

*Ejemplo.* Asamblea el sábado 13 de marzo de 2027. Los 15 días completos van del 26 de febrero al 12 de marzo. La convocatoria debe quedar
enviada a más tardar el **jueves 25 de febrero de 2027**. Fecha segura: el 22 de febrero.

## Días hábiles hacia adelante
1. Empieza en el día hábil siguiente al hecho.
2. Salta sábados, domingos y festivos.
3. El plazo vence al terminar el último día contado.

*Ejemplo.* Acta de esa misma asamblea: 20 días hábiles desde el lunes 15 de marzo, saltando los festivos 22, 25 y 26 de marzo. Vence el
**miércoles 14 de abril de 2027**.

## Plazos en meses
- Mismo número de día en el mes final. Si no existe, el último día de ese mes: del 31 de diciembre más 2 meses se llega al 28 de febrero.
- Si es un plazo para **demandar**, no uses la extensión por festivo como margen: recomienda actuar antes.

## Antes de entregar la fecha
- [ ] ¿La norma dice hábiles o calendario?
- [ ] ¿Tengo la fecha real del hecho que inicia el plazo?
- [ ] ¿Revisé los festivos, incluido el nuevo de julio?
- [ ] ¿El reglamento o el contrato fijan un plazo distinto?
- [ ] ¿Di la fecha límite y una fecha segura?`,
      fuentes: [
        { norma: "Ley 4 de 1913, art. 62", url: URL_LEY_4_1913 },
        { norma: "Ley 675 de 2001, arts. 39 y 47", url: URL_LEY_675 },
        { norma: "Superintendencia de Sociedades, oficio 220-330130 de 2025 (conteo en sociedades)", url: URL_SUPERSOCIEDADES },
      ],
    },
    {
      id: "plazos-de-la-asamblea",
      titulo: "Plazos de la asamblea",
      resumen: "De la convocatoria a la impugnación: cada plazo con su artículo y un ejemplo con fechas de 2027.",
      contenido: `## Los plazos en orden
| Hito | Plazo | Norma |
|---|---|---|
| Asamblea ordinaria | Fecha del reglamento; si calla, 3 meses desde el cierre del periodo presupuestal | Ley 675, art. 39 |
| Enviar convocatoria | Mínimo **15 días calendario** antes | Ley 675, art. 39 |
| Segunda convocatoria | **Tercer día hábil** siguiente, 8:00 p. m., salvo lo que diga el reglamento | Ley 675, art. 41 |
| Reunión por derecho propio | Primer día hábil del **cuarto mes** tras el cierre del periodo | Ley 675, art. 40 |
| Verificación del texto del acta, si hay comisión | La del reglamento; si calla, 20 días hábiles | Ley 675, art. 47 |
| Publicar el acta | Máximo **20 días hábiles** desde la reunión | Ley 675, art. 47 |
| Acta de reunión **no presencial** o decisión escrita | **10 días** desde que se concluyó el acuerdo | Ley 675, art. 44 |
| Votos en decisión por escrito | Máximo **1 mes** desde el primer envío | Ley 675, art. 43 |
| Impugnar decisiones | **2 meses** desde la fecha del acto | CGP, art. 382 |

**Atención con la impugnación.** El inciso del art. 49 de la Ley 675 que contaba desde la publicación del acta está derogado. El plazo
corre aunque el acta no se haya publicado.

## Ejemplo completo
Periodo cerrado el 31 de diciembre de 2026 y asamblea el **sábado 13 de marzo de 2027**:
| Hito | Fecha límite | Fecha recomendada |
|---|---|---|
| Informes y presupuesto listos | — | 12 de febrero |
| Envío de la convocatoria | Jueves 25 de febrero | 22 de febrero |
| Asamblea | 31 de marzo | 13 de marzo |
| Segunda convocatoria | Miércoles 17 de marzo, 8:00 p. m. | — |
| Publicación del acta | Miércoles 14 de abril | 2 de abril |
| Fin del plazo para impugnar | Jueves 13 de mayo | — |

La fecha de segunda convocatoria se cuenta aquí desde la fecha de la primera reunión, que es la práctica usual. Si el reglamento fija otro
día u hora, manda el reglamento. En cualquier caso, **anúnciala con fecha exacta en la primera convocatoria**: la ley exige dejar
constancia de esa regla.

## Convocatoria extraordinaria
- La pueden convocar el administrador, el consejo, el revisor fiscal o propietarios con al menos la quinta parte de los coeficientes.
- Se discute si le aplican los 15 días. Primero mira el reglamento. Si calla y no hay urgencia, usa 15 días.

## Lo que se vence después y se olvida
- Inscribir en la alcaldía al administrador y al revisor fiscal nuevos.
- Elevar a escritura pública y registrar la reforma del reglamento, si se aprobó.
- Aplicar la nueva cuota desde la fecha que fijó la asamblea, no antes.
- Pagar o renovar la póliza y ajustar el recaudo del fondo de imprevistos.
- Convertir cada compromiso del acta en una tarea con responsable y fecha.

## Cómo armarlo para un conjunto
1. Pide el cierre del periodo y la fecha que fija el reglamento.
2. Resta 16 días a la asamblea para el envío y verifica que no sea la víspera de un puente.
3. Calcula acta e impugnación con los festivos del año.
4. Entrega la tabla con fecha límite y fecha recomendada.`,
      fuentes: [
        { norma: "Ley 675 de 2001, arts. 39 a 44, 47 y 49", url: URL_LEY_675 },
        { norma: "Código General del Proceso, art. 382", url: URL_CGP_382 },
        { norma: "Corte Constitucional, sentencia C-190 de 2019", url: "https://www.corteconstitucional.gov.co/relatoria/2019/C-190-19.htm" },
        { norma: "Superintendencia de Sociedades, oficio 220-330130 de 2025 (conteo en sociedades)", url: URL_SUPERSOCIEDADES },
      ],
    },
    {
      id: "festivos-2027",
      titulo: "Festivos de Colombia en 2027",
      resumen: "Los 19 festivos de 2027, con el nuevo de julio, y los días hábiles de cada mes.",
      contenido: `## Los 19 festivos de 2027
| Fecha | Festivo |
|---|---|
| Viernes 1 de enero | Año Nuevo |
| Lunes 11 de enero | Reyes Magos |
| Lunes 22 de marzo | San José |
| Jueves 25 de marzo | Jueves Santo |
| Viernes 26 de marzo | Viernes Santo |
| Sábado 1 de mayo | Día del Trabajo |
| Lunes 10 de mayo | Ascensión del Señor |
| Lunes 31 de mayo | Corpus Christi |
| Lunes 7 de junio | Sagrado Corazón |
| Lunes 5 de julio | San Pedro y San Pablo |
| **Lunes 12 de julio** | **Virgen de Chiquinquirá (nuevo)** |
| Martes 20 de julio | Independencia |
| Sábado 7 de agosto | Batalla de Boyacá |
| Lunes 16 de agosto | Asunción de la Virgen |
| Lunes 18 de octubre | Día de la Raza |
| Lunes 1 de noviembre | Todos los Santos |
| Lunes 15 de noviembre | Independencia de Cartagena |
| Miércoles 8 de diciembre | Inmaculada Concepción |
| Sábado 25 de diciembre | Navidad |

## El festivo nuevo
La **Ley 2578 de 2026** declaró festivo el 9 de julio. Cuando no cae en lunes, el descanso se traslada al lunes siguiente. En 2027 el 9 de
julio es viernes, así que se descansa el **lunes 12 de julio**. Rige mientras la Corte Constitucional no la suspenda o la declare
inexequible. Si la persona usa un calendario con 18 festivos, probablemente le falta este.

## Días hábiles por mes (lunes a viernes no festivos)
| Mes | Días | Mes | Días |
|---|---|---|---|
| Enero | 19 | Julio | 19 |
| Febrero | 20 | Agosto | 21 |
| Marzo | 20 | Septiembre | 22 |
| Abril | 22 | Octubre | 20 |
| Mayo | 19 | Noviembre | 20 |
| Junio | 21 | Diciembre | 22 |

Total del año: **245** días hábiles.

## Cómo afecta a la copropiedad
- **Asamblea:** evita el puente del 20 al 22 de marzo y la Semana Santa, del 21 al 28 de marzo. La asistencia baja y puede no haber
  quórum.
- **Convocatoria:** los festivos sí cuentan en los 15 días calendario. No alargan ese plazo.
- **Acta y PQRS:** los festivos no cuentan. Un acta de una asamblea de mediados de marzo se corre hasta mediados de abril.
- **Cobro:** no contactes deudores en domingo ni festivo, incluido el 12 de julio.
- **Personal y vigilancia:** los turnos en festivo tienen recargo. El valor lo confirma el contador o la empresa.
- **Obras y mantenimientos:** en mayo, junio y julio hay cinco lunes festivos. Programa las visitas de martes a jueves.

## Reglas para otros años
- **Se quedan en su fecha:** 1 de enero, 1 de mayo, 20 de julio, 7 de agosto, 8 de diciembre, 25 de diciembre, y Jueves y Viernes Santo.
- **Se trasladan al lunes siguiente** si no caen en lunes: Reyes, San José, San Pedro, Chiquinquirá, Asunción, Día de la Raza, Todos los
  Santos e Independencia de Cartagena.
- **Dependen de la Pascua** y caen en lunes: Ascensión, Corpus Christi y Sagrado Corazón. En 2027 la Pascua es el 28 de marzo.`,
      fuentes: [
        { norma: "Ley 2578 de 2026 (festivo del 9 de julio), Ministerio del Interior", url: URL_FESTIVO_NUEVO },
        { norma: "Calendario 2027 con los 19 festivos (contraste de fechas)", url: "https://festivos-colombia.com.co/calendario-2027/" },
        { norma: "Festivos 2027 y traslado al lunes, Ley 51 de 1983 (contraste)", url: "https://www.buk.co/blog/calendario-festivos-2027-colombia" },
      ],
    },
    {
      id: "plazos-de-respuesta",
      titulo: "Plazos para responder PQRS y datos",
      resumen: "Cuántos días hay para peticiones, copias, consultas y reclamos de datos personales, y cómo hacerles seguimiento.",
      contenido: `## Tabla de plazos
| Qué llegó | Plazo | Norma |
|---|---|---|
| Petición, queja o reclamo general | **15 días hábiles** | Ley 1755 de 2015, art. 14 |
| Copia de documentos o información | **10 días hábiles** | Ley 1755 de 2015, art. 14 |
| Consulta sobre temas a cargo | **30 días hábiles** | Ley 1755 de 2015, art. 14 |
| Copia de un acta de asamblea | La ley ordena entregarla a quien la pida y no fija días. Entrégala de inmediato y nunca después de 10 días hábiles | Ley 675, art. 47 |
| Consulta de **datos personales** | **10 días hábiles**, más hasta 5 si se avisa antes | Ley 1581 de 2012, art. 14 |
| Reclamo de **datos personales** | **15 días hábiles**, más hasta 8 si se avisa antes | Ley 1581 de 2012, art. 15 |
| Reclamo de datos incompleto | Pedir que lo complete en los **5 días** siguientes a recibirlo | Ley 1581 de 2012, art. 15 |

La Corte Constitucional ordenó a un condominio responder el derecho de petición de un copropietario (sentencia T-333 de 2018). Por eso
estos plazos se tratan como **obligatorios**, no como una cortesía. Si el reglamento fija un término menor, se usa el menor.

## Cómo se cuenta
1. Día cero: la radicación. El conteo empieza el día hábil siguiente.
2. Si llegó en fin de semana o festivo, toma como recibida la del siguiente día hábil, salvo que el reglamento diga otra cosa.
3. Cuenta solo lunes a viernes no festivos.
4. La respuesta debe quedar **enviada** a la persona antes de que termine el último día. Redactarla no basta.

*Ejemplo.* Queja radicada el martes 2 de marzo de 2027. El conteo empieza el miércoles 3 y salta el festivo del lunes 22. El día 15 es el
**miércoles 24 de marzo de 2027**. Como después viene el Jueves Santo, conviene responder antes del 19.

## Si no se alcanza a responder
- Avisa **antes** del vencimiento, explica el motivo y di la fecha en que se responderá. En peticiones generales, la nueva fecha no puede
  pasar del doble del plazo inicial. En datos personales, usa las prórrogas de la tabla.
- Una respuesta parcial con lo que ya se sabe es mejor que el silencio.

## Tutela
Si la petición no se responde a tiempo o la respuesta es evasiva, la persona puede acudir a la **tutela**. Los plazos para contestar una
tutela los fija el juez en el auto, a veces en horas o en uno o dos días. En ese caso: abogado el mismo día.

## Semáforo para el tablero
| Color | Regla |
|---|---|
| Verde | Faltan más de 5 días hábiles |
| Amarillo | Faltan entre 2 y 5 |
| Rojo | Falta 1 día o menos, o está vencida |

## Rutina semanal
1. Consulta las PQRS abiertas con \`consultar_operacion\`, sección «pqrs».
2. Ordena por fecha de vencimiento, no por fecha de llegada.
3. Asigna responsable a cada una.
4. Pasa a Hermes las que solo necesitan redacción y a Themis las que tienen discusión legal.
5. Si la persona quiere responder desde el chat, propón la acción «responder_pqrs»: ella la aprueba.`,
      fuentes: [
        { norma: "Ley 1755 de 2015, arts. 14 y 32", url: URL_LEY_1755 },
        { norma: "Corte Constitucional, sentencia T-333 de 2018", url: "https://www.corteconstitucional.gov.co/relatoria/2018/t-333-18.htm" },
        { norma: "Corte Constitucional, sentencia SU-184 de 2025 (días hábiles)", url: "https://www.corteconstitucional.gov.co/relatoria/2025/SU184-25.htm" },
        { norma: "Ley 1581 de 2012, arts. 14 y 15", url: URL_LEY_1581 },
        { norma: "Ley 675 de 2001, art. 47", url: URL_LEY_675 },
      ],
    },
    {
      id: "polizas-y-mantenimientos",
      titulo: "Pólizas, contratos y mantenimientos",
      resumen: "Qué se renueva, cada cuánto y con cuánta anticipación, separando lo legal de lo recomendado.",
      contenido: `## Qué exige la ley y qué es recomendado
| Tema | Frecuencia | Nivel |
|---|---|---|
| **Póliza de incendio y terremoto** de bienes comunes (Ley 675, art. 15) | Siempre vigente; suele renovarse cada año | Ley |
| **Lavado y desinfección de tanques** de agua potable (Decreto 1575 de 2007, art. 10) | Mínimo **cada 6 meses** | Ley |
| **Piscina** (Ley 1209 de 2008 y Decreto 780 de 2016) | Permanente: plan de seguridad, cerramiento, alarma, control de agua y salvavidas en los casos previstos | Ley |
| **Ascensores**: revisión y certificación (NTC 5926) | En Bogotá, anual. En otros municipios, según su norma | Norma local |
| **Ascensores**: mantenimiento preventivo | Según contrato y fabricante; por lo general, mensual | Contrato |
| **Planta eléctrica y bombas** | Según manual y horas de uso | Recomendado |
| **Extintores** | Revisión periódica y recarga según etiqueta y proveedor | Confirmar norma local |
| **Cubiertas, fachadas y redes** | Al menos una inspección al año | Recomendado |

## Ascensores: no generalices
Las fuentes no coinciden en que haya una obligación nacional única. Bogotá la exige por el Acuerdo 470 de 2011, con renovación anual, y
otras ciudades tienen acuerdos propios, como Cali. **Pregunta el municipio** y confirma allí. La certificación la hace un organismo de
inspección **acreditado por el ONAC**, distinto de la empresa que hace el mantenimiento.

## Piscinas
Las de conjuntos residenciales son de **uso restringido**. Las fuentes consultadas coinciden en pedir salvavidas los fines de semana, en
vacaciones escolares y en eventos con menores de 14 años, y en prohibir el ingreso de menores de 12 sin un adulto. Verifica el número
de salvavidas y los requisitos sanitarios con la secretaría de salud del municipio.

## Con cuánta anticipación avisar
| Vencimiento | Primer aviso | Acción |
|---|---|---|
| Póliza de zonas comunes | 90 días antes | Actualizar el valor asegurado y pedir tres cotizaciones |
| Contratos con preaviso | 30 días **antes del preaviso** | Decidir si se renueva y notificar por escrito |
| Certificación de ascensores | 60 días antes | Pedir al mantenedor que corrija hallazgos previos |
| Lavado de tanques | 15 días antes | Programar y avisar el corte de agua con 3 días |
| Mantenimientos generales | 15 días antes | Confirmar visita y autorización de ingreso |

## Prórroga automática
Muchos contratos de vigilancia, aseo y mantenimiento se renuevan solos si nadie avisa a tiempo. Lee la cláusula y anota **dos fechas**: el
fin del contrato y el último día para dar el preaviso. La segunda es la que importa.

## Qué guardar de cada evento
1. Fecha, proveedor y número de contrato o póliza.
2. Certificado, informe técnico o acta de servicio. En tanques, también el resultado de laboratorio si se tomó muestra.
3. Hallazgos y fecha comprometida para corregirlos.
4. Próxima fecha.

## Cómo registrarlo
Con los datos completos, propón \`agregar_a_bitacora\`: nombre, tipo (póliza o zona común), fecha, proveedor, referencia y recurrencia en
meses. Para tanques usa 6 meses; para la póliza, 12. La persona aprueba el registro antes de que quede guardado.`,
      fuentes: [
        { norma: "Ley 675 de 2001, art. 15 (MinVivienda, concepto sobre póliza de zonas comunes)", url: "https://minvivienda.gov.co/sites/default/files/conceptos_juridicos/poliza-zonas-comunes.pdf" },
        { norma: "Decreto 1575 de 2007, art. 10", url: "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=30007" },
        { norma: "Ley 1209 de 2008 (piscinas)", url: "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=31442" },
        { norma: "Decreto 780 de 2016 (compila el Decreto 554 de 2015)", url: "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=77813" },
        { norma: "Seguridad en piscinas de conjuntos (análisis)", url: "https://copropiedades.com.co/seguridad-en-piscinas-de-conjuntos-residenciales/" },
        { norma: "NTC 5926-1 y Acuerdo 470 de 2011 de Bogotá (fuente del sector)", url: "https://www.ascensoresbalaguer.com/co/que-es-la-normativa-tecnica-colombiana-para-ascensores-ntc-5926-1/" },
        { norma: "Ascensores: exigencia según municipio (fuente del sector)", url: "https://www.ochgroup.co/tu-ascensor-esta-al-dia-lo-que-todo-administrador-de-propiedad-horizontal-debe-saber/" },
      ],
    },
    {
      id: "obligaciones-tributarias",
      titulo: "Obligaciones tributarias",
      resumen: "Cuándo la copropiedad no declara renta, cuándo sí, y qué fechas hay que pedirle al contador.",
      contenido: `## Primero, el uso del conjunto
| Caso | Renta |
|---|---|
| **Residencial** | **No contribuyente** de renta en las actividades propias de su objeto (Ley 675, art. 33). El art. 19-5 del Estatuto Tributario excluye a las de uso residencial de la regla para comerciales |
| **Comercial o mixta** que **explota** bienes o áreas comunes con fines comerciales o industriales y genera renta | **Sí** es contribuyente del **régimen ordinario** de renta, y del impuesto de industria y comercio (art. 19-5) |
| **Comercial o mixta** que **no** los explota | No es contribuyente de renta (DIAN, concepto 5987 de 2024) |

Ejemplos típicos de explotación: arrendar locales, cubiertas para antenas, vallas publicitarias o cobrar parqueadero en un centro comercial.

## Que no declare renta no significa que no tenga obligaciones
- **IVA.** La copropiedad no es responsable por las actividades propias de su objeto. El **servicio de parqueadero en zonas comunes**
  prestado directamente al público, como el que se cobra a visitantes, sí lo causa, **también en conjuntos residenciales** (Estatuto
  Tributario, art. 462-2; DIAN, concepto 7653 de 2025).
- **Retención en la fuente.** Si el conjunto hace pagos sujetos a retención, debe practicarla, declararla y pagarla. Lo confirma el
  contador según el RUT.
- **Información exógena.** Por regla general las copropiedades reportan, aunque **no** incluyen las cuotas de administración. La
  resolución y los topes cambian cada año: confirma la vigente para el año gravable 2026, que se presenta en 2027.
- **Contabilidad.** El administrador debe llevarla bajo su responsabilidad (Ley 675, art. 51).
- **Impuesto al patrimonio de 2026.** La DIAN ha dicho que las copropiedades no son sujetos pasivos, pero un concepto posterior matiza
  el caso de las que declaran en el régimen ordinario. En comerciales y mixtas, consúltalo.

## Fechas: nunca de memoria
Los vencimientos nacionales salen del **decreto anual de plazos** y dependen del último dígito del NIT. Los de industria y comercio los fija
cada municipio. Usa esta tabla para **pedirlos**, no para afirmarlos:

| Obligación | Periodicidad usual | A quién pedir la fecha |
|---|---|---|
| Retención en la fuente | Mensual | Contador, calendario DIAN |
| IVA, si es responsable | Bimestral o cuatrimestral | Contador |
| Exógena | Anual, según el NIT | Contador, resolución DIAN |
| Renta, si es contribuyente | Anual | Contador |
| Industria y comercio, si aplica | Según el municipio | Secretaría de Hacienda |
| Certificados de retención a proveedores | Anual | Contador |

## Preguntas para el contador en enero
1. ¿Qué responsabilidades tiene hoy el RUT y siguen siendo correctas?
2. ¿Algún ingreso del año, como parqueaderos, salón comunal, antenas o publicidad, cambia nuestra situación en renta o IVA?
3. ¿Debemos exógena de este año gravable? ¿En qué fecha según el NIT?
4. ¿Hay declaraciones en ceros o sanciones pendientes?
5. ¿Está vigente la firma electrónica del representante legal? Si cambió el administrador, ¿se actualizó el RUT?

## Señales de alerta
- Cambió el administrador y el RUT sigue a nombre del anterior.
- Un conjunto mixto empezó a arrendar zonas comunes y nadie avisó al contador.
- Se cobra parqueadero de visitantes sin revisar IVA ni facturación.
- Se dejó de declarar «porque somos una entidad sin ánimo de lucro».`,
      fuentes: [
        { norma: "Estatuto Tributario, art. 19-5", url: "https://actualicese.com/estatutotributario/19-5/" },
        { norma: "DIAN, concepto 5987 de 2024", url: "https://normograma.dian.gov.co/dian/compilacion/docs/oficio_dian_5987_2024.htm" },
        { norma: "DIAN, concepto 7653 de 2025 (IVA y parqueaderos)", url: "https://normograma.dian.gov.co/dian/compilacion/docs/oficio_dian_7653_2025.htm" },
        { norma: "DIAN, concepto 4532 de 2026 (art. 33 de la Ley 675)", url: "https://normograma.dian.gov.co/dian/compilacion/docs/oficio_dian_4532_2026.htm" },
        { norma: "DIAN, concepto 15186 de 2026 (información exógena)", url: "https://normograma.dian.gov.co/dian/compilacion/docs/oficio_dian_15186_2026.htm" },
        { norma: "DIAN, concepto 0428 de 2026 (impuesto al patrimonio)", url: "https://cijuf.org.co/normatividad/concepto/2026/concepto-0428.html" },
        { norma: "Obligaciones tributarias de la propiedad horizontal (análisis)", url: "https://www.gerencie.com/obligaciones-tributarias-de-la-propiedad-horizontal.html" },
      ],
    },
    {
      id: "sg-sst",
      titulo: "Seguridad y salud en el trabajo",
      resumen: "A quién aplica el SG-SST en una copropiedad, el ciclo de diciembre y qué pedir a los contratistas.",
      contenido: `## ¿Aplica a la copropiedad?
La **Resolución 0312 de 2019** cubre a empleadores públicos y privados y también a los **contratantes** de personal por contrato civil,
comercial o administrativo. Por eso no basta con decir «no tenemos empleados directos».

| Situación | Qué le corresponde |
|---|---|
| Tiene **empleados directos** (aseo, portería, mantenimiento) | Implementar el SG-SST como empleador |
| Contrata **personas naturales** independientes | Es contratante: verifica afiliaciones y controla riesgos de la tarea |
| Todo lo prestan **empresas** (vigilancia, aseo) | Cada empresa tiene su SG-SST. La copropiedad debe verificarlo y coordinar los riesgos de sus zonas |

El detalle de cómo aplicar los estándares a un conjunto sin empleados propios no está desarrollado en las fuentes oficiales consultadas.
Confírmalo con la **ARL** o con un profesional con licencia en SST.

## Cuántos estándares
Depende del número de trabajadores y del nivel de riesgo:
| Tamaño y riesgo | Exigencia |
|---|---|
| Hasta 10 trabajadores, riesgo I, II o III | 7 estándares |
| De 11 a 50, riesgo I, II o III | Un grupo intermedio (art. 9) |
| Más de 50, o cualquier tamaño en riesgo IV o V | 60 estándares |

Un trabajo en alturas o eléctrico cambia el análisis de riesgo. No clasifiques a ojo: lo define la ARL con la actividad real.

## El ciclo anual
| Cuándo | Qué |
|---|---|
| **Diciembre** | Autoevaluación de estándares mínimos del año, plan de mejora según el resultado y plan anual del año siguiente (art. 26) |
| **Después**, cuando lo fije el Ministerio | Registrar la autoevaluación y el plan de mejora en el aplicativo del Ministerio del Trabajo, con copia a la ARL |
| **Todo el año** | Capacitaciones, inspecciones, entrega de elementos de protección e investigación de accidentes |

**Fecha de registro.** La Circular 0027 de 2026 fijó el **31 de julio de 2026** para registrar la autoevaluación de **2025**. Ese plazo ya
pasó: si el conjunto no lo hizo, que lo regularice con su ARL. Para la autoevaluación de **2026** no se verificó una fecha: consulta la
circular que expida el Ministerio en 2027 antes de anunciarla.

## Qué pedir a un contratista antes de que entre
1. Afiliación vigente a salud, pensión y **ARL**, con el nivel de riesgo correcto.
2. Último pago de seguridad social.
3. Evidencia de su SG-SST.
4. Para **alturas**: certificado de formación, permiso de trabajo, equipos y plan de rescate.
5. Análisis de riesgo de la tarea y nombre del responsable en sitio.
6. Póliza de responsabilidad civil, si el contrato la exige.

## Si hay un accidente
1. Atender a la persona y activar la línea de emergencias.
2. Avisar de inmediato al empleador del trabajador y a su ARL. El reporte tiene un plazo legal corto: confírmalo con la ARL el mismo día.
3. Conservar el lugar, fotos y testigos.
4. Pedir copia del reporte y de la investigación.

## Recordatorios que propones
- 1 de diciembre: preparar la autoevaluación.
- Enero: revisar si salió la circular del Ministerio.
- Cada mes: planillas de seguridad social de contratistas.`,
      fuentes: [
        { norma: "Resolución 0312 de 2019, Ministerio del Trabajo", url: "https://www.alcaldiabogota.gov.co/sisjur/normas/Norma1.jsp?i=82666" },
        { norma: "Ministerio del Trabajo, Circular 0027 de 2026", url: "https://cijuf.org.co/normatividad/circular/2026/circular-0027.html" },
        { norma: "SG-SST en propiedad horizontal: quién hace qué (análisis)", url: "https://asambleas.click/blog/sg-sst-propiedad-horizontal.html" },
      ],
    },
    {
      id: "plazos-de-sanciones-y-cobro",
      titulo: "Plazos de sanciones y cobro",
      resumen: "Términos del proceso sancionatorio, de la impugnación de multas y del cobro de cartera.",
      contenido: `## Proceso sancionatorio
| Etapa | Plazo | De dónde sale |
|---|---|---|
| Requerimiento escrito para corregir | El que fije el reglamento. La ley exige **dar un plazo**, pero no dice cuántos días | Ley 675, art. 59 |
| Descargos y pruebas | El del reglamento. Si calla, uno razonable y por escrito; 5 días hábiles es una práctica prudente, no una regla legal | Ley 675, art. 60 |
| Decisión del consejo o de la asamblea | La próxima reunión, con el tema en el orden del día | Reglamento |
| Impugnar la sanción impuesta por el **consejo** | **1 mes** desde que se comunicó | Ley 675, art. 62 |
| Impugnar la sanción impuesta por la **asamblea** | **2 meses** desde la fecha del acto | CGP, art. 382 |

Nunca saltes de la queja a la multa. Si falta el requerimiento o el plazo para corregir, avísalo y pasa el caso a Themis.

## Cobro de cartera
No hay un calendario legal de cobro. Este es un cronograma **recomendado**, que el consejo puede adoptar:
| Días de mora | Acción |
|---|---|
| 1 a 10 | Recordatorio amable |
| 30 | Primera carta con el detalle de la deuda |
| 60 | Segunda carta y oferta de acuerdo de pago |
| 90 | Carta prejurídica con fecha límite |
| 120 | Decidir la demanda ejecutiva con el abogado |

- El administrador puede demandar sin autorización previa (Ley 675, art. 51) y sin agotar el comité de convivencia (art. 48).
- Los jueces aplican **5 años** de prescripción a la acción ejecutiva, contados **cuota por cuota** desde que cada una se hizo exigible.
  Marca en rojo toda cuota con más de **4 años**: ya debería estar en demanda.

## Cuándo contactar al deudor
Se discute si la Ley 2300 de 2023 cobija las cuotas de administración. Programa como si aplicara:
- Lunes a viernes, de **7:00 a. m. a 7:00 p. m.**
- Sábados, de **8:00 a. m. a 3:00 p. m.**
- **Nunca** domingos ni festivos.
- Tras un contacto directo, no usar varios canales en la misma semana ni contactar más de una vez el mismo día.
- Los recordatorios **antes** del vencimiento también cuentan como gestión de cobranza, según la Superintendencia Financiera.

## Acuerdos de pago
1. Anota cada cuota pactada como un vencimiento.
2. Avisa a la persona encargada 3 días antes de cada fecha.
3. Si se incumple, avisa el día siguiente: muchos acuerdos dicen que se pierde el beneficio.
4. El acuerdo firmado puede interrumpir la prescripción. Guárdalo y pide a Themis que lo confirme.

## Reporte a centrales de riesgo
La Ley 1266 de 2008 exige avisar al deudor y esperar **20 días calendario** antes del reporte negativo. No se verificó cómo aplica a las
copropiedades. No lo programes sin concepto de un abogado.

## Ejemplo
Sanción del consejo comunicada el lunes 1 de marzo de 2027: el plazo para impugnarla vence el **jueves 1 de abril de 2027**. Anota la fecha
de **comunicación**, no la de la reunión, y guarda la prueba de entrega.`,
      fuentes: [
        { norma: "Ley 675 de 2001, arts. 48, 51 y 59 a 62", url: URL_LEY_675 },
        { norma: "Código General del Proceso, art. 382", url: URL_CGP_382 },
        { norma: "Código Civil, art. 2536 (prescripción de cuotas; análisis)", url: "https://www.gerencie.com/prescripcion-de-las-cuotas-de-administracion.html" },
        { norma: "Ley 2300 de 2023, arts. 1 a 3", url: "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=213990" },
        { norma: "Superfinanciera: recordatorios previos son gestión de cobranza", url: "https://www.ambitojuridico.com/noticias/mercantil/mensajes-que-recuerdan-obligaciones-y-fechas-de-vencimiento-son-gestiones-de" },
        { norma: "Ley 1266 de 2008, art. 12", url: "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=34488" },
      ],
    },
  ],
};
