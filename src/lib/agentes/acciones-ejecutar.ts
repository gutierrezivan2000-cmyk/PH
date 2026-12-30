/**
 * Proponer, aprobar y ejecutar las acciones de los agentes (ver `acciones.ts`). Todo filtra por el dueño de la copropiedad y revalida
 * al ejecutar: lo que se guardó como «pendiente» no se da por bueno, porque pasó tiempo y la persona o los datos pudieron cambiar.
 */
import { applyPaymentFifoTx, fmtCOP } from "@/lib/cartera";
import { OPCIONES_TX_CARTERA } from "@/lib/cartera-movimientos";
import { hoyEnBogota } from "@/lib/certificados";
import { correoEnTexto } from "@/lib/correos";
import { moduloVisible } from "@/lib/feature-flags";
import { cambiarPqrs } from "@/lib/pqrs-respuesta";
import { saldoDelFondo, sanitizeBudgetItems } from "@/lib/presupuesto";
import { registrarEvento } from "./eventos";
import { sinModuloParaElAgente, sinModuloParaLaPersona } from "./sin-modulo";
import { ETIQUETA_DE_ACCION, MODULO_DE_ACCION, validarAccion, type AccionValidada, type TipoDeAccion } from "./acciones";
import type { Visibles } from "./briefing-datos";

export type ContextoDeAccion = { userId: string; agentId: string; chatId?: string | null; visibles: Visibles };

/**
 * Cuántas propuestas puede haber sin decidir. Solo cuentan las de los últimos días: cada corrección deja atrás una tarjeta que nadie va
 * a tocar, y contándolas todas los agentes dejaban de poder proponer para siempre al juntar veinte repartidas en chats viejos.
 */
export const TOPE_DE_PENDIENTES = 20;
export const DIAS_QUE_CUENTA_UNA_PENDIENTE = 3;

const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
const fechaDelDia = (iso: string) => new Date(`${iso}T12:00:00-05:00`);

type Ok = Extract<AccionValidada, { ok: true }>;

/** Un motivo escrito para la persona: se le muestra tal cual. Cualquier otro error (de la base, de la red) no le dice nada útil. */
class NoSePuede extends Error {}

/** ¿La cuenta puede usar el módulo que la acción necesita? */
export function moduloPermitido(tipo: TipoDeAccion, visibles: Visibles): boolean {
  const m = MODULO_DE_ACCION[tipo];
  return m === null || Boolean(visibles[m]);
}

async function propiedadDe(userId: string, propertyId: string) {
  const { db } = await import("@/lib/db");
  return db.property.findFirst({ where: { id: propertyId, userId }, select: { id: true, name: true } });
}

/** La misma regla del Presupuesto: nadie saca del fondo más de lo que tiene (el saldo quedaría negativo). El motivo, o null si alcanza. */
async function faltaEnElFondo(userId: string, propertyId: string, a: Ok): Promise<string | null> {
  if (a.tipo !== "registrar_movimiento_presupuesto" || a.datos.tipo !== "fondo_retiro") return null;
  const { db } = await import("@/lib/db");
  const sumas = await db.ledgerEntry.groupBy({ by: ["type"], where: { propertyId, userId, type: { in: ["fondo_aporte", "fondo_retiro"] } }, _sum: { amount: true } });
  const saldo = saldoDelFondo(sumas);
  return a.datos.monto <= saldo
    ? null
    : `El fondo tiene ${fmtCOP(Math.max(0, saldo))} registrados y el retiro es de ${fmtCOP(a.datos.monto)}. Si ya tenía dinero antes de usar SOPH.IA, registra primero ese saldo como aporte al fondo.`;
}

const pqrsCerrada = (codigo: string) => `La ${codigo} está cerrada. Para responderla hay que reabrirla: responde con el estado «en_proceso».`;

/**
 * Lo que solo se sabe mirando los datos, antes de mostrar la tarjeta: que se va a poder cumplir y qué va a pasar exactamente. Devuelve la
 * acción como se guarda (con la unidad del directorio, o si al residente le llegará un correo) o el motivo por el que no se puede.
 */
