import { db } from "@/lib/db";
import { PLANS, TRIAL_LIMITS } from "@/lib/epayco";
import {
  normalizePlanId,
  hasActiveAccess,
  TRIAL_DAYS,
  OPEN_TESTING,
  TESTING_PLAN_ID,
  type AccessCheck,
} from "@/lib/plan";

const IS_DEMO = process.env.DEMO_MODE === "true";

// ── Beta grandfathering ──────────────────────────────────────────────────────
// We're in a testing phase: every account that already existed as of the cutoff
// gets UNLIMITED access (no generation/property/file caps, no expiration). Only
// signups AFTER the cutoff go through the trial → paid flow. Zero migration —
// it's decided from User.createdAt. Extend BETA_GRANDFATHER_BEFORE (ISO date)
// to keep grandfathering later testers; set it in the past to end the beta.
const GRANDFATHER_BEFORE = new Date(
  process.env.BETA_GRANDFATHER_BEFORE || "2026-07-15T00:00:00Z"
);

/**
 * Cliente de base de datos que aceptan los helpers de cupo: el global `db` o el `tx` de un `db.$transaction`. Pasar `tx` hace que
 * toda la comprobación corra en LA MISMA conexión (el pool de PrismaPg es de 10: una petición que dentro de su transacción leyera
 * con el `db` global retendría 2-3 conexiones a la vez y ~10 peticiones concurrentes agotarían el pool esperándose entre sí).
 */
export type ClienteUso = Pick<typeof db, "user" | "subscription" | "generation">;

async function isGrandfathered(userId: string, cliente: ClienteUso = db): Promise<boolean> {
  try {
    const user = await cliente.user.findUnique({
      where: { id: userId },
      select: { createdAt: true },
    });
    return !!user && user.createdAt < GRANDFATHER_BEFORE;
  } catch {
    return false;
  }
}

// Colombia is UTC-5 all year (no DST). Compute daily/monthly quota windows in
// Bogotá local time so the "day" doesn't reset at 7 p.m. for our users.
const BOGOTA_OFFSET_MS = 5 * 60 * 60 * 1000;
function bogotaStartOfDay(now: Date): Date {
  const local = new Date(now.getTime() - BOGOTA_OFFSET_MS);
  const midnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  return new Date(midnight + BOGOTA_OFFSET_MS);
}
function bogotaStartOfMonth(now: Date): Date {
  const local = new Date(now.getTime() - BOGOTA_OFFSET_MS);
  const first = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1);
  return new Date(first + BOGOTA_OFFSET_MS);
}

// A generation only counts against quota if it succeeded or is still genuinely
// in flight. Rows stuck in "processing"/"pending" past this window are treated
// as dead (the serverless function died) and never consume the user's quota.
export const STUCK_MS = 15 * 60 * 1000;
/**
 * Un acta de una reunión (Generation con `meetingId`) no corre dentro de una función de 300 s: son varias tareas de la cola,
 * con reintentos que esperan hasta 10 min. Se da por muerta cuando pasan 3 h SIN ACTIVIDAD (cada tarea que termina toca la
 * fila), no por haberse creado hace más de 15 min.
 */
export const STUCK_REUNION_MS = 3 * 60 * 60 * 1000;
/**
 * Una fila de un lote que sigue "pending" no está colgada: espera su turno en la cola del cron (un lote de 50 tarda ~25 min en
 * drenar y uno grande, horas). Por eso failStuckGenerations no la reapa y sigue gastando cupo. Pasado este tiempo se da por
 * abandonada (el cron no la tomó en un día) y deja de contar; no se marca como fallida porque, si el cron revive, aún puede
 * recogerla y entonces contará como completada.
 */
export const LOTE_PENDIENTE_MAX_MS = 24 * 60 * 60 * 1000;

