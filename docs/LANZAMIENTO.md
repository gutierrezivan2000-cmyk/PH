# Lanzamiento: lo que solo puede hacer el dueño

Actualizado el 24 de diciembre de 2026. La aplicación está lista para vender; esto depende de cuentas a las que el código no llega.

## 1. Bloquea las ventas

1. **Dominio.** `management.sophiagrouph.com` todavía apunta al parking del proveedor del dominio y muestra «Esta conexión no es privada».
   En el panel de DNS: borra los registros **A** de `management` y crea un **CNAME** `management` → `a65182470c7f70f6.vercel-dns-017.com`
   (o un **A** → `76.76.21.21`). Vercel emite el certificado solo, en minutos. Mientras tanto la app responde en `ph-lake.vercel.app`, pero
   los enlaces de los correos y la entrada con Google usan el dominio propio.
2. **ePayco en producción** (Vercel → Settings → Environment Variables → Production): `EPAYCO_PUBLIC_KEY`, `EPAYCO_PRIVATE_KEY`,
   `EPAYCO_P_CUST_ID`, `EPAYCO_P_KEY` reales y **`EPAYCO_TEST` distinto de `true`**. Con `EPAYCO_TEST=true` nadie queda activado: los pagos
   de prueba no abren un plan. Después haz **una compra real** del plan Pro con otra cuenta y comprueba que quede activo.
3. **Datos de la empresa** en `src/lib/legal/empresa.ts`: razón social, NIT y domicilio. La Ley 1480 y la Ley 1581 exigen identificar a
   quien vende y a quien trata los datos. Al llenarlos aparecen solos en el pie de la página y en los documentos legales.

## 2. Conviene antes de la primera campaña

- `NEXT_PUBLIC_WHATSAPP_SUPPORT_URL` (por ejemplo `https://wa.me/57…`): sin ella la página ofrece el correo de soporte.
- `NEXT_PUBLIC_APP_URL=https://management.sophiagrouph.com`.
- Que `DEMO_MODE` y `NEXT_PUBLIC_DEMO_MODE` no estén en `true` en Production, y que **`OPEN_TESTING` no exista** (o no valga `true`).
- Que un abogado lea las guías de Themis (Asistente IA → Themis → «Lo que ya sabe»). La Ley 675 y el art. 382 del CGP se cotejaron con el
  texto oficial; las demás normas, con búsquedas y varias fuentes.

## 3. Qué cambió para quienes ya tenían cuenta

- Cuentas anteriores al 15 de julio de 2026: siguen con acceso sin restricciones (beta).
- Cuentas de la fase abierta: reciben 7 días de prueba desde su próximo ingreso y se les pide aceptar los Términos nuevos.

## 4. Cifras que caducan

`src/lib/agentes/entrenamiento/comun.ts` trae el interés bancario corriente (cambia **cada mes**), el salario mínimo, la UVT y la
inflación. Los agentes avisan si una cifra ya venció, pero hay que actualizarla a comienzos de mes y en enero.

## Volver atrás

- Un módulo: `"piloto"` en `MODO_DE_MODULO`. Un agente: moverlo a `COMING_SOON_AGENT_IDS`. El cobro: `OPEN_TESTING=true` en Vercel.
- Todo: en Vercel, promover el despliegue anterior. Los cambios de base de datos son solo columnas nuevas y no estorban a la versión previa.
