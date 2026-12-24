import type { AgentId } from "@/lib/agents";

/**
 * Textos de la página de ventas que se comprueban con pruebas (landing.test.ts): los cálculos y los plazos de los ejemplos salen de
 * las mismas reglas que usa la app, y ninguna función se anuncia si está en pausa.
 */
export type Ejemplo = { agente: AgentId; pide: string; respuesta: string[]; base?: string };

export const EJEMPLOS: Ejemplo[] = [
  {
    agente: "themis",
    pide: "¿Qué quórum necesito para la asamblea ordinaria?",
    respuesta: [
      "Para sesionar, propietarios que sumen más de la mitad de los coeficientes. Para decidir, la mitad más uno de los coeficientes que estén representados.",
      "Si no se completa, la segunda convocatoria es el tercer día hábil siguiente al de la inicial y decide con los que lleguen. Reformar el reglamento sigue pidiendo el 70 % del total.",
    ],
    base: "Ley 675 de 2001, arts. 41, 45 y 46",
  },
  {
    agente: "chronos",
    pide: "La asamblea fue el 12 de marzo de 2027, ¿hasta cuándo tengo para publicar el acta?",
    respuesta: [
      "Hasta el miércoles 14 de abril de 2027. Son 20 días hábiles desde la reunión, sin contar San José ni los festivos de Semana Santa.",
      "Si registras la asamblea en SOPH.IA, este plazo aparece solo en tu bitácora.",
    ],
    base: "Ley 675 de 2001, art. 47",
  },
  {
    agente: "metra",
    pide: "Con un presupuesto de 480 millones, ¿cuánto paga al mes un apartamento con coeficiente 1,25 %?",
    respuesta: [
      "$500.000 al mes. La cuenta: $480.000.000 por 1,25 % son $6.000.000 al año, dividido en 12.",
      "¿Quieres el cuadro de cuotas de todas las unidades en Excel?",
    ],
    base: "Ley 675 de 2001, art. 29",
  },
  {
    agente: "nomethes",
    pide: "Compárame dos cotizaciones: 42 millones con 5 años de garantía o 35 millones con 2 años",
    respuesta: [
      "La de $42 millones sale mejor por año cubierto: $8,4 millones frente a $17,5 millones.",
      "Antes de decidir, confirma que las dos cubran los mismos metros y materiales, y pide póliza de cumplimiento. Te preparo la propuesta para el consejo.",
    ],
  },
  {
    agente: "hermes",
    pide: "Avísales a los residentes que el sábado no hay agua de 8 a 2 por lavado de tanques",
    respuesta: [
      "«Estimados residentes: este sábado, de 8:00 a. m. a 2:00 p. m., suspenderemos el servicio de agua para lavar los tanques. Les recomendamos guardar la que necesiten. Gracias por su comprensión.»",
      "Puedo enviarlo al correo de todos cuando lo apruebes.",
    ],
  },
  {
    agente: "logistes",
    pide: "¿Cada cuánto hay que lavar los tanques de agua y qué le pido al proveedor?",
    respuesta: [
      "Como mínimo cada seis meses. Pídele el certificado del lavado y desinfección, el producto que usó y los soportes de seguridad social y trabajo en alturas de su personal.",
    ],
    base: "Decreto 1575 de 2007, art. 10",
  },
];

/** Cada ventana encendida de la foto del edificio (posición en % de la imagen) es una función de SOPH.IA. */
export type VentanaDelEdificio = { id: string; nombre: string; titulo: string; texto: string; plan: "Todos los planes" | "Business y Élite"; caja: [number, number, number, number] };

