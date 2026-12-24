export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { MODULOS_PAUSADOS } from "@/lib/feature-flags";
import { modulosDeLaCuenta, modulosVisiblesDe } from "@/lib/modulos-acceso";

/**
 * Para el menú y las pantallas: `modulos` = los que ya se lanzaron para esta cuenta; `planSuperior` = de esos, los que su plan no
 * cubre (se muestran con la marca «Business» y su pantalla explica cómo activarlos). No son «Próximamente»: ya existen.
 */
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const u = { id: session.user.id, email: session.user.email, role: session.user.role };
  const [modulos, conPlan] = await Promise.all([modulosVisiblesDe(u), modulosDeLaCuenta(u)]);
  return NextResponse.json({ modulos, planSuperior: MODULOS_PAUSADOS.filter((k) => modulos[k] && !conPlan[k]) });
}
