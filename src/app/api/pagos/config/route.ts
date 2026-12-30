export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { requireCartera } from "@/lib/cartera-server";
import { leerPKey, leerPKeyYMigrar } from "@/lib/epayco-llaves";
import { encryptSecret, SecretBoxError } from "@/lib/secret-box";
import { entrarAEpayco } from "@/lib/epayco-ventana";

const IS_DEMO = process.env.DEMO_MODE === "true";

/**
 * Read the admin's ePayco config. Las llaves secretas (P_KEY y privada) NUNCA salen de aquí, ni completas ni en fragmentos: solo se
 * informa si están guardadas y se pueden leer.
 */
export async function GET() {
  if (IS_DEMO) {
    return NextResponse.json({ configured: false, publicKey: "", pCustId: "", pKeyConfigured: false, pKeyIlegible: false, privateKeyConfigured: false, test: true });
  }

  const r = await requireCartera();
  if ("error" in r) return r.error;
  const { userId } = r;

  try {
    const { ensureAdminSchema } = await import("@/lib/ensure-admin-schema");
    await ensureAdminSchema();
    const { db } = await import("@/lib/db");
    const u = await db.user.findUnique({
      where: { id: userId },
      select: { epaycoPublicKey: true, epaycoPCustId: true, epaycoPKey: true, epaycoPrivateKey: true, epaycoTest: true },
    });
    // Descifra para saber si la llave sirve; si seguía en claro (guardada antes del cifrado) la deja cifrada de paso.
    const llave = await leerPKeyYMigrar(userId, u?.epaycoPKey, "pagos config GET");
    const pKeyConfigured = llave.estado === "ok";
    const configured = !!(u?.epaycoPublicKey && u?.epaycoPCustId) && pKeyConfigured;
    return NextResponse.json({
      configured,
      publicKey: u?.epaycoPublicKey || "", // public key is not secret
      pCustId: u?.epaycoPCustId || "",
      pKeyConfigured,
      pKeyIlegible: llave.estado === "ilegible",
      privateKeyConfigured: leerPKey(u?.epaycoPrivateKey, "pagos config GET", "llave privada").estado === "ok",
      test: u?.epaycoTest ?? true,
    });
  } catch (e) {
    console.error("[pagos config GET]", e);
    return NextResponse.json({ error: "Error al cargar la configuración" }, { status: 500 });
  }
}

/**
 * Save the admin's ePayco config. An empty secret keeps the stored one. La P_KEY y la llave privada se guardan siempre cifradas.
 *
 * Solo se guarda completa: con un dato de menos los residentes no pueden pagar aunque la pantalla diga que sí, y un formulario que
 * llegó en blanco no puede borrar las llaves que ya funcionaban. Para dejar de cobrar en línea está `desconectar: true`.
 *
 * Antes de guardar se entra a ePayco con la pública y la privada: una llave mal copiada se descubre aquí, no cuando un residente
 * intenta pagar. Si ePayco no contesta se guarda igual y se dice que quedó sin comprobar.
 */
export async function POST(req: NextRequest) {
  if (IS_DEMO) return NextResponse.json({ ok: true, demo: true });

  const r = await requireCartera();
  if ("error" in r) return r.error;
  const { userId } = r;

  const body = await req.json().catch(() => ({}));
  const { publicKey, pCustId, pKey, privateKey, test, desconectar } = body as {
    desconectar?: boolean;
    publicKey?: string;
    pCustId?: string;
    pKey?: string;
    privateKey?: string;
    test?: boolean;
  };

  try {
    const { ensureAdminSchema } = await import("@/lib/ensure-admin-schema");
    await ensureAdminSchema();
    const { db } = await import("@/lib/db");
    if (desconectar === true) {
      // Las dos llaves que abren pagos nuevos se borran. La P_KEY y el número de cliente se conservan para poder abonar los que ya están
      // en camino (un efectivo que se paga mañana).
      await db.user.update({ where: { id: userId }, data: { epaycoPublicKey: null, epaycoPrivateKey: null }, select: { id: true } });
      return NextResponse.json({ ok: true, configured: false });
    }

    const publica = typeof publicKey === "string" ? publicKey.trim().slice(0, 200) : "";
    const cliente = typeof pCustId === "string" || typeof pCustId === "number" ? String(pCustId).trim().slice(0, 100) : "";
    // Only overwrite the secret when a real new value (not the mask) is sent.
    const nueva = (v: unknown) => (typeof v === "string" && v.trim() && !v.includes("•") ? v.trim().slice(0, 200) : null);
    const pKeyNueva = nueva(pKey);
    const privadaNueva = nueva(privateKey);
    const guardadas = await db.user.findUnique({ where: { id: userId }, select: { epaycoPublicKey: true, epaycoPKey: true, epaycoPrivateKey: true } });
    const privadaGuardada = leerPKey(guardadas?.epaycoPrivateKey, "pagos config POST", "llave privada");
    const privada = privadaNueva ?? (privadaGuardada.estado === "ok" ? privadaGuardada.pKey : null);
    const faltan = [
      !publica && "la Public Key",
      !privada && "la Private Key",
      !cliente && "el P_CUST_ID_CLIENTE",
      !pKeyNueva && leerPKey(guardadas?.epaycoPKey, "pagos config POST").estado !== "ok" && "la P_KEY",
    ].filter((x): x is string => Boolean(x));
    if (faltan.length > 0) {
      const lista = faltan.length > 1 ? `${faltan.slice(0, -1).join(", ")} y ${faltan[faltan.length - 1]}` : faltan[0];
      return NextResponse.json(
        {
          error: `${faltan.length > 1 ? "Faltan" : "Falta"} ${lista}. No se cambió nada. Las llaves están en tu panel de ePayco, en Configuración › Personalizaciones › Llaves secretas.`,
          code: "incompleta",
        },
        { status: 400 }
      );
    }

    let comprobadas = true;
    if (privadaNueva || publica !== guardadas?.epaycoPublicKey) {
      const acceso = await entrarAEpayco({ publica, privada: privada! });
      if (acceso.estado === "rechazadas") {
        return NextResponse.json(
          { error: "ePayco no reconoce esa Public Key con esa Private Key. Cópialas de nuevo de tu panel, sin espacios. No se cambió nada.", code: "rechazadas" },
          { status: 400 }
        );
      }
      comprobadas = acceso.estado === "ok";
    }

    const data: Record<string, unknown> = { epaycoPublicKey: publica, epaycoPCustId: cliente, epaycoTest: test !== false };
    // Si no hay con qué cifrar esto lanza ANTES de escribir: nunca se guarda en claro ni se guarda la configuración a medias.
    if (pKeyNueva) data.epaycoPKey = encryptSecret(pKeyNueva);
    if (privadaNueva) data.epaycoPrivateKey = encryptSecret(privadaNueva);
    await db.user.update({ where: { id: userId }, data, select: { id: true } });
    return NextResponse.json({ ok: true, configured: true, comprobadas });
  } catch (e) {
    if (e instanceof SecretBoxError) {
      // El mensaje del error nunca lleva la llave; en el log solo va el motivo.
      console.error("[pagos config POST] no se pudo cifrar una llave de ePayco", { motivo: e.code });
      return NextResponse.json(
        { error: "No pudimos guardar la llave de forma segura: la clave de cifrado del servidor no está configurada o no es válida. Avisa a soporte." },
        { status: 500 }
      );
    }
    console.error("[pagos config POST]", e);
    return NextResponse.json({ error: "Error al guardar" }, { status: 500 });
  }
}