async function precisar(userId: string, propertyId: string, a: Ok, datosPedidos: unknown): Promise<Ok | { ok: false; error: string }> {
  const { db } = await import("@/lib/db");
  if (a.tipo === "registrar_pago") {
    const unidad = await resolverUnidad(userId, propertyId, a.datos.unidad);
    if ("error" in unidad) return { ok: false, error: unidad.error };
    // La tarjeta y lo que se guarda llevan la etiqueta exacta del directorio: lo que ve la persona es lo que se aplicará.
    return validarAccion(a.tipo, { ...a.datos, unidad: unidad.label }, hoyEnBogota());
  }
  if (a.tipo === "responder_pqrs") {
    const q = await db.pqrs.findFirst({ where: { code: a.datos.codigo, userId, propertyId }, select: { status: true, residentContact: true } });
    if (!q) return { ok: false, error: `No encuentro la PQRS ${a.datos.codigo} en esta copropiedad.` };
    if (q.status === "cerrado" && !a.datos.estado) return { ok: false, error: pqrsCerrada(a.datos.codigo) };
    // Un correo no se puede deshacer: sale solo si la tarjeta que la persona aprueba dice a qué dirección.
    const correo = correoEnTexto(q.residentContact);
    const avisar = correo !== null && (datosPedidos as { avisar?: unknown } | null)?.avisar !== false;
    const r = validarAccion(a.tipo, { ...a.datos, avisar }, hoyEnBogota());
    if (!r.ok) return r;
    const aviso = avisar ? `Se le enviará también por correo a ${correo}.` : correo ? "No se le enviará por correo: la verá en su portal." : "No dejó un correo: la verá en su portal.";
    return { ...r, resumen: `${r.resumen}\n\n${aviso}` };
  }
  const falta = await faltaEnElFondo(userId, propertyId, a);
  return falta ? { ok: false, error: falta } : a;
}

/**
 * La unidad a la que se aplica un pago: SOLO por coincidencia exacta de su etiqueta (sin mayúsculas ni espacios de más).
 * Nunca por parecido: «Apto 1» no es «Apto 12», y un pago mal asignado mueve dinero entre residentes.
 */
export async function resolverUnidad(userId: string, propertyId: string, etiqueta: string): Promise<{ id: string; label: string } | { error: string }> {
  const { db } = await import("@/lib/db");
  const buscada = normalizar(etiqueta);
  if (!buscada) return { error: "Indica la unidad (por ejemplo «Apto 502»)." };
  const unidades = await db.unit.findMany({ where: { propertyId, userId }, select: { id: true, label: true } });
  const exactas = unidades.filter((u) => normalizar(u.label) === buscada);
  if (exactas.length === 1) return exactas[0];
  if (exactas.length > 1) return { error: `Hay varias unidades llamadas «${etiqueta}»; no se puede elegir una sola.` };
  return { error: `No encuentro la unidad «${etiqueta}» en esta copropiedad. Escríbela tal como aparece en el directorio.` };
}

export type RespuestaDePropuesta =
  | { ok: true; id: string; tipo: TipoDeAccion; etiqueta: string; resumen: string; propiedad: string }
  | { ok: false; error: string };

/** Un agente propone una acción: se valida y se guarda como PENDIENTE; no ocurre nada hasta que la persona la apruebe. */
export async function proponerAccion(ctx: ContextoDeAccion, entrada: { tipo?: unknown; propertyId?: unknown; datos?: unknown }): Promise<RespuestaDePropuesta> {
  const a = validarAccion(entrada.tipo, entrada.datos, hoyEnBogota());
  if (!a.ok) return { ok: false, error: a.error };
  const modulo = MODULO_DE_ACCION[a.tipo];
  if (modulo && !moduloPermitido(a.tipo, ctx.visibles)) return { ok: false, error: sinModuloParaElAgente(modulo) };
  if (typeof entrada.propertyId !== "string" || !entrada.propertyId) return { ok: false, error: "Falta la copropiedad (propertyId)." };
  const propiedad = await propiedadDe(ctx.userId, entrada.propertyId);
  if (!propiedad) return { ok: false, error: "Esa copropiedad no existe en esta cuenta." };
  const aGuardar = await precisar(ctx.userId, propiedad.id, a, entrada.datos);
  if (!aGuardar.ok) return aGuardar;

  const { db } = await import("@/lib/db");
  const { ensureOperacionSchema } = await import("@/lib/ensure-operacion-schema");
  await ensureOperacionSchema();
  const desde = new Date(Date.now() - DIAS_QUE_CUENTA_UNA_PENDIENTE * 86_400_000);
  const pendientes = await db.agentAction.count({ where: { userId: ctx.userId, status: "pendiente", createdAt: { gte: desde } } });
  if (pendientes >= TOPE_DE_PENDIENTES) return { ok: false, error: "Hay demasiadas acciones sin decidir. Pídele a la persona que apruebe o rechace las pendientes primero." };

  const fila = await db.agentAction.create({
    data: { userId: ctx.userId, propertyId: propiedad.id, chatId: ctx.chatId ?? null, agentId: ctx.agentId, type: aGuardar.tipo, summary: aGuardar.resumen, payload: aGuardar.datos as unknown as object },
    select: { id: true },
  });
  return { ok: true, id: fila.id, tipo: aGuardar.tipo, etiqueta: ETIQUETA_DE_ACCION[aGuardar.tipo], resumen: aGuardar.resumen, propiedad: propiedad.name };
}

