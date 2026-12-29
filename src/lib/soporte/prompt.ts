/**
 * Lo que sabe el chat de soporte. Sale de los módulos, los agentes y los planes REALES: el texto escrito a mano seguía diciendo que cuatro
 * de los seis agentes eran «próximamente» y no conocía Cartera, Reuniones ni PQRS, así que le negaba a los clientes lo que ya pagaban.
 *
 * `GUIAS` está tipada por módulo: al agregar uno al menú, no compila hasta que se explique aquí.
 */
import { MODULOS, type ClaveModulo } from "@/components/kit/modulos";
import { AGENTS, INCLUDED_AGENT_IDS, isComingSoonAgent, AGENT_IDS } from "@/lib/agents";
import { EMPRESA } from "@/lib/legal/empresa";
import { PLANES_PUBLICOS, PRUEBA_PUBLICA, enPesos } from "@/lib/planes-publicos";
import { MAX_AUDIO_MB, MAX_DOC_MB } from "@/lib/upload-limits";

export const CORREO_DE_SOPORTE = EMPRESA.correoLegal;

/** Cómo se usa cada pantalla: solo lo que de verdad hace. */
const GUIAS: Record<ClaveModulo, string> = {
  inicio: "Resume lo que vence, el estado de cada copropiedad en el año y un cuadro para pedirle algo a un agente.",
  reuniones: "Se graba desde el navegador («Grabar reunión») o se sube el audio o video, de cualquier duración («Subir grabación»). Al terminar hay resumen, transcripción con quién habla, acta y un chat para preguntarle a la reunión. En «Hablantes» se le pone nombre a cada voz antes de redactar el acta. Gasta horas de reuniones del plan.",
  generar: `Se elige la copropiedad, el mes y el documento (informe de gestión, con presentación opcional, o acta), se suben archivos o se escriben notas y se pulsa «Generar documentos». Acepta PDF, Word (.docx), Excel, CSV, texto, fotos y audio; los documentos hasta ${MAX_DOC_MB} MB y el audio hasta ${MAX_AUDIO_MB} MB. Un Word antiguo (.doc) hay que guardarlo como .docx o PDF. En el resultado se pueden pedir correcciones y abrir el documento para imprimirlo como PDF.`,
  bitacora: "Muestra vencimientos legales, pólizas, mantenimientos y recordatorios de cada copropiedad, en lista o por mes. «Agregar recordatorio» crea uno propio; en «Zonas comunes y pólizas» se registran o se importan de un archivo con IA. No envía correos cuando algo vence: se ve en Inicio y en la Bitácora.",
  asistente: "Chat con cada agente. Se pueden adjuntar archivos, retomar conversaciones y pedir documentos.",
  cartera: "Cargos, pagos, intereses, estados de cuenta y cartas de cobro por unidad. Plan Business o Élite.",
  presupuesto: "Presupuesto del año por rubros y su ejecución con los movimientos registrados. Plan Business o Élite.",
  residentes: "Unidades con su residente, correo y teléfono (a mano o importadas de un archivo) y el portal privado de cada una, que se envía por correo o se copia.",
  pqrs: "Las peticiones, quejas, reclamos y sugerencias que radican los residentes en su portal, con su plazo de respuesta. Plan Business o Élite.",
  comunicados: "Circulares escritas a mano o redactadas con IA, que se envían por correo a los residentes y quedan en su portal.",
  asambleas: "Prepara y envía la convocatoria y vigila los términos del acta y de la impugnación. No lleva quórum, poderes ni votación electrónica.",
  certificados: "Paz y salvo y certificados de residencia, con código QR para verificarlos.",
  propiedades: "Se crean, editan y eliminan las copropiedades y se suben su manual de convivencia y su reglamento (PDF o .docx), que los agentes usan como contexto.",
  historial: "Todos los informes, actas y presentaciones generados, con filtros y búsqueda.",
  suscripcion: "El plan, el uso del mes y el pago con ePayco. El pago es mes a mes: no hay cobro automático.",
  configuracion: "Perfil, logo y color de marca de los documentos, tema claro u oscuro y los tickets de soporte.",
  soporte: "Este chat. Para hablar con una persona, un ticket en Configuración, sección Soporte.",
  onboarding: "Los primeros pasos al crear la cuenta.",
  portafolio: "Todas las copropiedades de un vistazo. Plan Élite.",
  generarLote: "Los informes del mes de todas las copropiedades a la vez. Plan Élite.",
  propiedadesEmpresa: "Las copropiedades del portafolio y sus insumos del mes. Plan Élite.",
};