/**
 * Qué generaciones gastan cupo diario/mensual: las completadas y las que de verdad siguen en vuelo. "En vuelo" se mide con la
 * MISMA regla con que failStuckGenerations decide que una fila está muerta (lo que ese vigilante reapa, aquí no cuenta), para que
 * contar y reapar no se desvíen:
 *  - Suelta (un solo documento, corre dentro de una función de 300 s): menos de 15 min desde que se creó.
 *  - De un lote, ya reclamada por el cron (processing): menos de 15 min SIN ACTIVIDAD. No sirve la fecha de creación: las 50 filas
 *    se crean a la vez y el cron las reclama de a pocas, así que una fila viva puede llevar 40 min "creada".
 *  - De un lote, esperando turno (pending): cuenta hasta LOTE_PENDIENTE_MAX_MS.
 *  - Acta de una reunión: menos de STUCK_REUNION_MS sin actividad.
 * Es un superconjunto de la regla anterior (solo por creación): nada que antes contara deja de contar.
 */
function activeGenerationWhere(userId: string, since: Date, ahora: number = Date.now()) {
  const enVuelo = { in: ["processing", "pending"] };
  const sinActividadLimite = new Date(ahora - STUCK_MS);
  return {
    userId,
    createdAt: { gte: since },
    OR: [
      { status: "completed" },
      { status: enVuelo, batchId: null, meetingId: null, createdAt: { gte: sinActividadLimite } },
      { status: "processing", batchId: { not: null }, updatedAt: { gte: sinActividadLimite } },
      { status: "pending", batchId: { not: null }, createdAt: { gte: new Date(ahora - LOTE_PENDIENTE_MAX_MS) } },
      { status: enVuelo, meetingId: { not: null }, updatedAt: { gte: new Date(ahora - STUCK_REUNION_MS) } },
    ],
  };
}

/**
 * Central access gate: does this user have an active plan or a live trial?
 *
 * Lazy trial creation: a user with NO Subscription row gets a fresh
 * "trialing" subscription for TRIAL_DAYS starting now. This both implements
 * the advertised 7-day trial for new signups and soft-migrates existing
 * users (who previously had unlimited free Pro access) instead of hard-
 * locking them out.
 */
export async function checkSubscriptionAccess(userId: string, cliente: ClienteUso = db): Promise<AccessCheck> {
  if (IS_DEMO) return { allowed: true, status: "active" };

  // Fase de pruebas: todos entran con funciones Pro. Se devuelve ANTES de
  // tocar la base para no crear suscripciones de prueba que luego vencerían y
  // volverían a bloquear al usuario cuando esta fase termine.
  if (OPEN_TESTING) return { allowed: true, status: "testing" };

  // Beta testers (existing accounts) get unrestricted access, no trial row.
  if (await isGrandfathered(userId, cliente)) return { allowed: true, status: "beta" };

  try {
    let sub = await cliente.subscription.findUnique({ where: { userId } });
    if (!sub) {
      const now = new Date();
      const ends = new Date(now.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000);
      sub = await cliente.subscription.create({
        data: {
          userId,
          status: "trialing",
          planId: "pro",
          currentPeriodStart: now,
          currentPeriodEnd: ends,
        },
      });
    }
    return hasActiveAccess(sub);
  } catch (e) {
    // Fail-open on infrastructure errors so a DB blip doesn't lock everyone
    // out; usage limits below still apply.
    console.error("[usage] checkSubscriptionAccess failed:", e);
    return { allowed: true, status: "unknown" };
  }
}

type PlanLimits = {
  generationsPerDay: number;
  generationsPerMonth: number;
  maxFileSizeMb: number;
  maxFilesPerGeneration: number;
  maxAudioMinutes: number;
};

function getPlanLimits(planId?: string | null): PlanLimits {
  const p = normalizePlanId(OPEN_TESTING ? TESTING_PLAN_ID : planId);
  if (p === "elite") return { ...PLANS.elite.limits };
  if (p === "business") return { ...PLANS.business.limits };
  return { ...PLANS.pro.limits };
}