/* ── Ejecución ─────────────────────────────────────────────────────── */

async function ejecutar(userId: string, propertyId: string, a: Ok): Promise<{ mensaje: string; refType: string; refId: string; modulo: "cartera" | "presupuesto" | "pqrs" | "bitacora"; resumenEvento: string }> {
  const { db } = await import("@/lib/db");

  if (a.tipo === "registrar_pago") {
    const unidad = await resolverUnidad(userId, propertyId, a.datos.unidad);
    if ("error" in unidad) throw new NoSePuede(unidad.error);
    const { pago, sobrante } = await db.$transaction(async (tx) => {
      const { allocations, leftover } = await applyPaymentFifoTx(tx as unknown as Parameters<typeof applyPaymentFifoTx>[0], unidad.id, a.datos.monto);
      const creado = await tx.unitPayment.create({
        data: { userId, propertyId, unitId: unidad.id, amount: a.datos.monto, method: a.datos.metodo, reference: a.datos.referencia, allocations: allocations as unknown as object, receivedAt: fechaDelDia(a.datos.fecha) },
      });
      return { pago: creado, sobrante: leftover };
    }, OPCIONES_TX_CARTERA);
    const m = `Pago de ${fmtCOP(a.datos.monto)} registrado en ${unidad.label}${sobrante > 0 ? ` (${fmtCOP(sobrante)} quedaron como saldo a favor)` : ""}.`;
    return { mensaje: m, refType: "UnitPayment", refId: pago.id, modulo: "cartera", resumenEvento: `Pago de ${fmtCOP(a.datos.monto)} registrado en ${unidad.label} (${a.datos.metodo})` };
  }

  if (a.tipo === "registrar_movimiento_presupuesto") {
    // Se vuelve a mirar: entre la propuesta y la aprobación pudo salir dinero del fondo.
    const falta = await faltaEnElFondo(userId, propertyId, a);
    if (falta) throw new NoSePuede(falta);
    const anio = Number(a.datos.fecha.slice(0, 4));
    let itemId: string | null = null;
    if (a.datos.rubro && (a.datos.tipo === "ingreso" || a.datos.tipo === "gasto")) {
      const presupuesto = await db.budget.findFirst({ where: { propertyId, userId, year: anio }, select: { items: true } });
      const buscado = normalizar(a.datos.rubro);
      const candidatos = sanitizeBudgetItems(presupuesto?.items ?? []).filter((i) => i.group === a.datos.tipo);
      const rubro = candidatos.find((i) => normalizar(i.concept) === buscado) ?? candidatos.find((i) => normalizar(i.concept).includes(buscado));
      itemId = rubro?.id ?? null;
    }
    const mov = await db.ledgerEntry.create({ data: { userId, propertyId, date: fechaDelDia(a.datos.fecha), concept: a.datos.concepto, itemId, type: a.datos.tipo, amount: a.datos.monto } });
    return {
      mensaje: `Movimiento registrado: ${a.datos.tipo.replace("_", " ")} de ${fmtCOP(a.datos.monto)} por «${a.datos.concepto}»${a.datos.rubro ? (itemId ? ` en el rubro ${a.datos.rubro}` : ` (no encontré el rubro «${a.datos.rubro}», quedó sin clasificar)`) : ""}.`,
      refType: "LedgerEntry", refId: mov.id, modulo: "presupuesto",
      resumenEvento: `Movimiento de ${fmtCOP(a.datos.monto)} registrado (${a.datos.tipo.replace("_", " ")}): ${a.datos.concepto}`,
    };
  }

  if (a.tipo === "responder_pqrs") {
    const r = await cambiarPqrs({ userId, cual: { code: a.datos.codigo, propertyId }, respuesta: a.datos.respuesta, estado: a.datos.estado, avisar: a.datos.avisar });
    if (r.tipo === "no_encontrada") throw new NoSePuede(`No encuentro la PQRS ${a.datos.codigo}.`);
    if (r.tipo === "cerrada") throw new NoSePuede(pqrsCerrada(a.datos.codigo));
    if (r.tipo === "no_disponible") throw new NoSePuede("El servicio no está disponible en este momento. Pídele al agente que lo proponga de nuevo en un minuto.");
    if (r.tipo === "repetida") {
      return { mensaje: `Esa misma respuesta ya estaba guardada en la ${a.datos.codigo}: no se envió dos veces.`, refType: "Pqrs", refId: r.solicitud.id, modulo: "pqrs", resumenEvento: `${a.datos.codigo} respondida` };
    }
    const estado = r.estado.replace("_", " ");
    const aviso = r.notificado ? "El residente ya la recibió por correo." : r.motivoSinAviso ?? "El residente la verá en su portal.";
    return { mensaje: `Respuesta guardada en la ${a.datos.codigo} (estado: ${estado}). ${aviso}`, refType: "Pqrs", refId: r.solicitud.id, modulo: "pqrs", resumenEvento: `${a.datos.codigo} respondida (estado ${estado})` };
  }

  const activo = await db.commonAsset.create({
    data: { userId, propertyId, kind: a.datos.tipo, name: a.datos.nombre, provider: a.datos.proveedor, reference: a.datos.referencia, dueDate: fechaDelDia(a.datos.fecha), recurrenceMonths: a.datos.recurrenciaMeses, status: "active" },
  });
  return { mensaje: `Agregado a la bitácora: «${a.datos.nombre}» con fecha ${a.datos.fecha}.`, refType: "CommonAsset", refId: activo.id, modulo: "bitacora", resumenEvento: `${a.datos.tipo === "poliza" ? "Póliza" : "Zona común"} «${a.datos.nombre}» agregada a la bitácora (${a.datos.fecha})` };
}

