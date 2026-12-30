# Lanzamiento: lo que solo puede hacer el dueño

Actualizado el 24 de diciembre de 2026. La aplicación está lista para vender; esto depende de cuentas a las que el código no llega.

## 1. Bloquea las ventas

1. ~~**Dominio.**~~ Resuelto el 28 de diciembre de 2026: en Hostinger, `management` es un CNAME a `a65182470c7f70f6.vercel-dns-017.com`.
   El certificado se renueva solo. Si algún día vuelve a salir «conexión no privada», revisa que ese registro siga así.
2. **ePayco en producción.** En su panel: Configuración → Personalizaciones → Llaves secretas. En Vercel → Settings → Environment
   Variables → Production: `EPAYCO_PUBLIC_KEY`, `EPAYCO_PRIVATE_KEY`, `EPAYCO_P_CUST_ID`, `EPAYCO_P_KEY` y **`EPAYCO_TEST` = `false`**
   (con `true` los pagos de prueba no abren un plan). Después de volver a desplegar:
   - Entra con la cuenta admin y abre `/api/health?deep=1`: en `payments` debe decir «ePayco acepta las llaves».
   - Haz **una compra real** del plan Pro con otra cuenta, y otra por PSE, y comprueba que el plan quede activo.
   - La ventana de pago es la nueva de ePayco (Smart Checkout). Si no puede crear la sesión se abre la anterior y queda en los registros
     de Vercel: busca «se abre la ventana de pago anterior». Con dos semanas sin ese aviso se puede quitar el respaldo.
3. **Datos de la empresa** en `src/lib/legal/empresa.ts`: razón social, NIT y domicilio. La Ley 1480 y la Ley 1581 exigen identificar a
   quien vende y a quien trata los datos. Al llenarlos aparecen solos en el pie de la página y en los documentos legales.

## 2. Conviene antes de la primera campaña

- `NEXT_PUBLIC_WHATSAPP_SUPPORT_URL` (por ejemplo `https://wa.me/57…`): sin ella la página ofrece el correo de soporte.
- `NEXT_PUBLIC_APP_URL=https://management.sophiagrouph.com`.
- Que `DEMO_MODE` y `NEXT_PUBLIC_DEMO_MODE` no estén en `true` en Production, y que **`OPEN_TESTING` no exista** (o no valga `true`).
- Que un abogado lea las guías de Themis (Agentes → Themis → «Lo que ya sabe»). La Ley 675 y el art. 382 del CGP se cotejaron con el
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