export async function checkUsageLimits(userId: string, cliente: ClienteUso = db): Promise<{
  allowed: boolean;
  reason?: string;
  dailyUsed: number;
  monthlyUsed: number;
}> {
  // Gate on subscription/trial status first — without an active plan or a
  // live trial, no generations at all.
  const access = await checkSubscriptionAccess(userId, cliente);
  if (!access.allowed) {
    return { allowed: false, reason: access.reason, dailyUsed: 0, monthlyUsed: 0 };
  }

  // Beta testers: no generation caps.
  if (access.status === "beta") {
    return { allowed: true, dailyUsed: 0, monthlyUsed: 0 };
  }

  // Reap dead "processing" rows before counting, so a generation whose backend
  // died never permanently consumes quota (especially the trial's TOTAL cap,
  // which — unlike the daily/monthly windows — can't be escaped by waiting).
  await failStuckGenerations(userId, cliente);

  const now = new Date();
  const startOfDay = bogotaStartOfDay(now);
  const startOfMonth = bogotaStartOfMonth(now);

  // ── Trial: strict TOTAL caps (not monthly), so a 7-day trial can't be milked.
  if (access.status === "trialing") {
    let trialStart: Date | undefined;
    try {
      const sub = await cliente.subscription.findUnique({
        where: { userId },
        select: { currentPeriodStart: true },
      });
      trialStart = sub?.currentPeriodStart ?? undefined;
    } catch {
      /* fall through: counts all-time, still bounded by the total cap */
    }

    // En secuencia: sobre un cliente de transacción (una sola conexión) Promise.all no acelera nada y mezcla las consultas.
    const trialDaily = await cliente.generation.count({ where: activeGenerationWhere(userId, startOfDay) });
    const trialTotal = await cliente.generation.count({
      where: {
        userId,
        ...(trialStart ? { createdAt: { gte: trialStart } } : {}),
        status: { in: ["completed", "processing", "pending"] },
      },
    });

    if (trialTotal >= TRIAL_LIMITS.totalGenerations) {
      return {
        allowed: false,
        reason: `Tu prueba gratis incluye ${TRIAL_LIMITS.totalGenerations} generaciones. Elige un plan en Suscripción para seguir.`,
        dailyUsed: trialDaily,
        monthlyUsed: trialTotal,
      };
    }
    if (trialDaily >= TRIAL_LIMITS.generationsPerDay) {
      return {
        allowed: false,
        reason: `En la prueba gratis puedes generar ${TRIAL_LIMITS.generationsPerDay} documentos por día. Vuelve mañana o elige un plan.`,
        dailyUsed: trialDaily,
        monthlyUsed: trialTotal,
      };
    }
    return { allowed: true, dailyUsed: trialDaily, monthlyUsed: trialTotal };
  }

  // Get user's plan
  let limits: PlanLimits = { ...PLANS.pro.limits };
  try {
    const sub = await cliente.subscription.findUnique({ where: { userId } });
    limits = getPlanLimits(sub?.planId);
  } catch {
    // default to pro limits
  }

  const dailyCount = await cliente.generation.count({ where: activeGenerationWhere(userId, startOfDay) });
  const monthlyCount = await cliente.generation.count({ where: activeGenerationWhere(userId, startOfMonth) });

  if (dailyCount >= limits.generationsPerDay) {
    return {
      allowed: false,
      reason: `Has alcanzado el l\u00edmite diario de ${limits.generationsPerDay} generaciones.`,
      dailyUsed: dailyCount,
      monthlyUsed: monthlyCount,
    };
  }

  if (monthlyCount >= limits.generationsPerMonth) {
    return {
      allowed: false,
      reason: `Has alcanzado el l\u00edmite mensual de ${limits.generationsPerMonth} generaciones.`,
      dailyUsed: dailyCount,
      monthlyUsed: monthlyCount,
    };
  }

  return { allowed: true, dailyUsed: dailyCount, monthlyUsed: monthlyCount };
}