export type ResultadoDeDecision = { ok: boolean; estado: "aprobada" | "rechazada" | "fallida" | "ya_decidida" | "no_encontrada"; mensaje: string };

/** La persona aprueba o rechaza una acción pendiente. Aprobar la ejecuta (una sola vez, aunque se pulse dos veces). */
export async function decidirAccion(userId: string, id: string, decision: "aprobar" | "rechazar", visibles: Visibles): Promise<ResultadoDeDecision> {
  const { db } = await import("@/lib/db");
  const { ensureOperacionSchema } = await import("@/lib/ensure-operacion-schema");
  await ensureOperacionSchema();
  const accion = await db.agentAction.findFirst({ where: { id, userId }, select: { id: true, status: true, type: true, payload: true, propertyId: true, agentId: true } });
  if (!accion) return { ok: false, estado: "no_encontrada", mensaje: "No encuentro esa acción." };
  if (accion.status !== "pendiente") return { ok: false, estado: "ya_decidida", mensaje: `Esa acción ya estaba ${accion.status}.` };

  // Se «reclama» antes de actuar: dos clics a la vez no la ejecutan dos veces.
  const nuevo = decision === "aprobar" ? "aprobada" : "rechazada";
  const reclamo = await db.agentAction.updateMany({ where: { id, userId, status: "pendiente" }, data: { status: nuevo, decidedAt: new Date() } });
  if (reclamo.count !== 1) return { ok: false, estado: "ya_decidida", mensaje: "Esa acción ya fue decidida." };
  if (decision === "rechazar") return { ok: true, estado: "rechazada", mensaje: "Acción rechazada. No se hizo nada." };

  const falla = async (mensaje: string): Promise<ResultadoDeDecision> => {
    await db.agentAction.update({ where: { id }, data: { status: "fallida", result: { error: mensaje } } });
    return { ok: false, estado: "fallida", mensaje };
  };
  let r: Awaited<ReturnType<typeof ejecutar>>;
  try {
    const a = validarAccion(accion.type, accion.payload, hoyEnBogota());
    if (!a.ok) return await falla(a.error);
    const modulo = MODULO_DE_ACCION[a.tipo];
    if (modulo && !moduloPermitido(a.tipo, visibles)) return await falla(sinModuloParaLaPersona(modulo));
    if (!accion.propertyId) return await falla("La acción no tiene copropiedad.");
    if (!(await propiedadDe(userId, accion.propertyId))) return await falla("La copropiedad ya no existe.");
    r = await ejecutar(userId, accion.propertyId, a);
  } catch (e) {
    console.error("[agentes/acciones] falló la ejecución:", e instanceof Error ? e.message : e);
    return await falla(e instanceof NoSePuede ? e.message : "Hubo un error y no quedó registrada. Inténtalo de nuevo o hazlo desde el módulo.");
  }
  // Desde aquí el cambio YA está hecho (el pago aplicado, la respuesta guardada). Si anotar el resultado o el evento falla,
  // la acción sigue siendo aprobada: marcarla como fallida haría creer a la persona que no pasó nada.
  try {
    await db.agentAction.update({ where: { id }, data: { result: { mensaje: r.mensaje, refType: r.refType, refId: r.refId } } });
    await registrarEvento({ userId, propertyId: accion.propertyId as string, modulo: r.modulo, accion: `${accion.type}_aprobada`, resumen: r.resumenEvento, refType: r.refType, refId: r.refId, actor: `agente:${accion.agentId}` });
  } catch (e) {
    console.error("[agentes/acciones] la acción quedó aplicada pero no se anotó su resultado:", e instanceof Error ? e.message : e);
  }
  return { ok: true, estado: "aprobada", mensaje: r.mensaje };
}

export { moduloVisible };
