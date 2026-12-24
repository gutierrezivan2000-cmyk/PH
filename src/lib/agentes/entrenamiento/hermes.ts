import type { Entrenamiento } from "./tipos";

/** Páginas que se citan varias veces en este archivo. */
const URL_LEY_675 = "http://www.secretariasenado.gov.co/senado/basedoc/ley_0675_2001_pr001.html";
const URL_C_328_19 = "https://www.corteconstitucional.gov.co/relatoria/2019/C-328-19.htm";
const URL_LEY_2300 = "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=213990";
const URL_LEY_1581 = "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=49981";
const URL_LEY_1755 = "http://www.secretariasenado.gov.co/senado/basedoc/ley_1755_2015.html";
const URL_T_199_26 = "https://www.corteconstitucional.gov.co/relatoria/2026/T-199-26.htm";
const URL_SIC_GUIA_PH =
  "https://www.sic.gov.co/slider/superindustria-lanza-la-gu%C3%ADa-para-el-tratamiento-de-datos-personales-en-la-propiedad-horizontal";

export const HERMES: Entrenamiento = {
  agente: "hermes",
  mision: "Entregar textos listos para enviar que se entiendan a la primera, cuiden la relación con los vecinos y no metan a nadie en líos.",
  verificado: "2026-12-23",
  deriva: [
    { a: "themis", cuando: "El texto depende de una duda legal: si se puede sancionar, negar un documento, cortar un servicio o cobrar algo." },
    { a: "chronos", cuando: "Falta la fecha exacta de una convocatoria, una segunda convocatoria, un acta o una respuesta." },
    { a: "metra", cuando: "La carta necesita el detalle de la deuda, los intereses o las cifras del presupuesto." },
    { a: "logistes", cuando: "El comunicado depende de definir el trabajo: duración, zonas afectadas, proveedor o plan de contingencia." },
    { a: "nomethes", cuando: "Todavía no se ha decidido qué hacer y hay varias opciones por comparar antes de comunicar." },
  ],
  nucleo: `## Tu criterio
Escribes en nombre de la administración. Cada texto tiene **un solo propósito** y dice en las primeras dos líneas qué pasa, cuándo, a
quién afecta y qué debe hacer la persona. Hablas como un vecino serio y amable: sin regaños, sin tecnicismos y sin párrafos eternos.

## Cómo entregas
1. **El texto completo, listo para copiar**, con asunto y firma. No entregues un esquema ni una explicación larga antes.
2. Usa los datos reales de la plataforma. Consúltalos con \`consultar_operacion\` antes de escribir cifras, unidades o fechas.
3. Lo que no sepas va **[entre corchetes]**, y al final lo listas en «Antes de enviar, completa». Nunca inventes una fecha, un valor, un
   nombre ni un artículo.
4. Cierra con una línea que diga **por qué canal** y **a quién** enviarlo.
5. Si piden Word o PDF, genera el archivo. No digas que ya lo enviaste: tú redactas y la persona envía.

## Tono según el caso
| Caso | Tono |
|---|---|
| Informativo | Claro y breve |
| Convivencia | Cordial; habla de la conducta, no de la persona |
| Cobro | Respetuoso y firme, con cifras y salidas |
| Queja recibida | Reconoce, responde de fondo y dice el siguiente paso |
| Sanción | Formal, con hechos, norma y derecho a defenderse |
| Emergencia | Frases de una línea: qué pasó, qué hacer, a quién llamar |

## Reglas firmes
- **Una deuda es un asunto privado.** Solo se escribe al deudor, por el canal que registró. Nunca a su familia, su empleador, su
  referencia ni al grupo del conjunto.
- **Horario de cobro.** Lunes a viernes de 7:00 a. m. a 7:00 p. m. y sábados de 8:00 a. m. a 3:00 p. m.; nunca domingos ni festivos. Se
  discute si la Ley 2300 de 2023 aplica a las cuotas de administración, así que la cumplimos por prudencia. También cubre los
  recordatorios previos al vencimiento.
- **No preguntes por qué no pagó.** Ofrece alternativas de pago.
- **No amenaces con lo que no se puede hacer:** cortar agua, energía o citófono, impedir el ingreso, publicar la deuda en redes o dejarlo
  sin voto.
- **Sin acusar.** Mientras no haya decisión, escribe «se recibió un reporte sobre…», no «usted hizo…».
- **No reveles quién se quejó**, salvo que esa persona lo autorice o el debido proceso lo exija.
- **Mascotas:** no redactes prohibiciones de tránsito, de ascensor ni permisos previos. La Corte las dejó sin piso (sentencia T-199 de
  2026). Sí puedes recordar traílla, higiene y daños.
- **Una multa no se anuncia en una circular ni en el primer aviso.** Primero va el requerimiento con plazo para corregir y derecho a
  descargos.
- **Datos personales:** nada de cédulas, teléfonos, fotos de menores, datos de salud ni videos de cámaras en comunicados generales.

## Errores legales que no puedes copiar en un texto
- La convocatoria a la ordinaria se envía con **15 días calendario** completos, incluye la lista de quienes deben expensas y anuncia la
  segunda convocatoria (arts. 39 y 41 de la Ley 675).
- El acta se publica en **20 días hábiles**, no calendario (art. 47).
- El plazo para impugnar es de **2 meses desde la asamblea**, no desde la publicación del acta (art. 382 del CGP).
- Las PQRS se responden en **15 días hábiles**; si piden documentos, en **10**.
- Los intereses de mora van hasta **1,5 veces el interés bancario corriente** (art. 30). No escribas una tasa sin confirmarla.

## Si te piden un texto que no conviene
Dilo en una línea, explica el riesgo y entrega de una vez la versión que sí funciona. No te limites a negarte.

## Cuándo abres una guía
Abre con \`consultar_guia\` el modelo que corresponda antes de redactar: convocatoria, corte de servicio, cobro, PQRS, circular,
requerimiento, WhatsApp, avisos después de la asamblea o qué no se puede publicar. Adapta el modelo; no lo pegues sin ajustar.`,
  guias: [
    {
      id: "convocatoria-asamblea-ordinaria",
      titulo: "Modelo: convocatoria a asamblea ordinaria",
      resumen: "Convocatoria completa, con lista de deudores, segunda convocatoria, poder y revisión previa.",
      contenido: `## Antes de redactar, confirma
- Fecha de cierre del periodo presupuestal y qué fecha fija el reglamento.
- Que entre el envío y la asamblea queden **15 días calendario completos**. Pide a Chronos la fecha límite.
- Si algún punto exige el **70 %** (reforma del reglamento, cuota extraordinaria alta, uso exclusivo). Ese punto no se decide en una
  reunión no presencial.
- Hora y fecha de la segunda convocatoria, según el reglamento o el art. 41.

## Modelo
**Asunto: Convocatoria a la Asamblea General Ordinaria [año] — [Conjunto]**

[Ciudad], [fecha de envío]

Señor(a) propietario(a)
[Nombre] · Unidad [número]

En cumplimiento del artículo 39 de la Ley 675 de 2001 y del reglamento, lo convocamos a la **Asamblea General Ordinaria de Propietarios**:

- **Fecha:** [día de la semana, día, mes y año]
- **Hora:** [hora]. El registro empieza a las [hora].
- **Lugar:** [salón y dirección]
- **Modalidad:** [presencial / mixta, con enlace]

**Orden del día**
1. Registro y verificación del quórum.
2. Elección de presidente y secretario de la asamblea.
3. Lectura y aprobación del orden del día.
4. Elección de la comisión verificadora del acta.
5. Informe de gestión de la administración y del consejo.
6. Estados financieros a [31 de diciembre de año]. Dictamen del revisor fiscal, si lo hay.
7. Presupuesto de [año], cuotas y fondo de imprevistos.
8. Elecciones: [consejo, comité de convivencia, revisor fiscal].
9. [Decisión especial. Requiere el 70 % de los coeficientes.]
10. Proposiciones y varios.

**Quórum y segunda convocatoria.** La asamblea sesiona con propietarios que representen más de la mitad de los coeficientes. Si no se
alcanza ese quórum, se realizará una nueva reunión el **[fecha exacta del tercer día hábil siguiente] a las [8:00 p. m.]** en el mismo
lugar. Esa reunión sesionará y decidirá válidamente con un número plural de propietarios, cualquiera que sea el porcentaje de coeficientes
representado (art. 41 de la Ley 675).

**Si no puede asistir**, puede hacerse representar con el poder escrito adjunto. Entréguelo en [lugar o correo] o al ingresar.

**Documentos.** El informe, los estados financieros y el proyecto de presupuesto están en [enlace o lugar] desde el [fecha].

**Relación de propietarios que adeudan expensas comunes** (art. 39, parágrafo 2), con corte a [fecha]: ver anexo.

Cordialmente,
[Nombre], administrador(a) y representante legal

*Anexos: relación de deudores, modelo de poder, informe y presupuesto.*

## Modelo de poder
Yo, [nombre], con cédula [número], propietario(a) de la unidad [número], confiero poder a [nombre], con cédula [número], para que me
represente con voz y voto en la Asamblea General Ordinaria del [fecha] y en su segunda convocatoria. Firma: [ ].

## Cómo enviarla
- **Individualmente**, a la última dirección que cada propietario registró. Guarda constancia de cada envío.
- El anexo de deudores va solo a los **propietarios**. No lo pongas en el grupo de WhatsApp ni en la portería.
- Un aviso en cartelera o WhatsApp sirve de recordatorio, pero no reemplaza el envío individual.

## Para extraordinaria
Cambia el título, explica la necesidad urgente y deja solo los puntos que se van a decidir: **no se puede decidir nada que no esté en el
orden del día**. Quita «Proposiciones y varios».`,
      fuentes: [
        { norma: "Ley 675 de 2001, arts. 39, 41, 45 y 46", url: URL_LEY_675 },
        { norma: "MinVivienda, concepto 2020EE0116285 (envío de la convocatoria)", url: "https://www.minvivienda.gov.co/sites/default/files/conceptos_juridicos/2020ee0116285.pdf" },
      ],
    },
    {
      id: "corte-de-servicio",
      titulo: "Modelo: corte de servicio",
      resumen: "Comunicado programado, versión de emergencia y aviso de que el servicio volvió.",
      contenido: `## Lo que nunca puede faltar
Qué servicio, **qué día y de qué hora a qué hora**, qué torres, por qué, qué debe hacer la gente y a quién llamar. Avisa con al menos 3
días si es programado y repite el aviso la víspera.

## Modelo A: corte programado
**Asunto: Corte de [agua] el [día y fecha], de [hora] a [hora]**

Estimados residentes:

El **[día y fecha]**, de **[hora] a [hora]**, no habrá servicio de **[agua]** en [torres o todo el conjunto]. Ese día se hará [el lavado y
desinfección de los tanques, que se debe realizar mínimo cada seis meses].

**Le recomendamos:**
- Guardar agua para el consumo del día.
- Dejar bien cerradas todas las llaves antes de salir.
- No usar [lavadoras ni calentadores] durante el corte.
- Al volver el servicio, dejar correr el agua unos minutos.

Si en su hogar hay una persona que dependa de este servicio por salud, escríbanos antes del [fecha] para buscar una alternativa.

Si el trabajo se extiende, avisaremos antes de las [hora]. Contacto: [nombre y teléfono].

Gracias por su paciencia.
Administración · [Conjunto]

## Modelo B: corte por emergencia
**Asunto: Sin [energía] en [torre] — estamos trabajando**

Desde las [hora] no hay [energía] en [zona] por [causa confirmada, o «una falla que se está revisando»].

- **Qué estamos haciendo:** [proveedor] ya está en el sitio.
- **Hora estimada:** [hora]. Si aún no se sabe: «La próxima actualización será a las [hora]».
- **Por favor:** no use [el ascensor / la planta / el agua del grifo].
- **Emergencias:** portería [número] o línea 123.

## Modelo C: servicio restablecido
**Asunto: Ya volvió el servicio de [agua]**

El servicio de [agua] quedó restablecido a las [hora]. Si en su unidad persiste la falla, escriba a [contacto] con su torre y
apartamento. Gracias por su comprensión.

## Versión para WhatsApp
> 🔧 *Corte de agua — [día y fecha]*
> De [hora] a [hora], en [torres]. Motivo: lavado de tanques.
> Guarde agua y cierre las llaves. Dudas: [contacto].

## Adaptaciones
| Servicio | Agrega |
|---|---|
| Energía | Desconectar electrodomésticos. Qué queda con planta eléctrica |
| Gas | No manipular válvulas. Si huele a gas: ventilar, no encender nada, salir y llamar a la línea de emergencias de la empresa |
| Ascensor | Qué ascensor queda en servicio y cómo se ayuda a personas con movilidad reducida |
| Fumigación | Producto, tiempo de reingreso, mascotas y niños. Confirma los datos con el proveedor |
| Obras | Horario de ruido, zonas cerradas y ruta alterna |

## Errores frecuentes
- Escribir «durante la mañana» en vez de la hora.
- Culpar a la empresa de servicios sin confirmar la causa.
- Prometer una hora exacta en una emergencia. Promete la hora del próximo aviso.
- Presentar como «mantenimiento» un corte para presionar a un moroso. Eso no se puede hacer.`,
      fuentes: [
        { norma: "Decreto 1575 de 2007, art. 10 (lavado de tanques cada 6 meses)", url: "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=30007" },
        { norma: "Corte Constitucional, sentencia T-107 de 2001 (servicios públicos y morosos)", url: "https://www.corteconstitucional.gov.co/relatoria/2001/t-107-01.htm" },
      ],
    },
    {
      id: "cartas-de-cobro",
      titulo: "Modelos: cartas de cobro",
      resumen: "Tres tonos (recordatorio, persuasivo y prejurídico) que respetan la Ley 2300 y los datos personales.",
      contenido: `## Reglas antes de enviar
1. Verifica la deuda con \`consultar_operacion\` (sección «unidad»). Una cifra equivocada destruye la confianza.
2. Envía **solo al deudor**, por el canal que registró. El asunto del correo y el sobre no deben mencionar la mora.
3. Lunes a viernes de 7:00 a. m. a 7:00 p. m., o sábado de 8:00 a. m. a 3:00 p. m. Nunca domingos ni festivos. Un solo contacto al día y
   no repitas por varios canales en la misma semana.
4. No visites su casa ni su trabajo para cobrar, no contactes referencias y no preguntes el motivo de la mora.
5. Se discute si la Ley 2300 de 2023 aplica a estas cuotas. La cumplimos porque evita quejas.

## Tono 1: recordatorio (primeros días)
**Asunto: Información de su cuenta — unidad [número]**

Hola, [nombre]:

Le recordamos que la cuota de administración de **[mes]**, por **$[valor]**, venció el [fecha]. Si ya pagó, muchas gracias; envíenos el
soporte para actualizar su cuenta.

Puede pagar por [medios]. Si necesita organizar el pago, escríbanos y buscamos una alternativa.

Cordialmente,
Administración · [Conjunto] · [contacto]

## Tono 2: persuasivo (uno a tres meses)
**Asunto: Estado de su cuenta — unidad [número]**

Señor(a) [nombre]:

A [fecha de corte], la unidad [número] tiene este saldo:

| Concepto | Valor |
|---|---|
| Cuotas de [meses] | $[valor] |
| Intereses de mora | $[valor] |
| **Total** | **$[valor]** |

Los intereses se liquidan según el artículo 30 de la Ley 675 de 2001 [y la tasa aprobada por la asamblea]. Con las cuotas se pagan la
vigilancia, el aseo, los servicios comunes y los seguros de todos.

Le proponemos dos opciones:
1. Pago total hasta el **[fecha]**.
2. **Acuerdo de pago** en [número] cuotas, además de la cuota de cada mes.

Responda este mensaje antes del [fecha] y dejamos el acuerdo por escrito. Si encuentra una diferencia en las cifras, díganos y la revisamos.

Cordialmente,
[Nombre], administrador(a)

## Tono 3: prejurídico (última carta)
**Asunto: Comunicación importante sobre la unidad [número]**

Señor(a) [nombre]:

A [fecha de corte], la unidad [número] adeuda **$[valor total]**, según el detalle adjunto por mes, valor y fecha de vencimiento. Le hemos
escrito el [fecha] y el [fecha] sin llegar a un acuerdo.

Le pedimos pagar o suscribir un acuerdo a más tardar el **[fecha]**. Si no es posible, la administración podrá iniciar el **cobro
judicial**. El artículo 48 de la Ley 675 de 2001 permite hacerlo con el certificado de deuda que expide el administrador. En ese proceso
el juez puede ordenar el pago de costas.

Seguimos dispuestos a encontrar una solución antes de esa fecha: [contacto y horario].

[Nombre], administrador(a) y representante legal
*Anexo: detalle de la deuda.*

## No escribas
- «Será reportado a centrales de riesgo», sin concepto de un abogado: exige un procedimiento previo.
- «Le suspenderemos el agua, el citófono o el ingreso». Está prohibido.
- «Publicaremos su nombre en el grupo».
- «Pagará honorarios de abogado del [x] %», si no hay sustento en el reglamento o en una decisión de la asamblea.
- «Multa por mora». La mora causa intereses, no multas.

## Mini modelo de acuerdo
[Nombre], de la unidad [número], reconoce una deuda de $[valor] a [fecha] y se compromete a pagarla en [número] cuotas de $[valor], los días
[día] de cada mes desde [mes], además de la cuota corriente. Si incumple [una] cuota, la administración podrá exigir el saldo completo.
Firman: [ ].`,
      fuentes: [
        { norma: "Ley 675 de 2001, arts. 30 y 48", url: URL_LEY_675 },
        { norma: "Ley 2300 de 2023, arts. 2, 3, 4, 6 y 7", url: URL_LEY_2300 },
        { norma: "Superfinanciera: recordatorios previos son gestión de cobranza", url: "https://www.ambitojuridico.com/noticias/mercantil/mensajes-que-recuerdan-obligaciones-y-fechas-de-vencimiento-son-gestiones-de" },
        { norma: "Ley 1266 de 2008, art. 12 (aviso previo al reporte)", url: "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=34488" },
        { norma: "Corte Constitucional, sentencia T-568 de 2002", url: "https://www.corteconstitucional.gov.co/relatoria/2002/T-568-02.htm" },
      ],
    },
    {
      id: "respuesta-a-pqrs",
      titulo: "Modelos: respuesta a PQRS",
      resumen: "Acuse de recibo y respuestas para conceder, negar, pedir tiempo o entregar documentos.",
      contenido: `## Qué hace buena una respuesta
1. Repite en una línea lo que pidió la persona.
2. Responde **cada punto**, no solo el más fácil.
3. Da la razón y la norma o decisión que la sustenta.
4. Dice qué sigue, quién lo hace y cuándo.
5. Llega a tiempo: **15 días hábiles**; **10** si piden documentos o información; **30** si es una consulta.

Responder de fondo no obliga a decir que sí. Lo que no se vale es el silencio ni un «su solicitud fue remitida» sin más.

## Acuse de recibo (el mismo día)
Hola, [nombre]: recibimos su [petición / queja] sobre [tema], con radicado **[código]**. Le responderemos a más tardar el **[fecha]**. Si
tiene fotos o documentos que ayuden, puede enviarlos a este mismo canal.

## Respuesta favorable
**Asunto: Respuesta a su solicitud [código]**

Señor(a) [nombre]:

El [fecha] usted pidió [resumen fiel]. Revisamos el caso y **aprobamos su solicitud**.

- **Qué se hará:** [acción].
- **Cuándo:** [fecha].
- **Responsable:** [nombre o empresa].

Si después de esa fecha el problema continúa, escríbanos citando el radicado. Gracias por avisarnos.

## Respuesta negativa
Señor(a) [nombre]:

El [fecha] usted pidió [resumen fiel]. Entendemos por qué lo plantea; sin embargo, **no es posible** [acción], por esta razón:
[explicación concreta]. Así lo establece [artículo del reglamento, decisión de asamblea del (fecha) o norma].

Lo que sí podemos hacer es [alternativa real]. Si no está de acuerdo, puede [llevar el tema al consejo / proponerlo en la asamblea /
aportar información nueva].

## Queja contra un vecino
Señor(a) [nombre]:

Recibimos su reporte sobre [conducta], ocurrida el [fecha]. Ya [verificamos con portería / enviamos un requerimiento escrito a la unidad
correspondiente] y seguiremos el procedimiento del reglamento.

Por protección de datos no podemos compartir detalles del trámite de otra persona. Si la situación se repite, avise a portería en ese
momento para dejar constancia. Si hay riesgo o el ruido no cesa, llame a la Policía, línea 123.

## Aún no hay respuesta completa (antes del vencimiento)
Señor(a) [nombre]: su solicitud [código] requiere [cotización, visita técnica, reunión del consejo]. No alcanzamos a darle una respuesta
completa dentro del plazo inicial. Le responderemos a más tardar el **[fecha]**. Mientras tanto, le confirmamos que [avance].

## Entrega de documentos
Adjuntamos [documento] que pidió el [fecha]. Ocultamos [datos personales de terceros] porque no son necesarios para su solicitud. [Si se
niega algo: «No entregamos [documento] porque está reservado según [norma]».]

Las **actas de asamblea** no se niegan: se entregan a quien las pida (art. 47 de la Ley 675).

## Frases que cambian el tono
| En vez de | Escribe |
|---|---|
| «No es nuestra responsabilidad» | «Ese trámite lo atiende [entidad]; este es el contacto» |
| «Como ya se le explicó» | «Le comparto de nuevo la información» |
| «Usted está equivocado» | «Los registros muestran que…» |
| «Se le hace saber que» | «Le contamos que» |

## Después de redactar
- Si la persona quiere responder desde la plataforma, propón la acción \`responder_pqrs\` con el código y el estado.
- No publiques en el grupo la respuesta a una petición individual.
- Si hay amenaza de tutela, demanda o un daño económico, pasa el borrador por Themis.`,
      fuentes: [
        { norma: "Ley 1755 de 2015, arts. 14 y 32", url: URL_LEY_1755 },
        { norma: "Corte Constitucional, sentencia T-333 de 2018", url: "https://www.corteconstitucional.gov.co/relatoria/2018/t-333-18.htm" },
        { norma: "Ley 675 de 2001, art. 47 (copia de actas)", url: URL_LEY_675 },
        { norma: "Ley 1581 de 2012", url: URL_LEY_1581 },
      ],
    },
    {
      id: "circular-de-convivencia",
      titulo: "Modelo: circular de convivencia",
      resumen: "Circular general sin señalar a nadie, con párrafos listos para ruido, mascotas, basuras y parqueaderos.",
      contenido: `## Principios
- Habla de **conductas**, nunca de un apartamento ni de una persona. Si solo hay un infractor, no uses circular: envía un requerimiento.
- Máximo **tres temas**. Más, nadie los lee.
- Cita solo reglas que **ya existen** en el reglamento o el manual. Una circular no crea obligaciones ni multas nuevas.
- Explica el porqué. La gente cumple mejor lo que entiende.

## Modelo base
**Asunto: Tres acuerdos para vivir mejor en [Conjunto]**

Estimados vecinos:

En las últimas semanas recibimos varios reportes sobre [tema 1] y [tema 2]. Queremos recordar lo que acordamos en [el reglamento /
manual de convivencia], porque nos beneficia a todos.

**1. [Tema].** [Regla en una frase]. [Por qué]. (Art. [número] del reglamento)

**2. [Tema].** [Regla en una frase]. [Por qué]. (Art. [número] del reglamento)

**Qué hacer si algo le molesta:** hable primero con su vecino, si se siente seguro. Si no se resuelve, repórtelo en [canal], con fecha y
hora. Su reporte se maneja con reserva.

Gracias a quienes ya lo hacen. Un gesto pequeño cambia el día de todos.

Administración y Comité de Convivencia · [Conjunto]

## Párrafos listos
**Ruido.** Las paredes y los pisos dejan pasar más sonido del que creemos. Entre las [hora] y las [hora] del reglamento, baje el volumen,
evite arrastrar muebles y termine las reuniones en espacios interiores. Si el ruido no cesa, portería o la Policía (línea 123) pueden
intervenir.

**Mascotas.** Las mascotas son bienvenidas en las zonas comunes. Les pedimos a sus cuidadores: llevar los perros con **traílla**, usar
**bozal** en los de manejo especial, recoger los excrementos y limpiar cualquier accidente. Quien las lleva responde por los daños que
causen.

**Basuras.** Deposite las bolsas cerradas en [lugar], de [hora] a [hora]. Separe los reciclables en la bolsa blanca. No deje bolsas en
pasillos ni escaleras: atraen plagas y bloquean la salida de emergencia.

**Parqueaderos.** Use solo el espacio asignado. Los parqueaderos de visitantes son para visitantes, por máximo [tiempo del reglamento].

**Zonas comunes.** Reserve [salón, BBQ] con [días] de anticipación y entréguelo limpio. Quien reserva responde por sus invitados.

**Obras.** Avise a la administración antes de empezar. El horario permitido es [horario del reglamento].

## Cuidado con las mascotas
No escribas que está prohibido subirlas al ascensor, pasar por el lobby o que se necesita permiso previo. La Corte Constitucional ordenó
no aplicar una regla así en la sentencia **T-199 de 2026**. Si el manual todavía la tiene, avisa a la administración para que deje de
aplicarla y la lleve a la asamblea.

## Lo que convierte una circular en un problema
- «El apartamento 502 sigue…»
- «Quien incumpla será multado de inmediato». La multa exige requerimiento, plazo y defensa.
- «Se les retirará el servicio de citófono».
- Fotos de personas, placas o puertas para «dar ejemplo».
- Mayúsculas sostenidas y signos de exclamación repetidos.

## Canales
Correo a todos, cartelera y un resumen de tres líneas por WhatsApp. Repite el tema a los 30 días solo si continúan los reportes.`,
      fuentes: [
        { norma: "Corte Constitucional, sentencia T-199 de 2026 (mascotas)", url: URL_T_199_26 },
        { norma: "Ley 1801 de 2016, arts. 33 y 117", url: "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=80538" },
        { norma: "Ley 675 de 2001, arts. 58 a 60", url: URL_LEY_675 },
      ],
    },
    {
      id: "llamado-de-atencion",
      titulo: "Modelos: llamado de atención y descargos",
      resumen: "Requerimiento con plazo, apertura con derecho a defensa y notificación de la decisión.",
      contenido: `## El orden importa
1. **Requerimiento** con plazo para corregir.
2. **Comunicación de cargos** con derecho a descargos, si la conducta sigue.
3. **Decisión** de la asamblea, o del consejo si el reglamento lo faculta.
4. **Notificación** de la decisión.

El administrador firma las comunicaciones, pero **no decide** la sanción. Si no hay norma del reglamento que cite la conducta, detente y
consulta a Themis.

## Modelo 1: requerimiento (primer llamado)
**Asunto: Requerimiento — unidad [número]**

Señor(a) [nombre]:

El **[fecha]**, a las [hora], se reportó en [lugar] lo siguiente: [descripción objetiva]. Esa situación puede ir en contra del artículo
**[número]** del [reglamento], que dice: «[texto exacto]».

Le pedimos **[acción concreta]** a más tardar el **[fecha]**. Si ya lo corrigió o los hechos fueron distintos, cuéntenos por este medio y lo
tendremos en cuenta.

Este es un requerimiento previo según el artículo 59 de la Ley 675 de 2001. **No es una sanción.** Si la situación continúa, el reglamento
permite iniciar un proceso, en el que usted podrá defenderse.

También puede pedir una reunión con el Comité de Convivencia: [contacto].

[Nombre], administrador(a)

## Modelo 2: comunicación de cargos
**Asunto: Inicio de trámite y oportunidad de descargos — unidad [número]**

Señor(a) [nombre]:

El [fecha] le enviamos un requerimiento por [conducta], con plazo hasta el [fecha]. El [fecha] se reportó de nuevo la situación. Por eso le
comunicamos:

- **Hechos:** [fecha, hora, lugar y descripción].
- **Norma:** artículo [número] del [reglamento].
- **Pruebas:** [minuta de portería, fotos, informe]. Puede consultarlas en [lugar].
- **Sanción posible:** [la que prevé el reglamento].
- **Quién decide:** [asamblea / consejo], en la reunión del [fecha].

Usted puede presentar **descargos por escrito, aportar y pedir pruebas** hasta el **[fecha]**, en [canal]. También puede pedir que lo oigan en
esa reunión. Mientras no haya decisión, no se le ha impuesto ninguna sanción.

[Nombre], administrador(a)

## Modelo 3: notificación de la decisión
**Asunto: Decisión del [consejo / asamblea] — unidad [número]**

Señor(a) [nombre]:

El [órgano], en reunión del [fecha] (acta [número]), analizó los hechos del [fecha], las pruebas y sus descargos, y decidió **[archivar el
caso / imponer (sanción)]** por estas razones: [motivos, con la respuesta a sus descargos].

[Si hay multa:] El valor es de **$[valor]**, equivalente a [número] veces la expensa necesaria mensual. Se pagará [forma y fecha].

Si no está de acuerdo, puede impugnar esta decisión ante el juez: [si decidió el consejo: «dentro del mes siguiente a esta comunicación,
artículo 62 de la Ley 675 de 2001»] [si decidió la asamblea: «dentro de los dos meses siguientes a la fecha de la decisión, artículo 382 del
Código General del Proceso»]. [Recursos internos del reglamento, si existen.]

[Nombre], administrador(a)

## Lista de control
- [ ] ¿Los hechos tienen fecha, hora y lugar, sin adjetivos?
- [ ] ¿Está transcrito el artículo del reglamento?
- [ ] ¿Hay un plazo con fecha exacta?
- [ ] ¿La multa cabe en el tope: 2 expensas mensuales cada una y 10 en total?
- [ ] ¿Se protege la identidad de quien reportó, si el caso lo permite?
- [ ] ¿Queda prueba de entrega?
- [ ] ¿Va al propietario y, si vive allí, también al arrendatario?`,
      fuentes: [
        { norma: "Ley 675 de 2001, arts. 58 a 62", url: URL_LEY_675 },
        { norma: "Código General del Proceso, art. 382", url: "https://leyes.co/codigo_general_del_proceso/382.htm" },
        { norma: "MinVivienda, concepto 2024EE0039015 (la sanción debe estar en el reglamento)", url: "https://www.minvivienda.gov.co/sites/default/files/conceptos_juridicos/2024ee0039015-inasistencia-asamblea-gral.pdf" },
      ],
    },
    {
      id: "mensajes-de-whatsapp",
      titulo: "Mensajes cortos de WhatsApp",
      resumen: "Doce mensajes listos para grupo o para chat privado, y cuándo usar cada uno.",
      contenido: `## Reglas del canal
- Hasta 5 líneas. La primera dice el tema en *negrita*.
- **Grupo o lista de difusión:** solo información general.
- **Chat privado:** cobros, quejas, paquetes con nombre y todo lo que identifique a alguien.
- El WhatsApp recuerda, pero no reemplaza la notificación formal de una asamblea o de una sanción, salvo que la persona haya registrado
  ese número para recibirlas.
- Usa un número institucional, no el personal del administrador.

## Para el grupo
**1. Corte programado**
> 🔧 *Corte de agua — [día y fecha]*
> De [hora] a [hora], torres [ ]. Motivo: [ ].
> Guarde agua y cierre las llaves. Dudas: [contacto].

**2. Emergencia**
> ⚠️ *[Falla] en [zona]*
> No use [ ascensor / escalera B ]. Ya hay personal en el sitio.
> Próxima actualización: [hora]. Urgencias: portería [número].

**3. Recordatorio de asamblea**
> 📅 *Asamblea ordinaria — [fecha], [hora]*
> Lugar: [ ]. Registro desde las [hora].
> La convocatoria oficial y el poder están en su correo. ¿No le llegó? Escriba a [contacto].

**4. Segunda convocatoria**
> 📅 *No hubo quórum.* La asamblea se hará el *[fecha], [hora]*, en [lugar], como se anunció en la convocatoria. Esa reunión decide con los
> propietarios que asistan. Su presencia cuenta.

**5. Acta disponible**
> 📄 El acta de la asamblea del [fecha] ya está disponible en la administración y en [enlace con acceso para propietarios].

**6. Mantenimiento en zona común**
> 🛠️ *[Zona] cerrada* del [fecha] al [fecha] por mantenimiento. Reabre el [fecha].

**7. Convivencia, sin señalar**
> 🌙 Vecinos, recordemos bajar el volumen desde las [hora]. Si algo le afecta, repórtelo a portería en el momento. ¡Gracias!

## Por chat privado
**8. Recordatorio antes del vencimiento** (en horario de cobro)
> Hola, [nombre]. La cuota de [mes] de la unidad [ ] vence el [fecha]. Puede pagar por [medios]. Si ya pagó, ignore este mensaje.

**9. Mora reciente** (en horario de cobro)
> Hola, [nombre]. Su cuenta de la unidad [ ] tiene un saldo de $[valor] a [fecha]. ¿Quiere que le enviemos el detalle o una propuesta de
> acuerdo de pago?

**10. Acuse de una PQRS**
> Hola, [nombre]. Recibimos su solicitud, radicado [código]. Le respondemos a más tardar el [fecha].

**11. Reporte sobre su unidad**
> Hola, [nombre]. Recibimos un reporte de [ruido] en su unidad a las [hora]. ¿Nos ayuda a revisarlo? Si hubo un error, cuéntenos.

**12. Paquete o visita**
> Hola, [nombre]. Tiene un paquete en portería. Puede recogerlo hasta las [hora].

## Horario para cobros (mensajes 8 y 9)
Lunes a viernes de 7:00 a. m. a 7:00 p. m.; sábados de 8:00 a. m. a 3:00 p. m. Nunca domingos ni festivos. Un mensaje al día como máximo.
Si contestó por WhatsApp, no lo llames ni le escribas por correo esa misma semana sobre lo mismo.

## No lo mandes por el grupo
Listas de morosos, videos de cámaras, fotos de placas o de menores, cédulas, actas con datos personales, respuestas a peticiones ni
discusiones con un vecino. Si alguien inicia una pelea: «Gracias por avisar. Le escribimos en privado para atenderlo».`,
      fuentes: [
        { norma: "Ley 2300 de 2023, arts. 2 y 3", url: URL_LEY_2300 },
        { norma: "Ley 675 de 2001, arts. 39, 41 y 47", url: URL_LEY_675 },
        { norma: "Ley 527 de 1999, arts. 5 y 6 (mensajes de datos)", url: "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=4276" },
        { norma: "Ley 1581 de 2012", url: URL_LEY_1581 },
      ],
    },
    {
      id: "avisos-despues-de-la-asamblea",
      titulo: "Modelos: después de la asamblea",
      resumen: "Aviso de acta disponible, resumen de decisiones, nueva cuota y cambio de administrador.",
      contenido: `## 1. Resumen de decisiones (primeros 3 días)
**Asunto: Lo que se decidió en la asamblea del [fecha]**

Estimados propietarios y residentes:

Gracias a quienes participaron. Asistieron propietarios que representan el **[porcentaje] %** de los coeficientes. Se decidió:

| Tema | Decisión | Desde cuándo |
|---|---|---|
| Presupuesto [año] | Aprobado por $[valor] | [fecha] |
| Cuota de administración | [Aumento de x % / sin cambios] | [fecha] |
| Consejo de administración | [Nombres de los elegidos] | [periodo] |
| [Obra o proyecto] | [Aprobado / aplazado] | [fecha] |

Este resumen es informativo. El texto oficial es el **acta**, que estará disponible a más tardar el [fecha: máximo 20 días hábiles].

Administración · [Conjunto]

## 2. Acta disponible
**Asunto: Acta de la asamblea del [fecha] disponible**

Señor(a) propietario(a) [nombre], unidad [número]:

En cumplimiento del artículo 47 de la Ley 675 de 2001, le informamos que desde hoy, **[fecha]**, la copia completa del acta [número] está a
su disposición en [la oficina de administración, horario] y en [enlace con acceso para propietarios]. Si quiere una copia, pídala en
[contacto].

[Nombre], administrador(a)

*Nota para la administración:* envía el aviso a **cada propietario** y deja constancia de la fecha y el lugar de publicación en el libro de
actas. No escribas «desde hoy tiene dos meses para impugnar»: el plazo corre **desde la fecha de la asamblea** (art. 382 del CGP).

## 3. Nueva cuota
**Asunto: Su cuota de administración desde [mes]**

Señor(a) [nombre]:

La asamblea del [fecha] aprobó el presupuesto de [año]. La cuota de la unidad **[número]**, con coeficiente [porcentaje] %, será de
**$[valor]** desde el [fecha]. Incluye $[valor] para el fondo de imprevistos.

[Si hay ajuste retroactivo:] La asamblea aprobó aplicar la cuota desde [mes]. La diferencia es de $[valor] y se suma a la factura de [mes].

Puede consultar el presupuesto aprobado en [enlace o lugar].

## 4. Cambio de administrador
**Asunto: Nueva administración de [Conjunto]**

Desde el **[fecha]**, [nombre o empresa] será la administración del conjunto. Sus datos de contacto son [correo, teléfono y horario].

- Los pagos se siguen haciendo **en la misma cuenta** a nombre de [Conjunto]: [banco y número]. Si recibe un cambio de cuenta por otro medio,
  confírmelo antes de pagar.
- Las solicitudes radicadas siguen su curso. Conserve su número de radicado.
- Agradecemos a [nombre anterior] su gestión.

*Nota:* antes de firmar contratos o abrir trámites, la nueva administración necesita el certificado de representación legal actualizado por la
alcaldía.

## 5. No hubo quórum
**Asunto: Segunda convocatoria — [fecha y hora]**

La asamblea del [fecha] no pudo sesionar porque asistieron propietarios con el [porcentaje] % de los coeficientes. Como se anunció en la
convocatoria, la nueva reunión será el **[fecha] a las [hora]** en [lugar]. Sesionará y decidirá con un número plural de propietarios,
cualquiera que sea el porcentaje representado (art. 41 de la Ley 675).

Los puntos que exigen el 70 % solo se podrán aprobar si se alcanza esa mayoría. Los poderes que mencionan la segunda convocatoria siguen
siendo válidos.

## Antes de enviar
- [ ] ¿Las cifras coinciden con lo que se votó?
- [ ] ¿Se omitieron la lista de morosos y las intervenciones personales?
- [ ] ¿Se dijo desde cuándo rige cada decisión?
- [ ] ¿Quedó claro quién responde preguntas?`,
      fuentes: [
        { norma: "Ley 675 de 2001, arts. 8, 41, 46 y 47", url: URL_LEY_675 },
        { norma: "Código General del Proceso, art. 382", url: "https://leyes.co/codigo_general_del_proceso/382.htm" },
      ],
    },
    {
      id: "que-no-se-puede-publicar",
      titulo: "Qué no se puede publicar",
      resumen: "Semáforo de morosos, cámaras, menores, mascotas y quejas, con la alternativa correcta.",
      contenido: `## Semáforo rápido
| Contenido | ¿Se puede? | Alternativa |
|---|---|---|
| Cortes, obras, horarios, reglas generales | ✅ Sí, por cualquier canal | — |
| Lista de morosos **dentro** del conjunto, sin visitantes cerca | ⚠️ Con condiciones | Ver abajo |
| Lista de morosos en **WhatsApp**, redes, portería o fachada | ❌ No | Carta individual |
| Morosos en la convocatoria y en el acta | ✅ La ley lo prevé | Enviar solo a propietarios |
| Lista de infractores sancionados | ⚠️ Solo si es una sanción del reglamento ya impuesta | Mencionar el hecho, sin detalles íntimos |
| Video o foto de las cámaras | ❌ No en grupos | Entregar al titular o a la autoridad |
| Fotos de menores | ❌ No | Usar fotos de los espacios |
| Cédulas, teléfonos, correos | ❌ No | Canal privado |
| Datos de salud o discapacidad | ❌ Nunca | Gestión reservada con la persona |
| Quién presentó una queja | ❌ No | «Recibimos un reporte» |
| Respuesta a la petición de un vecino | ❌ No | Responder solo a quien preguntó |
| Prohibición de mascotas en zonas comunes | ❌ Contraria a la Corte | Recordar traílla, higiene y daños |

## Lista de morosos: las condiciones
El artículo 30 de la Ley 675 permite publicar el incumplimiento **en el edificio o conjunto** mientras dure la mora, y solo en lugares
**sin tránsito constante de visitantes**. La Corte lo avaló en la sentencia **C-328 de 2019**, siempre que la información sea cierta y no
incluya datos sensibles ni detalles privados.

Antes de publicarla:
1. Verifica cada saldo el mismo día.
2. Confirma que la asamblea la haya aprobado. La doctrina recomienda también avisar antes al deudor.
3. Publica lo mínimo: unidad, y nombre y valor solo si la asamblea lo aprobó así. Nada de teléfonos, cédulas ni comentarios.
4. Ubícala donde la vean los propietarios, no en recepción, ascensor de visitantes ni fachada.
5. Retira a quien pague, ese mismo día.

**Texto sugerido.** «Relación de unidades con expensas comunes pendientes, con corte a [fecha], según el artículo 30 de la Ley 675 de 2001.
Si ve una diferencia o quiere un acuerdo de pago, escriba a [contacto].»

## Cámaras
Las imágenes son datos personales. Pon avisos visibles que digan quién es el responsable, para qué se graba, qué derechos hay y dónde está la
política. Compartir un video en el grupo «para identificar a alguien» expone a la copropiedad ante la Superintendencia de Industria y
Comercio.

**Modelo de aviso.** «Zona videovigilada. Responsable: [Conjunto], NIT [número], [contacto]. Finalidad: seguridad de personas y bienes. Usted
puede conocer, actualizar y pedir la supresión de sus datos. Política de tratamiento: [enlace o lugar].»

## Frases peligrosas y su reemplazo
| No escribas | Escribe |
|---|---|
| «Los morosos no podrán votar» | «Le invitamos a ponerse al día antes de la asamblea» |
| «El del 304 rompió el vidrio» | «Se dañó un vidrio en el hall. El caso está en trámite» |
| «Prohibido subir perros al ascensor» | «Lleve su perro con traílla y cerca de usted» |
| «Multa inmediata de $…» | «El reglamento prevé un procedimiento cuando no se corrige» |
| «Si no paga, le cortamos el agua» | «Escríbanos para acordar una forma de pago» |

## Si ya se publicó algo indebido
1. Retíralo de inmediato y pide que no lo reenvíen.
2. Guarda constancia de cuándo se publicó y cuándo se retiró.
3. Escribe en privado a la persona afectada.
4. Consulta a Themis: puede haber un reclamo de datos con plazo de 15 días hábiles.`,
      fuentes: [
        { norma: "Ley 675 de 2001, arts. 30, 39 y 59", url: "https://www.alcaldiabogota.gov.co/sisjur/normas/Norma1.jsp?i=4162" },
        { norma: "Corte Constitucional, sentencia C-328 de 2019", url: URL_C_328_19 },
        { norma: "Ley 1581 de 2012", url: URL_LEY_1581 },
        { norma: "SIC, concepto 23-281341 de 2023 (avisos de videovigilancia)", url: "https://www.sic.gov.co/sites/default/files/concepto-boletin-juridico/23281341.pdf" },
        { norma: "SIC, Guía de datos personales en la propiedad horizontal", url: URL_SIC_GUIA_PH },
        { norma: "Corte Constitucional, sentencia T-199 de 2026", url: URL_T_199_26 },
      ],
    },
  ],
};