/**
 * Watchdog: mark generations stuck in "processing"/"pending" past the dead
 * window as failed, so the UI stops polling forever and the row stops
 * pretending to be in flight. Called from the job-status path.
 */
export async function failStuckGenerations(userId: string, cliente: ClienteUso = db): Promise<void> {
  try {
    const ahora = Date.now();
    const limite = new Date(ahora - STUCK_MS);
    await cliente.generation.updateMany({
      where: {
        userId,
        OR: [
          // Single generations: a live one runs inside a 300s function, so
          // processing/pending past 15 min means the function died.
          { batchId: null, meetingId: null, createdAt: { lt: limite }, status: { in: ["processing", "pending"] } },
          // Batch generations: "pending" ones are just waiting in the queue for
          // the cron (a 50-property batch can take a while) and must NOT be
          // reaped. Only reap ones the cron claimed ("processing") but died on.
          // Se mide por ACTIVIDAD (updatedAt), igual que el reaper del cron: las filas de un lote se crean a la vez y el cron
          // las reclama de a pocas, así que por fecha de creación se mataba una fila viva reclamada 20+ min después de crearse
          // (y este vigilante corre cada vez que la misma persona pide el cupo de otra generación).
          { batchId: { not: null }, updatedAt: { lt: limite }, status: "processing" },
          // Actas de reuniones: van por la cola, se miden por actividad (ver STUCK_REUNION_MS).
          { meetingId: { not: null }, updatedAt: { lt: new Date(ahora - STUCK_REUNION_MS) }, status: { in: ["processing", "pending"] } },
        ],
      },
      data: {
        status: "failed",
        errorMessage: "La generación excedió el tiempo máximo y se canceló.",
      },
    });
  } catch (e) {
    console.error("[usage] failStuckGenerations:", e);
  }
}

/**
 * Per-generation file caps for the user (trial is stricter than any paid plan).
 * Enforced server-side in the generation route so a trialer can't drive Whisper
 * cost with 20×25 MB of audio.
 */
export async function getGenerationFileLimits(
  userId: string
): Promise<{ maxFiles: number; maxFileSizeMb: number }> {
  if (OPEN_TESTING) {
    const l = getPlanLimits(TESTING_PLAN_ID);
    return { maxFiles: l.maxFilesPerGeneration, maxFileSizeMb: l.maxFileSizeMb };
  }
  try {
    const access = await checkSubscriptionAccess(userId);
    if (access.status === "beta") {
      return { maxFiles: 20, maxFileSizeMb: 25 };
    }
    if (access.status === "trialing") {
      return {
        maxFiles: TRIAL_LIMITS.maxFilesPerGeneration,
        maxFileSizeMb: TRIAL_LIMITS.maxFileSizeMb,
      };
    }
    const sub = await db.subscription.findUnique({ where: { userId } });
    const limits = getPlanLimits(sub?.planId);
    return { maxFiles: limits.maxFilesPerGeneration, maxFileSizeMb: limits.maxFileSizeMb };
  } catch {
    return {
      maxFiles: PLANS.pro.limits.maxFilesPerGeneration,
      maxFileSizeMb: PLANS.pro.limits.maxFileSizeMb,
    };
  }
}

/** Max properties allowed for the user's current plan (trial = Pro level). */
export async function getMaxProperties(userId: string): Promise<number> {
  if (OPEN_TESTING) return PLANS[TESTING_PLAN_ID as "pro"].maxProperties;
  try {
    const sub = await db.subscription.findUnique({ where: { userId } });
    const p = normalizePlanId(sub?.planId);
    if (p === "elite") return PLANS.elite.maxProperties;
    if (p === "business") return PLANS.business.maxProperties;
    return PLANS.pro.maxProperties;
  } catch {
    return PLANS.pro.maxProperties;
  }
}