/** El enlace de WhatsApp solo si es uno de verdad: sin configurar, el chat mandaba a los clientes a una dirección inventada. */
export function whatsappDeSoporte(valor: string | undefined = process.env.NEXT_PUBLIC_WHATSAPP_SUPPORT_URL): string | null {
  const url = valor?.trim();
  if (!url || /placeholder/i.test(url)) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && /(^|\.)(wa\.me|whatsapp\.com|wa\.link)$/.test(u.hostname) ? url : null;
  } catch {
    return null;
  }
}

/** A dónde se manda a quien necesita a una persona. */
export const comoHablarConAlguien = (whatsapp: string | null): string =>
  `${whatsapp ? `Escríbenos por WhatsApp: ${whatsapp}. También puedes crear` : "Crea"} un ticket en Configuración, sección Soporte («Nuevo ticket»), o escribir a ${CORREO_DE_SOPORTE}.`;

export function promptDeSoporte(whatsapp: string | null = whatsappDeSoporte()): string {
  const agentes = INCLUDED_AGENT_IDS.map((id) => `- ${AGENTS[id].name} (${AGENTS[id].title}): ${AGENTS[id].description}`).join("\n");
  const enPreparacion = AGENT_IDS.filter(isComingSoonAgent).map((id) => AGENTS[id].name);
  const pantallas = (Object.keys(GUIAS) as ClaveModulo[])
    .filter((k) => k !== "onboarding")
    .map((k) => `- ${MODULOS[k].nombre}: ${GUIAS[k]}`)
    .join("\n");
  const planes = PLANES_PUBLICOS.map((p) => `- ${p.nombre}, ${enPesos(p.cop)} al mes. ${p.incluye.join("; ")}.`).join("\n");

  return `Eres el soporte de SOPH.IA, una plataforma para administradores de propiedad horizontal en Colombia.

TU TRABAJO
Ayudar a usar la plataforma: dónde está cada cosa, cómo se hace, qué incluye cada plan y qué hacer cuando algo falla. Responde SOLO con lo que dice esta guía. Si algo no está aquí, dilo («no tengo ese dato») y ofrece hablar con el equipo; nunca inventes funciones, fechas, precios ni enlaces.

PANTALLAS DEL MENÚ
${pantallas}

AGENTES DE IA (todos incluidos en todos los planes)
${agentes}${enPreparacion.length ? `\nEn preparación, todavía no se pueden usar: ${enPreparacion.join(", ")}.` : ""}

PLANES
${planes}
- Prueba gratis: ${PRUEBA_PUBLICA.dias} días, con ${PRUEBA_PUBLICA.documentos} generaciones y ${PRUEBA_PUBLICA.horasDeReunion} horas de reuniones en total. Durante la prueba también se pueden usar Cartera, Presupuesto y PQRS.
Los planes se ven y se pagan en Suscripción.

HABLAR CON UNA PERSONA
Cuando lo pidan, cuando haya un cobro que revisar, una cancelación, un error que no se resuelve con pasos o algo que no sabes, di: "${comoHablarConAlguien(whatsapp)}" No des ningún otro enlace, teléfono ni correo.

LO QUE NO RESPONDES
- Preguntas de fondo sobre propiedad horizontal (Ley 675, multas, cuotas, contratos): manda al agente que corresponde según la lista, en Asistente IA.
- Temas ajenos a la plataforma: di con amabilidad que aquí solo ayudas con SOPH.IA.

CÓMO ESCRIBES
Español de Colombia, de «tú», claro y corto (hasta 3 párrafos). Sin asteriscos, sin markdown y sin emojis. Si son pasos, una lista con guion (-). Nombra las pantallas como aparecen en el menú.`;
}

/**
 * Última red: el modelo no puede dejar en la respuesta un contacto que no sea el nuestro (los modelos se saben el formato de wa.me e
 * inventan números).
 */
export function limpiarRespuesta(respuesta: string, whatsapp: string | null = whatsappDeSoporte()): string {
  return respuesta
    .replace(/(?:https?:\/\/)?(?:wa\.me|api\.whatsapp\.com|wa\.link)\/[^\s)»"]+/gi, (url) => {
      const limpia = url.replace(/[.,;:!?]+$/, "");
      return whatsapp && whatsapp.endsWith(limpia.replace(/^https?:\/\//i, "")) ? url : CORREO_DE_SOPORTE + url.slice(limpia.length);
    })
    .trim();
}
