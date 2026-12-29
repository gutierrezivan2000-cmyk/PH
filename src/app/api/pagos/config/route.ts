export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { requireCartera } from "@/lib/cartera-server";
import { leerPKey, leerPKeyYMigrar } from "@/lib/epayco-llaves";
import { encryptSecret, SecretBoxError } from "@/lib/secret-box";

const IS_DEMO = process.env.DEMO_MODE === "true";

/**
 * Read the admin's ePayco config. La P_KEY NUNCA sale de aquí, ni completa ni en fragmentos (antes se devolvían los últimos 4
 * caracteres): solo se informa si hay una guardada (`pKeyConfigured`) y si ya no se puede leer (`pKeyIlegible`).
 */
export async function GET() {
  if (IS_DEMO) {
    return NextResponse.json({ configured: false, publicKey: "", pCustId: "", pKeyConfigured: false, pKeyIlegible: false, test: true });
  }

  const r = await requireCartera();
  if ("error" in r) return r.error;
  const { userId } = r;

  try {
    const { db } = await import("@/lib/db");
    const u = await db.user.findUnique({
      where: { id: userId },
      select: { epaycoPublicKey: true, epaycoPCustId: true, epaycoPKey: true, epaycoTest: true },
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
      test: u?.epaycoTest ?? true,
    });
  } catch (e) {
    console.error("[pagos config GET]", e);
    return NextResponse.json({ error: "Error al cargar la configuración" }, { status: 500 });
  }
}

/**
 * Save the admin's ePayco config. An empty pKey keeps the stored one. La P_KEY se guarda siempre cifrada.
 *
 * Solo se guarda completa: con un dato de menos los residentes no pueden pagar aunque la pantalla diga que sí, y un formulario que
 * llegó en blanco no puede borrar las llaves que ya funcionaban. Para dejar de cobrar en línea está `desconectar: true`.
 */
export async function POST(req: NextRequest) {
  if (IS_DEMO) return NextResponse.json({ ok: true, demo: true });

  const r = await requireCartera();
  if ("error" in r) return r.error;
  const { userId } = r;

  const body = await req.json().catch(() => ({}));
  const { publicKey, pCustId, pKey, test, desconectar } = body as {
    desconectar?: boolean;
    publicKey?: string;
    pCustId?: string;
    pKey?: string;
    test?: boolean;
  };

  try {
    const { db } = await import("@/lib/db");
    if (desconectar === true) {
      // Solo la llave pública: sin ella no se abre ningún pago nuevo. Las otras dos se conservan para poder abonar los que ya están en
      // camino (un efectivo que se paga mañana).
      await db.user.update({ where: { id: userId }, data: { epaycoPublicKey: null }, select: { id: true } });
      return NextResponse.json({ ok: true, configured: false });
    }

    const publica = typeof publicKey === "string" ? publicKey.trim().slice(0, 200) : "";
    const cliente = typeof pCustId === "string" || typeof pCustId === "number" ? String(pCustId).trim().slice(0, 100) : "";
    // Only overwrite the secret when a real new value (not the mask) is sent.
    const llaveNueva = typeof pKey === "string" && Boolean(pKey.trim()) && !pKey.includes("•");
    const faltan = [!publica && "la Public Key", !cliente && "el P_CUST_ID_CLIENTE"].filter((x): x is string => Boolean(x));
    if (!llaveNueva) {
      const guardada = await db.user.findUnique({ where: { id: userId }, select: { epaycoPKey: true } });
      if (leerPKey(guardada?.epaycoPKey, "pagos config POST").estado !== "ok") faltan.push("la P_KEY");
    }
    if (faltan.length > 0) {
      const lista = faltan.length > 1 ? `${faltan.slice(0, -1).join(", ")} y ${faltan[faltan.length - 1]}` : faltan[0];
      return NextResponse.json(
        {
          error: `${faltan.length > 1 ? "Faltan" : "Falta"} ${lista}. No se cambió nada. Las llaves están en tu panel de ePayco, en Configuración › Llaves.`,
          code: "incompleta",
        },
        { status: 400 }
      );
    }

    const data: Record<string, unknown> = { epaycoPublicKey: publica, epaycoPCustId: cliente, epaycoTest: test !== false };
    if (llaveNueva) {
      // Si no hay con qué cifrar esto lanza ANTES de escribir: nunca se guarda en claro ni se guarda la configuración a medias.
      data.epaycoPKey = encryptSecret(pKey.trim().slice(0, 200));
    }
    await db.user.update({ where: { id: userId }, data, select: { id: true } });
    return NextResponse.json({ ok: true, configured: true });
  } catch (e) {
    if (e instanceof SecretBoxError) {
      // El mensaje del error nunca lleva la llave; en el log solo va el motivo.
      console.error("[pagos config POST] no se pudo cifrar la P_KEY", { motivo: e.code });
      return NextResponse.json(
        { error: "No pudimos guardar la llave de forma segura: la clave de cifrado del servidor no está configurada o no es válida. Avisa a soporte." },
        { status: 500 }
      );
    }
    console.error("[pagos config POST]", e);
    return NextResponse.json({ error: "Error al guardar" }, { status: 500 });
  }
}