export const VENTANAS: VentanaDelEdificio[] = [
  { id: "reuniones", nombre: "Reuniones", titulo: "Graba el consejo y recibe el acta", texto: "Graba desde el celular o sube el audio, aunque dure ocho horas. Recibes la transcripción completa con quién dijo qué, las decisiones, los compromisos y el acta para revisar.", plan: "Todos los planes", caja: [17.2, 8.2, 9.3, 16.4] },
  { id: "documentos", nombre: "Informes y actas", titulo: "El informe de gestión, en minutos", texto: "Sube los soportes del mes y sale el informe con su presentación. Pides los cambios con tus palabras y lo descargas en PDF y PowerPoint.", plan: "Todos los planes", caja: [31.2, 8.2, 9.4, 16.4] },
  { id: "bitacora", nombre: "Bitácora", titulo: "Lo que vence, siempre a la vista", texto: "Pólizas, asambleas, tanques, ascensores y contratos de cada copropiedad, con su fecha. Lo vencido y lo de esta semana, primero.", plan: "Todos los planes", caja: [59.2, 8.2, 9.4, 16.4] },
  { id: "portal", nombre: "Portal de residentes", titulo: "Cada unidad con su propio enlace", texto: "El residente ve sus documentos, los comunicados y pregunta por el reglamento a cualquier hora, sin instalar nada ni crear una cuenta.", plan: "Todos los planes", caja: [87.2, 8.2, 9.6, 23.6] },
  { id: "comunicados", nombre: "Comunicados", titulo: "Le dices la idea y queda escrito", texto: "Hermes redacta el aviso con el tono correcto, tú lo apruebas y sale una sola vez al correo de cada unidad y al portal.", plan: "Todos los planes", caja: [17.2, 39, 9.3, 16.8] },
  { id: "asambleas", nombre: "Asambleas", titulo: "Convocatoria y términos en orden", texto: "Arma la convocatoria, comprueba los 15 días de antelación y calcula la fecha límite para publicar el acta.", plan: "Todos los planes", caja: [31.2, 39, 9.4, 16.8] },
  { id: "certificados", nombre: "Certificados", titulo: "Paz y salvos que se pueden verificar", texto: "Antes de emitirlo revisa que la unidad esté al día. Cada certificado lleva un código QR para comprobar que es auténtico.", plan: "Todos los planes", caja: [59.2, 39, 9.4, 16.8] },
  { id: "cartera", nombre: "Cartera", titulo: "Quién debe, cuánto y desde cuándo", texto: "Causa la cuota del mes de todas las unidades, registra pagos, liquida intereses por días y redacta la carta de cobro.", plan: "Business y Élite", caja: [87.2, 39, 9.6, 16.8] },
  { id: "pagos", nombre: "Pagos en línea", titulo: "El residente paga desde su enlace", texto: "Con tu propia cuenta de ePayco: la plata llega directo a la copropiedad y el pago se abona solo en la cartera.", plan: "Business y Élite", caja: [3.1, 69.7, 9.8, 18.2] },
  { id: "presupuesto", nombre: "Presupuesto", titulo: "Lo aprobado contra lo gastado", texto: "Rubro por rubro, con el fondo de imprevistos aparte y un Excel listo para el consejo o el revisor fiscal.", plan: "Business y Élite", caja: [31.2, 69.7, 9.4, 25.6] },
  { id: "pqrs", nombre: "PQRS", titulo: "Ninguna queja se pierde", texto: "Llegan desde el portal con su número y su plazo en días hábiles. Respondes con ayuda de la IA y el residente lo ve al instante.", plan: "Business y Élite", caja: [59.2, 69.7, 9.4, 18.2] },
];

export const PREGUNTAS: { p: string; r: string }[] = [
  { p: "¿Qué necesito para empezar?", r: "Un correo y el nombre de tu copropiedad. No pedimos tarjeta. En la prueba de 7 días usas los seis agentes y todos los módulos, con 5 generaciones de documentos y 2 horas de reuniones." },
  { p: "¿Me van a cobrar automáticamente cuando termine la prueba?", r: "No. La prueba no se convierte sola en un plan y los planes tampoco se renuevan solos: cada pago cubre un mes y tú decides si sigues. Si no renuevas, tienes 7 días de gracia." },
  { p: "¿La IA se puede equivocar?", r: "Sí. Por eso cada respuesta legal cita la norma en la que se apoya, los documentos son borradores que tú revisas y ninguna acción, como registrar un pago o enviar un comunicado, ocurre sin tu aprobación. No reemplaza a tu abogado ni a tu contador." },
  { p: "¿De dónde sale lo que saben los agentes?", r: "De guías de trabajo escritas para propiedad horizontal en Colombia, con sus fuentes, y de los datos de tus propias copropiedades: cartera, reglamento, reuniones y vencimientos. Puedes leer cada guía dentro de la plataforma." },
  { p: "¿Puedo grabar una reunión del consejo o la asamblea?", r: "Sí, si les informas a los asistentes y tienes su autorización. La grabadora te lo recuerda antes de empezar, y el audio original se borra a los 90 días." },
  { p: "¿Quién ve los datos de mis residentes?", r: "Tú y las personas de tu cuenta. Cada copropiedad está separada, los archivos son privados y los tratamos como encargados, bajo la Ley 1581 de 2012. No los vendemos ni los usamos para publicidad." },
  { p: "¿Cómo pagan mis residentes en línea?", r: "Conectas tu cuenta de ePayco en la configuración. El dinero va de tu residente a tu cuenta, sin pasar por SOPH.IA; las tarifas son las que tengas con ePayco." },
  { p: "¿Puedo cambiar de plan o irme cuando quiera?", r: "Sí. Subes de plan en cualquier momento y, si te vas, basta con no renovar; antes puedes descargar tus documentos. No hay cláusula de permanencia." },
];