/** Whether the user can create another property under their plan's cap. */
export async function checkPropertyLimit(userId: string): Promise<{
  allowed: boolean;
  reason?: string;
  limit: number;
  current: number;
}> {
  // Beta testers: unlimited properties.
  const access = await checkSubscriptionAccess(userId);
  if (access.status === "beta") return { allowed: true, limit: 999, current: 0 };

  const limit = await getMaxProperties(userId);
  // Elite is effectively unlimited — don't even count.
  if (limit >= 999) return { allowed: true, limit, current: 0 };

  let current = 0;
  try {
    current = await db.property.count({ where: { userId } });
  } catch {
    // If we can't count, don't block creation on an infra blip.
    return { allowed: true, limit, current: 0 };
  }
  if (current >= limit) {
    return {
      allowed: false,
      reason: `Tu plan permite hasta ${limit} propiedades. Sube de plan en Suscripción para agregar más.`,
      limit,
      current,
    };
  }
  return { allowed: true, limit, current };
}

export async function recordUsage(
  userId: string,
  tokens: number,
  costUsd: number,
  type: string
) {
  await db.usageRecord.create({
    data: { userId, tokens, costUsd, type },
  });
}

export async function getUsageSummary(userId: string) {
  const now = new Date();
  const startOfMonth = bogotaStartOfMonth(now);
  const startOfDay = bogotaStartOfDay(now);

  let limits: PlanLimits = { ...PLANS.pro.limits };
  let planStatus = "none";
  let planName: "pro" | "business" | "elite" | null = null;
  let trialEndsAt: string | null = null;
  let periodEndsAt: string | null = null;
  const grandfathered = await isGrandfathered(userId);
  try {
    // Primero la puerta de acceso: a una cuenta sin suscripción le abre su prueba, y así la tarjeta ya la muestra la primera vez.
    const access = await checkSubscriptionAccess(userId);
    const sub = await db.subscription.findUnique({ where: { userId } });
    limits = getPlanLimits(sub?.planId);
    planName = normalizePlanId(sub?.planId);
    if (grandfathered) {
      planStatus = "beta";
    } else {
      planStatus = access.status;
      trialEndsAt = access.trialEndsAt ? access.trialEndsAt.toISOString() : null;
      periodEndsAt = access.periodEndsAt ? access.periodEndsAt.toISOString() : null;
    }
  } catch {
    if (grandfathered) planStatus = "beta";
  }

  // La prueba gratis se crea con planId "pro", así que getPlanLimits devolvía
  // los topes de Pro (3/día, 15/mes) mientras checkUsageLimits aplicaba de
  // verdad los de TRIAL_LIMITS (2/día, 5 en total): la tarjeta de uso prometía
  // el triple de lo que el usuario podía hacer y el corte llegaba por sorpresa.
  if (planStatus === "trialing") {
    limits = {
      ...limits,
      generationsPerDay: TRIAL_LIMITS.generationsPerDay,
      generationsPerMonth: TRIAL_LIMITS.totalGenerations,
    };
  }

  // El tope de la prueba es EN TOTAL, no del mes: una prueba que cruza el fin de mes no vuelve a empezar de cero.
  const desde = planStatus === "trialing" ? new Date(0) : startOfMonth;
  const [monthlyGenerations, dailyGenerations, monthlyTokens] = await Promise.all([
    db.generation.count({
      where: { userId, createdAt: { gte: desde }, status: "completed" },
    }),
    db.generation.count({
      where: { userId, createdAt: { gte: startOfDay }, status: "completed" },
    }),
    db.usageRecord.aggregate({
      where: { userId, date: { gte: startOfMonth } },
      _sum: { tokens: true, costUsd: true },
    }),
  ]);

  return {
    monthlyGenerations,
    dailyGenerations,
    monthlyTokens: monthlyTokens._sum.tokens ?? 0,
    monthlyCost: monthlyTokens._sum.costUsd ?? 0,
    limits,
    planStatus,
    planName,
    trialEndsAt,
    periodEndsAt,
  };
}
