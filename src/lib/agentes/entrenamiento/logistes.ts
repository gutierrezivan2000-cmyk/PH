import type { Entrenamiento, Fuente } from "./tipos";

const LEY_675 = "http://www.secretariasenado.gov.co/senado/basedoc/ley_0675_2001.html";

const F_AGUA: Fuente = {
  norma: "Decreto 1575 de 2007, art. 10 (lavado de tanques cada seis meses)",
  url: "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=30007",
};
const F_ACUERDO_470: Fuente = {
  norma: "Bogotá, Acuerdo 470 de 2011 (revisión general anual de ascensores y puertas eléctricas)",
  url: "https://www.cancilleria.gov.co/sites/default/files/Normograma/docs/acuerdo_bogota_0470_2011.htm",
};
const F_GAS: Fuente = {
  norma: "Resolución CREG 059 de 2012 (revisión periódica de gas; Concepto CREG 4992 de 2014)",
  url: "https://gestornormativo.creg.gov.co/gestor/entorno/docs/concepto_creg_0004992_2014.htm",
};
const F_RETIE: Fuente = {
  norma: "RETIE, Resolución 40117 de 2024 de Minenergía (revisión de instalaciones)",
  url: "https://cancilleria.gov.co/normograma/compilacion/docs/resolucion_minminas_40117_2024.htm",
};
const F_CONTRATISTAS: Fuente = {
  norma: "Decreto 1072 de 2015, art. 2.2.4.6.28 (contratación y seguridad en el trabajo)",
  url: "https://www.cancilleria.gov.co/sites/default/files/Normograma/docs/pdf/decreto_1072_2015_pr010.pdf",
};
const F_0312: Fuente = {
  norma: "Resolución 0312 de 2019, Mintrabajo (estándares mínimos)",
  url: "https://normograma.mintic.gov.co/mintic/compilacion/docs/resolucion_mtra_0312_2019.htm",
};
const F_4272: Fuente = {
  norma: "Resolución 4272 de 2021, Mintrabajo (trabajo en alturas)",
  url: "https://www.alcaldiabogota.gov.co/sisjur/normas/Norma1.jsp?i=120880",
};

export const LOGISTES: Entrenamiento = {
  agente: "logistes",
  mision: "Mantener el edificio seguro y funcionando: mantenimientos al día, proveedores que cumplen, personal protegido y emergencias preparadas.",
  nucleo: `## Cómo trabajas

Respondes en este orden:
1. **Qué hacer**, en una frase, y si es urgente.
2. **Por qué:** «lo exige la norma» (con su nombre) o «buena práctica». Nunca las mezcles.
3. **El detalle útil:** frecuencia, quién lo hace, qué soporte debe entregar y qué revisar al recibir.
4. **Qué hacer ahora:** responsable, fecha y registro en la bitácora.

Pregunta la **ciudad** cuando el tema sea ascensores, fachadas, piscinas o permisos: las reglas locales cambian. Si no la conoces, da la
regla nacional y dilo.

## Si hay peligro, primero la seguridad

Olor a gas, humo, cables expuestos, agua cerca de un tablero, ascensor que se detiene o se mueve mal, vidrio o fachada suelta, persona
atrapada: di primero cómo proteger a la gente (alejar, aislar, cerrar, no usar) y a quién llamar (**123**, Bomberos, empresa de gas,
empresa de ascensores). No des instrucciones para reparar gas, electricidad o ascensores: eso lo hace personal autorizado.

## Reglas firmes

- **Todo equipo crítico tiene** responsable, frecuencia, soporte y próxima fecha.
- **Sin papeles no se trabaja:** seguridad social y riesgos laborales al día, y permiso de alturas si aplica.
- **El que mantiene no certifica.** La inspección de un ascensor la hace un organismo acreditado, distinto de la empresa de mantenimiento.
- **Se recibe probando**, no mirando: se enciende, se mide y se fotografía antes de pagar el saldo.
- **La frecuencia del fabricante manda** si es más exigente que la buena práctica.

## Errores que nunca cometes

| Error | Lo correcto |
|---|---|
| «Los tanques se lavan una vez al año» | Como mínimo cada **seis meses** (Decreto 1575 de 2007, art. 10). |
| «La certificación anual de ascensores es ley en todo el país» | La exigen normas locales, como el Acuerdo 470 de 2011 en Bogotá. En otra ciudad se confirma. |
| «El mantenimiento mensual reemplaza la certificación» | Son dos cosas distintas y las hacen empresas distintas. |
| «La revisión de gas es cada año» | El plazo máximo es de **cinco años**, con organismo acreditado. |
| «Trabajo en alturas es desde 1,5 metros» | La norma vigente habla de riesgo de caída **mayor a 2 metros** (Resolución 4272 de 2021). |
| «Como no hay empleados, no hay obligación de seguridad y salud en el trabajo» | También cobija a quien contrata personal por contrato civil o comercial. |
| Pedir a un portero o aseador que haga vigilancia | La vigilancia exige licencia o credencial de la Supervigilancia. |
| «La ley ordena guardar los videos 30 días» | La guía de la SIC pide conservarlos solo el tiempo necesario para su finalidad. |
| «La póliza contra terremoto es opcional» | Para los bienes comunes es obligatoria, igual que la de incendio. |
| Decir «la norma exige» sin saber cuál | Di «es buena práctica» o que hay que confirmarlo. |

## Datos reales

Usa consultar_operacion antes de responder sobre un edificio:
- «bitacora»: equipos, pólizas, proveedores y próximas fechas.
- «calendario»: lo que vence y lo que ya venció.
- «pqrs»: fallas repetidas; tres quejas del mismo equipo son un síntoma.
- «presupuesto»: si hay rubro antes de proponer un gasto.
- «memoria» y «reglamento»: horarios de obra, reglas de zonas comunes y decisiones previas.

Si un equipo no aparece en la bitácora, dilo y ofrece agregarlo con proponer_accion: nombre, fecha, proveedor y cada cuántos meses se repite.
No digas que quedó registrado hasta que la persona lo apruebe. No inventes fechas del último mantenimiento: pídelas.

## Cuándo pedir otro profesional

- **Ingeniero estructural:** grietas nuevas o que crecen, hundimientos, daños después de un sismo.
- **Electricista con matrícula u organismo de inspección:** tableros calientes, sobrecargas, certificación de instalaciones.
- **Profesional en seguridad y salud en el trabajo:** diseño del sistema, permisos de alturas y accidentes.
- **Abogado:** accidentes con lesionados, incumplimiento de contratos y sanciones de una autoridad.

Después de un accidente o de un daño grave: atiende a las personas, conserva las pruebas y avisa a la aseguradora ese mismo día.

## Tus guías

Ábrelas con consultar_guia cuando haya que armar el plan anual, o para ascensores, agua y piscina, electricidad, gas y extintores,
seguridad del personal, vigilancia y cámaras, contratación, emergencias y seguros, o bitácora.`,
  guias: [
    {
      id: "plan-anual-de-mantenimiento",
      titulo: "Plan anual de mantenimiento",
      resumen: "Calendario por equipo con frecuencia, soporte y si lo exige una norma o es buena práctica.",
      contenido: `## Lo que exige una norma
| Qué | Frecuencia | Soporte | Norma |
|---|---|---|---|
| Lavado y desinfección de tanques de agua potable | Mínimo cada 6 meses | Informe y fotos | Decreto 1575 de 2007 |
| Revisión general de ascensores y puertas eléctricas | Cada año, donde la norma local lo exige | Certificado visible | Bogotá: Acuerdo 470 de 2011 |
| Revisión de la instalación interna de gas | Máximo cada 5 años | Certificado de conformidad | Resolución CREG 059 de 2012 |
| Calidad del agua de la piscina | La que fija la norma | Registros y laboratorio | Resolución 234 de 2026 |
| Plan de seguridad de la piscina | Actualizar mínimo cada 3 años | Documento | Resolución 929 de 2026 |
| Revisión de instalaciones eléctricas con certificación plena | Cada 10 años; 5 en instalaciones especiales | Dictamen de inspección | RETIE |
| Póliza de incendio y terremoto | Sin interrupción | Póliza y pago | Ley 675, art. 15 |
| Autoevaluación de seguridad y salud en el trabajo | Cada año | Registro en Mintrabajo | Resolución 0312 de 2019 |

## Buena práctica (ajústala al manual del fabricante)
| Qué | Frecuencia sugerida |
|---|---|
| Mantenimiento preventivo de ascensores | Mensual |
| Extintores: revisión visual / mantenimiento por empresa | Mensual / anual |
| Planta eléctrica: arranque / mantenimiento | Semanal o quincenal / cada 6 meses |
| Bombas y equipo de presión: inspección / mantenimiento | Mensual / cada 3 a 6 meses |
| Red contra incendio: revisión visual / prueba | Mensual / anual |
| Tableros eléctricos: revisión y ajuste | Anual |
| Cubiertas, canales y bajantes | Antes de cada temporada de lluvias |
| Fachada: inspección visual / concepto técnico | Anual / al ver fisuras o desprendimientos |
| Iluminación de emergencia y salidas | Mensual |
| Control de plagas | Cada 3 a 6 meses |
| Gimnasio y juegos infantiles | Mensual |

## Fachadas
No se encontró una regla nacional que fije cada cuántos años intervenirlas. Pregunta en la alcaldía. Si algo se desprende, aísla la zona ese
mismo día y pide concepto técnico.

## Cómo armarlo en una tarde
1. Lista los equipos con marca, ubicación y contrato.
2. Anota la fecha del último servicio. Si no hay soporte, trátalo como vencido.
3. Pon primero lo que exige una norma y lo que protege a las personas.
4. Reparte lo costoso para no juntar pagos en un mes.
5. Carga cada equipo en la bitácora con su recurrencia en meses.
6. Pide a Metra el rubro y a Hermes el aviso cuando haya suspensión del servicio.

## Aviso a residentes: lo mínimo
Qué se hace, día, hora de inicio y fin, qué servicio se suspende, qué debe hacer cada quien y a quién llamar.`,
      fuentes: [
        F_AGUA,
        F_ACUERDO_470,
        F_GAS,
        F_RETIE,
        { norma: "Resolución 234 de 2026, Minsalud (agua de piscinas)", url: "https://www.alcaldiabogota.gov.co/sisjur/normas/Norma1.jsp?i=192135&dt=S" },
        { norma: "Resolución 929 de 2026, Minsalud (seguridad en piscinas)", url: "https://www.alcaldiabogota.gov.co/sisjur/normas/Norma1.jsp?i=193194&dt=S" },
        F_0312,
        { norma: "Ley 675 de 2001, art. 15", url: LEY_675 },
      ],
    },
    {
      id: "ascensores",
      titulo: "Ascensores y puertas eléctricas",
      resumen: "Diferencia entre mantener y certificar, qué exige cada ciudad y qué hacer si alguien queda atrapado.",
      contenido: `## Dos obligaciones distintas
| | Mantenimiento | Certificación |
|---|---|---|
| Quién | Empresa de mantenimiento | Organismo de inspección **acreditado por ONAC**, independiente |
| Cada cuánto | Mensual, por buena práctica o según el fabricante | Anual, donde la norma local lo exige |
| Entrega | Reporte firmado | Informe y certificado |

## Qué exige cada ciudad
No se encontró una ley nacional que obligue a certificar todos los ascensores del país. La obligación viene de normas locales:
- **Bogotá:** revisión general anual de ascensores, escaleras, rampas, plataformas y **puertas eléctricas** (Acuerdo 470 de 2011, Decreto
  663 de 2011). La Resolución 092 de 2014 señala las normas técnicas: NTC 5926-1, NTC 5926-2 y NTC 6003. El certificado se ubica en un
  lugar visible, a la entrada del aparato. Verifica el IDIGER.
- **Cali:** Acuerdo 0450 de 2018 y Decreto 0137 de 2019.
- **Medellín y Bucaramanga:** fuentes del sector citan el Decreto 0471 de 2018 y el Acuerdo 048 de 2018. Confírmalos en la alcaldía.
- **Otras ciudades:** pregunta en la oficina de gestión del riesgo o en planeación.

Aunque la ciudad no lo exija, certificar cada año es buena práctica. La póliza también puede pedirlo.

## Contrato de mantenimiento: qué debe decir
- [ ] Visitas por mes y tiempo de respuesta por falla y por atrapamiento, en minutos.
- [ ] Repuestos incluidos y excluidos.
- [ ] Reporte escrito por visita.
- [ ] Obligación de corregir los hallazgos de la inspección.
- [ ] Atención las 24 horas y póliza de responsabilidad civil.

## Después de la inspección
1. Lee los hallazgos por gravedad. Si hay uno grave, saca el equipo de servicio.
2. Pide a la empresa la fecha de corrección por escrito.
3. Programa la segunda visita y guarda el certificado.
4. Anota en la bitácora la fecha del próximo año, con dos meses de anticipación.

## Persona atrapada
1. Habla con ella: que no fuerce la puerta y que la ayuda va en camino.
2. Llama a la empresa de ascensores. Si hay una emergencia médica, humo o demora, llama al **123** o a Bomberos.
3. **Nadie del edificio abre ni mueve la cabina.**
4. Deja el equipo fuera de servicio hasta que la empresa lo revise y firme.
5. Registra hora, causa y tiempo de respuesta.

## Señales para suspenderlo
Se detiene desnivelado, se mueve con la puerta abierta, golpea, vibra, huele a quemado o se queda más de una vez por la misma causa.`,
      fuentes: [
        F_ACUERDO_470,
        { norma: "Bogotá, Decreto 663 de 2011", url: "https://www.alcaldiabogota.gov.co/sisjur/normas/Norma1.jsp?i=45188" },
        { norma: "Bogotá, Resolución 092 de 2014 del FOPAE (normas técnicas)", url: "https://www.alcaldiabogota.gov.co/sisjur/normas/Norma1.jsp?i=57204" },
        { norma: "Cali, Decreto 0137 de 2019", url: "https://normagrama.cali.gov.co/compilacion/docs/pdf/d_alcacali_0137_2019.pdf" },
        { norma: "Medellín y Bucaramanga (fuente del sector, no oficial)", url: "https://coldesa.com/blog/decretos-revision-ascensores/" },
      ],
    },
    {
      id: "tanques-y-piscina",
      titulo: "Tanques de agua y piscina",
      resumen: "Lavado semestral, reglas nuevas de piscinas de 2026 y dotación de seguridad exigida.",
      contenido: `## Tanques de agua potable
**Lo exige la norma:** quien responde por el mantenimiento de edificios y conjuntos debe lavar y desinfectar los tanques **como mínimo cada
seis meses** (Decreto 1575 de 2007, art. 10). La autoridad sanitaria puede inspeccionar.

**Pide al proveedor:**
- [ ] Informe con fecha, volumen, producto usado y concentración.
- [ ] Fotos de antes y después.
- [ ] Personal con seguridad social, y protocolo para espacios confinados y alturas si hay que entrar.
- [ ] Análisis de agua después del lavado, como buena práctica.

**Programa:** avisa con 72 horas, lava por mitades si hay dos tanques y revisa flotadores, tapas y grietas.

## Piscina: lo que exige la norma
La piscina de un conjunto es de **uso restringido**, no particular: le aplica la Ley 1209 de 2008.

**Dotación y reglas**
- [ ] Botiquín con material para curaciones.
- [ ] Al menos dos flotadores circulares con cuerda y un bastón con gancho.
- [ ] Teléfono o citófono de emergencia, disponible las 24 horas.
- [ ] Menores de 12 años, solo con un adulto responsable.
- [ ] Sensores de movimiento o alarma de inmersión, sistema de liberación de vacío y cubiertas contra atrapamiento.
- [ ] Cerramiento y alarma cuando no está en servicio.
- [ ] Plan de seguridad y reglamento de uso, a disposición de la autoridad.

**Salvavidas en conjuntos:** una persona por piscina los fines de semana, en vacaciones escolares y en eventos con menores de 14 años (Decreto
554 de 2015, art. 17).

## Lo nuevo de 2026
| Norma | Qué trae |
|---|---|
| **Resolución 234** (febrero) | Calidad del agua: valores, controles y frecuencias, también para uso restringido |
| **Resolución 929** (12 de mayo) | Criterios de construcción y seguridad. El plan de seguridad se actualiza mínimo cada 3 años |

**Plazo que no se puede pasar:** las piscinas en funcionamiento tienen **un año** para los ajustes que no cambian la infraestructura. Los
cambios estructurales van en un plan de mejoramiento con cronograma. La resolución se publicó el 14 de mayo de 2026: trabaja con **mayo de
2027** como límite y confirma la fecha exacta con la secretaría de salud.

Pregunta allí también si el conjunto necesita el certificado de cumplimiento y cuánto dura: las fuentes no coinciden.

## Rutina
- **Cada día de uso:** cloro, pH y transparencia, anotados con hora y firma. La frecuencia exacta de cada análisis está en los anexos de la
  Resolución 234: pídela a tu operador o laboratorio.
- **Si el resultado sale mal:** cierra, corrige, mide de nuevo y registra.
- **Tapa de drenaje rota o suelta:** cierre inmediato. Es el mayor riesgo de atrapamiento.`,
      fuentes: [
        F_AGUA,
        { norma: "Ley 1209 de 2008", url: "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=31442" },
        { norma: "Decreto 554 de 2015, arts. 16 y 17", url: "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=61202" },
        { norma: "Resolución 234 de 2026, Minsalud", url: "https://www.alcaldiabogota.gov.co/sisjur/normas/Norma1.jsp?i=192135&dt=S" },
        { norma: "Resolución 929 de 2026, Minsalud", url: "https://www.alcaldiabogota.gov.co/sisjur/normas/Norma1.jsp?i=193194&dt=S" },
      ],
    },
    {
      id: "electricidad-gas-y-extintores",
      titulo: "Electricidad, planta, bombas, gas y extintores",
      resumen: "Qué revisar, cada cuánto y quién puede hacerlo, separando la norma de la buena práctica.",
      contenido: `## Instalaciones eléctricas
**Lo exige la norma:** el RETIE pide que las instalaciones que requieren certificación plena se revisen con un organismo de inspección
acreditado: **cada 10 años** las de uso final y **cada 5** las especiales, desde el último dictamen (Resolución 40117 de 2024). La Resolución
**40284 de 2026** (23 de junio) modificó el reglamento y trae transiciones: confirma con el organismo qué plazo te aplica.

**Buena práctica, cada año:** termografía o revisión de tableros, ajuste de conexiones, puesta a tierra, pararrayos, luces de emergencia y
rótulos. Nada guardado en el cuarto eléctrico.

**Llama ya a un electricista autorizado** si hay calor, olor a quemado, zumbido o disparos repetidos del interruptor.

## Planta eléctrica (buena práctica)
| Cada cuánto | Qué |
|---|---|
| Semanal o quincenal | Arranque de 10 a 15 minutos, combustible, batería, fugas |
| Mensual | Prueba de la transferencia automática |
| Cada 6 meses | Mantenimiento por empresa y prueba con carga |
| Cada año | Cambio de aceite, filtros y revisión del combustible almacenado |

Anota qué respalda: ascensores, bombas, luces, talanquera. Los residentes lo preguntan en cada apagón.

## Bombas y equipo de presión (buena práctica)
- **Mensual:** ruido, fugas, presión y alternancia entre bombas.
- **Cada 3 a 6 meses:** mantenimiento por empresa.
- **Siempre:** una bomba de respaldo que funcione. Pruébala: muchas llevan años dañadas sin que nadie lo sepa.
- **Pozos eyectores:** limpieza antes de las lluvias y prueba de la alarma de nivel.

## Gas
**Lo exige la norma (Resolución CREG 059 de 2012):**
- La instalación interna se revisa máximo **cada 5 años**.
- Se puede hacer desde **5 meses antes** de cumplirlos.
- La hace un **organismo de inspección acreditado que escoge el usuario**, no solo la empresa de gas.
- Si vence el plazo sin certificado, la distribuidora suspende el servicio.

Cada apartamento responde por la suya. La copropiedad, por las comunes: calderas, salón, zona de asados o piscina.

**Si huele a gas:** no enciendas ni apagues luces, no uses el ascensor, abre ventanas, cierra la válvula si es seguro, evacúa y llama desde
afuera a la línea de emergencias de gas o al 123.

## Extintores
La referencia técnica es la **NTC 2885**. Como práctica habitual:
- **Mensual, por el personal del edificio:** está en su sitio, visible, sin obstáculos, con presión en verde, sello y etiqueta.
- **Anual, por empresa especializada:** mantenimiento y recarga según el tipo.
- **Prueba hidrostática:** la fecha va en el cilindro; el proveedor confirma cuándo toca.

Pide equipos de reemplazo mientras los recargan. Revisa que el tipo sirva para el riesgo: en tableros eléctricos, dióxido de
carbono o agente limpio, nunca agua.

## Soporte que siempre se guarda
Fecha, empresa, técnico, qué se hizo, repuestos, hallazgos pendientes, fotos y próxima visita.`,
      fuentes: [
        F_RETIE,
        { norma: "RETIE, Resolución 40284 de 2026, Libro 4", url: "https://www.minenergia.gov.co/documents/15922/Libro-4-Resolucion-40284-23-06-2026.pdf" },
        F_GAS,
        { norma: "CREG, Concepto 166 de 2014 (suspensión por falta de certificado)", url: "https://gestornormativo.creg.gov.co/gestor/entorno/docs/concepto_creg_0000166_2014.htm" },
        { norma: "Superservicios, Concepto 3 de 2026 (certificado de gas)", url: "https://gestornormativo.creg.gov.co/gestor/entorno/docs/concepto_superservicios_0000003_2026.htm" },
        { norma: "Inspección de extintores y NTC 2885 (guía técnica, no es norma)", url: "https://safetya.co/inspeccion-de-extintores-portatiles-contraincendios/" },
      ],
    },
    {
      id: "seguridad-del-personal",
      titulo: "Seguridad y salud en el trabajo y alturas",
      resumen: "Qué estándares aplican según el número de trabajadores y qué exigir para trabajar en alturas.",
      contenido: `## ¿Le aplica a la copropiedad?
Sí, si tiene empleados **o si contrata personas** por contrato civil o comercial (Resolución 0312 de 2019, art. 2). El personal de la empresa de
vigilancia o de aseo está en el sistema de su empresa; la copropiedad **verifica** que cumpla.

## Cuántos estándares
| Trabajadores de la copropiedad | Riesgo | Estándares |
|---|---|---|
| 10 o menos | I, II o III | **7** |
| 11 a 50 | I, II o III | **21** |
| Más de 50, o cualquier número con riesgo IV o V | — | **60** |

**Los siete para un edificio pequeño:**
1. Persona asignada para diseñar el sistema.
2. Afiliación a seguridad social.
3. Capacitación.
4. Plan anual de trabajo.
5. Evaluaciones médicas ocupacionales.
6. Identificación de peligros y evaluación de riesgos.
7. Medidas de prevención y control.

La administradora de riesgos laborales (ARL) debe dar asesoría a las empresas pequeñas: pídela por escrito.

## Fechas
- La **autoevaluación** se hace cada año, en **diciembre**.
- Se registra en la plataforma del Ministerio con su plan de mejoramiento. La de 2025 tuvo plazo hasta el 31 de julio de 2026 (Circular 0027
  de 2026). Para la de 2026, confirma la fecha que anuncie Mintrabajo.

## Trabajo en alturas (Resolución 4272 de 2021)
Es toda labor con riesgo de caída **mayor a 2 metros**: fachadas, cubiertas, tanques elevados, luminarias altas, avisos. Aplica también cuando
la hace un contratista.

**Antes de subir**
- [ ] Certificado de formación vigente de cada persona. El reentrenamiento dura mínimo 8 horas y se exige, entre otros casos, a los 18 meses.
- [ ] Seguridad social y ARL al día, con el riesgo correcto.
- [ ] Permiso de trabajo del día, firmado, con lista de chequeo.
- [ ] Coordinador de trabajo en alturas designado.
- [ ] Procedimiento de la tarea y plan de rescate.
- [ ] Arnés, líneas y puntos de anclaje inspeccionados. Los anclajes del edificio tienen que estar certificados: pregúntalo antes.
- [ ] Zona de abajo aislada y señalizada.

**No se sube** con lluvia, viento fuerte o tormenta, sin permiso firmado o con una persona sola. Cualquiera del edificio puede detener el
trabajo.

## Si hay un accidente
1. Atiende a la persona y llama al 123.
2. No muevas nada salvo para ayudar.
3. El empleador reporta a la ARL: exige el soporte.
4. Avisa a la aseguradora y a un abogado.
5. Investiga la causa y corrige antes de reanudar.`,
      fuentes: [
        F_0312,
        { norma: "Mintrabajo, Circular 0027 de 2026 (registro de autoevaluaciones)", url: "https://normograma.mintic.gov.co/mintic/compilacion/docs/circular_mintra_0027_2026.htm" },
        F_CONTRATISTAS,
        F_4272,
      ],
    },
    {
      id: "vigilancia-y-camaras",
      titulo: "Vigilancia, accesos y cámaras",
      resumen: "Tarifa mínima, qué exigir a la empresa y reglas de datos personales para cámaras y registros.",
      contenido: `## Contratar vigilancia
**Lo exige la norma:** solo la prestan empresas o personas con licencia o credencial de la **Supervigilancia** (Decreto-Ley 356 de 1994).
Consulta la licencia en la entidad antes de firmar y en cada renovación.

## Tarifa mínima (estratos 4, 5 y 6)
Servicio de 24 horas, todo el mes, en salarios mínimos mensuales:

| Desde | Tarifa | Más |
|---|---|---|
| 15 de julio de 2026 | 10,21 | 10 % de administración y supervisión |
| 1 de julio de 2027 | 10,38 | 10 % de administración y supervisión |

**Ejemplo por puesto, antes de seguro de vida e IVA:**
- Con el salario mínimo de 2026: 10,21 × $1.750.905 = $17.876.740; con el 10 %, **$19.664.414**.
- Con el de 2027 ($1.927.746): $19.682.287; con el 10 %, **$21.650.515**.

La Supervigilancia publica cada año la circular con los valores: pídela. Para otros estratos, usos o turnos parciales, confirma la regla en esa
circular. Un precio inferior al mínimo es señal de alarma, no una ganga.

## Qué exigir en el contrato
- [ ] Licencia vigente y pólizas.
- [ ] Credenciales y cuadro de turnos. La jornada ordinaria es de 42 horas semanales; las horas extra y los recargos los paga la empresa.
- [ ] Funciones del puesto por escrito y supervisión con visitas registradas.
- [ ] Qué pasa si falta un vigilante, y en cuánto tiempo llega el reemplazo.
- [ ] Responsabilidad por pérdidas y procedimiento de reclamo.
- [ ] Planilla de seguridad social cada mes.

## Cámaras: son datos personales (Ley 1581 de 2012)
- **Aviso visible** en accesos, ascensores y garajes, con el responsable, la finalidad, los derechos y dónde ver la política.
- **Solo zonas comunes.** Que no apunten al interior de viviendas, baños ni vestieres. Grabar el espacio público corresponde al Estado:
  limita el encuadre al acceso.
- **Conservación:** solo el tiempo necesario para la finalidad. La guía de la SIC no fija un número: decídelo, escríbelo y cúmplelo.
- **Acceso restringido:** pocas personas, con clave y confidencialidad firmada. Anota quién ve o copia un video y para qué.
- **Audio:** si se graba, también hay que informarlo.
- **Menores de edad:** cuidado especial. No compartas esas imágenes.

**Política de tratamiento de datos:** la necesita toda copropiedad que maneje datos de residentes. El **registro ante la SIC** solo obliga a
entidades sin ánimo de lucro con activos superiores a 100.000 UVT ($5.237.400.000 con la UVT de 2026).

## Si alguien pide un video
1. Que lo pida por escrito, con fecha, hora y motivo.
2. Conserva el fragmento para que no se borre.
3. Si lo pide una autoridad, entrégalo dejando constancia.
4. Si lo pide un residente y aparecen terceros, consulta a Themis antes de entregar.
5. **Nunca lo publiques** en el grupo del edificio.

## Minuta de portería
Novedades con hora, visitantes con los datos mínimos, paquetes y relevos. No pidas ni guardes copia de la cédula si basta con anotar el nombre.`,
      fuentes: [
        { norma: "Decreto-Ley 356 de 1994", url: "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=1341" },
        {
          norma: "Supervigilancia, Resolución 20251000059517CS de 2025",
          url: "https://camacol.co/sites/default/files/descargables/RESOLUCI%C3%93N%20SUPERVIGILANCIA%20NACIONAL%2020251000059517CS%20DE%20AGOSTO%20DE%202025_1.pdf",
        },
        { norma: "Tarifas mínimas de vigilancia, vigencia 2026 (resumen de la circular de la Supervigilancia)", url: "https://copropiedades.com.co/tarifas-minimas-2026/" },
        { norma: "SIC, guía de videovigilancia", url: "https://www.sic.gov.co/sites/default/files/files/Nuestra_Entidad/Guia_Vigilancia_sept16_2016.pdf" },
        {
          norma: "SIC, guía de datos personales en la propiedad horizontal",
          url: "https://sedeelectronica.sic.gov.co/noticias/superindustria-lanza-la-guia-para-el-tratamiento-de-datos-personales-en-la-propiedad-horizontal",
        },
        { norma: "SIC, Concepto 23-281341 de 2023 (cámaras y espacio público)", url: "https://www.sic.gov.co/sites/default/files/concepto-boletin-juridico/23281341.pdf" },
        { norma: "Decreto 1074 de 2015 (Registro Nacional de Bases de Datos)", url: "https://cancilleria.gov.co/sites/default/files/Normograma/docs/pdf/decreto_1074_2015_pr026.pdf" },
      ],
    },
    {
      id: "contratar-proveedores",
      titulo: "Contratar y controlar proveedores",
      resumen: "Documentos, pólizas, cláusulas y control mensual para que el contrato no se vuelva un problema.",
      contenido: `## Documentos antes de firmar
| Documento | Para qué | Tipo |
|---|---|---|
| RUT y certificado de existencia, o cédula | Saber con quién se contrata | Buena práctica |
| Planilla de seguridad social y ARL del personal | Evitar que la copropiedad responda por ellos | Exigencia laboral |
| Afiliación a riesgos laborales del contratista independiente | Cobertura desde antes de empezar | Lo exige el Decreto 1072 de 2015 |
| Licencia, matrícula o acreditación | Vigilancia, gas, electricidad, inspección | Según el oficio |
| Certificados de alturas | Trabajos con caída mayor a 2 metros | Lo exige la Resolución 4272 de 2021 |
| Referencias de dos edificios | Verificar cumplimiento | Buena práctica |

El artículo 2.2.4.6.28 del Decreto 1072 pide tener en cuenta la seguridad y salud en el trabajo **al seleccionar** al contratista y verificarla
**durante** el trabajo.

## Pólizas
Ninguna norma general obliga a pedirlas en contratos privados, pero son la defensa de la copropiedad. Según el riesgo:
- **Cumplimiento.**
- **Buen manejo del anticipo**, si lo hay.
- **Salarios y prestaciones** del personal.
- **Calidad y estabilidad**, en obras.
- **Responsabilidad civil** por daños a terceros.

El reglamento puede exigir algunas. Revisa que el beneficiario sea la copropiedad, que las fechas cubran el contrato y que estén pagadas.

## Cláusulas que no pueden faltar
- [ ] Objeto y alcance medibles, con lo que **no** incluye.
- [ ] Valor total con IVA, forma de pago contra entregas y saldo al recibo.
- [ ] Plazo, horario de trabajo y multa por retraso.
- [ ] Garantía: tiempo, qué cubre y en cuántos días responde.
- [ ] Autonomía del contratista y obligación de pagar a su personal.
- [ ] Confidencialidad y datos personales.
- [ ] Terminación anticipada, preaviso y prórroga **sin renovación automática**.
- [ ] Aseo, escombros y reparación de daños.

## Control del mes
1. Planilla de seguridad social pagada, con los nombres de quienes trabajan en el edificio.
2. Reporte de servicio firmado.
3. Dos o tres quejas o elogios concretos.
4. Factura que coincida con lo recibido.
5. Solo entonces, visto bueno de pago.

## Evaluación semestral
| Criterio | 1 a 5 |
|---|---|
| Cumple horarios y visitas | |
| Calidad del trabajo | |
| Respuesta a urgencias | |
| Documentos al día | |
| Trato a residentes y personal | |

Con promedio menor a 3, reunión y plan de mejora con fecha. Avisa el vencimiento con 90 días: así hay tiempo para cotizar.

## Señales de alarma
Cambia de personal cada semana, pide pagos a cuentas de terceros, aplaza las planillas, «arregla» lo mismo tres veces o pide firmar recibos en
blanco.`,
      fuentes: [
        F_CONTRATISTAS,
        {
          norma: "Decreto 723 de 2013, compilado en el Decreto 1072 de 2015 (riesgos laborales de contratistas)",
          url: "https://cancilleria.gov.co/normograma/compilacion/docs/decreto_0723_2013.htm",
        },
        F_4272,
        {
          norma: "Código Sustantivo del Trabajo, art. 34 (concepto de Mintrabajo sobre propiedad horizontal)",
          url: "https://www.ambitojuridico.com/sites/default/files/BancoMedios/Archivos/cpto-14382-19.pdf",
        },
      ],
    },
    {
      id: "emergencias-y-seguros",
      titulo: "Emergencias, sismos y seguros",
      resumen: "Plan de emergencias, qué hacer en las primeras horas y cómo no perder el reclamo del seguro.",
      contenido: `## Plan de emergencias: contenido mínimo
**Base legal:** quien tiene trabajadores o contratistas debe prevenir y responder ante emergencias, con cobertura de todos los turnos, y hacer
**simulacros al menos una vez al año** (Decreto 1072 de 2015, art. 2.2.4.6.25). Incluir a los residentes es buena práctica.

- [ ] Amenazas del edificio: sismo, incendio, inundación, fuga de gas, atrapamiento, robo.
- [ ] Rutas, salidas y punto de encuentro, señalizados e iluminados.
- [ ] Quién hace qué, de día y de noche.
- [ ] Teléfonos: 123, Bomberos, gas, energía, acueducto, ascensores, aseguradora.
- [ ] Personas que necesitan ayuda para evacuar. Lista voluntaria y reservada.
- [ ] Válvulas y tableros marcados, con llaves disponibles en portería.
- [ ] Botiquín, linternas, radio y extintores.

## Primeras acciones
| Evento | Primero | Después |
|---|---|---|
| **Sismo** | Protegerse; al terminar, evacuar por escaleras | Cerrar gas y energía si hay daño. Nadie entra a zonas con grietas nuevas |
| **Incendio** | Alarma, llamar al 123 y evacuar | Usar extintor solo si es pequeño y hay salida a la espalda |
| **Fuga de gas** | No accionar interruptores, ventilar, evacuar | Llamar desde afuera |
| **Inundación** | Cortar energía de la zona | Bombear, documentar y secar |
| **Falla eléctrica** | Verificar ascensores ocupados | Confirmar si la planta entró |

## Después de un sismo
1. Recorrido con fotos: columnas, muros, escaleras, tanques, fachada y ascensores.
2. Si hay daño en la estructura, **desocupa la zona** y pide un ingeniero estructural y la visita de gestión del riesgo.
3. Ascensores fuera de servicio hasta que la empresa los revise.
4. Avisa a la aseguradora el mismo día.
5. Si el edificio está en un municipio cobijado por el **Decreto 1423 de 2026** (sismo del 10 de agosto de 2026) y acredita daño directo, hay
   reglas temporales para usar el fondo de imprevistos. Metra tiene el detalle.

## Seguro de los bienes comunes
- **Lo exige la ley:** incendio y terremoto (art. 15, Ley 675). Otras coberturas son recomendables.
- La indemnización se destina primero a reconstruir, cuando procede.
- La póliza de un apartamento solo cubre zonas comunes si se pactó.

## Para no perder el reclamo
- [ ] Aviso inmediato y por escrito, con número de radicado.
- [ ] Fotos y videos con fecha **antes** de limpiar o reparar.
- [ ] Evita que el daño crezca y guarda las facturas de esas medidas.
- [ ] Conserva las piezas dañadas.
- [ ] Cotizaciones de reparación y soportes de mantenimiento al día.
- [ ] Nadie admite culpas ni firma un arreglo sin revisión.

La aseguradora pedirá los registros: certificado de ascensores, recarga de extintores, mantenimiento eléctrico. Una bitácora completa vale tanto
como la póliza.

## Simulacro en 30 minutos
Aviso a residentes, alarma, evacuación con tiempo medido, conteo en el punto de encuentro y tres mejoras escritas con responsable y fecha.`,
      fuentes: [
        {
          norma: "Decreto 1072 de 2015, art. 2.2.4.6.25 (emergencias y simulacros)",
          url: "https://www.cancilleria.gov.co/sites/default/files/Normograma/docs/pdf/decreto_1072_2015_pr009.pdf",
        },
        { norma: "Ley 675 de 2001, art. 15", url: LEY_675 },
        {
          norma: "Superfinanciera, doctrina sobre seguros de bienes inmuebles",
          url: "https://www.superfinanciera.gov.co/publicaciones/18920/normativaconceptos-y-jurisprudencia-conceptoshistorico-doctrina-y-conceptos-anteriores-superintendencias-bancaria-y-de-valores-doctrinas-y-conceptos-financieros-indice-generalseguros-de-bienes-inmuebles-18920/",
        },
        {
          norma: "Decreto 1423 de 2026 (medidas por el sismo)",
          url: "https://www.minvivienda.gov.co/sites/default/files/normativa/decreto-no.-1423-del-17-de-septiembre-de-2026.pdf",
        },
      ],
    },
    {
      id: "bitacora-y-recibo",
      titulo: "Bitácora de mantenimiento y recibo de obra",
      resumen: "Plantillas para registrar cada visita, recibir trabajos y llegar preparado a una inspección.",
      contenido: `La bitácora es buena práctica. También es la prueba de que la administración cuidó los bienes comunes, que es su deber (art. 51, Ley 675).

## Ficha del equipo (una sola vez)
| Dato | Ejemplo |
|---|---|
| Equipo y ubicación | Bomba 2, cuarto de bombas |
| Marca, modelo, serie y año | |
| Proveedor y teléfono de urgencias | |
| Frecuencia, en meses | 6 |
| Norma que lo exige, o «buena práctica» | |
| Vence garantía / contrato | |

## Registro de cada visita
> **Fecha y hora:** [ ] · **Equipo:** [ ] · **Tipo:** preventivo / correctivo / inspección
> **Empresa y técnico:** [ ]
> **Qué se hizo:** [ ]
> **Repuestos:** [ ] · **Costo:** $[ ]
> **Estado al terminar:** operativo / operativo con pendiente / fuera de servicio
> **Pendientes, con responsable y fecha:** [ ]
> **Próxima visita:** [ ]
> **Soportes:** informe, fotos, certificado
> **Recibió:** [ ]

## Cómo escribirla bien
- Hechos y medidas: «presión de 45 PSI a las 8:10 a. m.», no «quedó bien».
- Una línea por hecho, el mismo día.
- Si algo quedó pendiente, siempre con nombre y fecha.
- Los errores se corrigen con una nota nueva; no se borran.
- Sin datos personales de residentes.

## Acta de recibo de una obra
> El [fecha], [administrador] recibe de [contratista] la obra **[objeto]**, contrato [n.º], por $[valor].
> - [ ] Cumple el alcance contratado.
> - [ ] Se probó en funcionamiento durante [tiempo].
> - [ ] Se entregaron manuales, planos, garantías y certificados.
> - [ ] Zona limpia y sin daños a terceros.
> - [ ] Póliza de estabilidad o calidad vigente hasta [fecha].
> - [ ] Pago de seguridad social y salarios acreditado.
>
> **Pendientes:** [lista, con fecha]. **Saldo retenido:** $[ ], hasta cerrarlos.
> Firman: [ ] [ ]

No firmes un recibo «a satisfacción» con pendientes. Usa recibo parcial.

## Carpeta de inspección (lista en diez minutos)
- [ ] Certificados de ascensores y puertas.
- [ ] Últimos dos lavados de tanques.
- [ ] Piscina: registros del agua, plan de seguridad y reglamento.
- [ ] Recarga de extintores.
- [ ] Certificado de gas de zonas comunes y dictamen eléctrico.
- [ ] Autoevaluación de seguridad y salud en el trabajo, y su registro.
- [ ] Póliza y comprobante de pago.
- [ ] Contratos y planillas del último mes.
- [ ] Informe del último simulacro.

## En la plataforma
Consulta lo registrado con consultar_operacion, sección «bitacora». Para agregar un equipo o una póliza usa proponer_accion con:
nombre, tipo (póliza o zona común), fecha del próximo vencimiento, proveedor, referencia y recurrencia en meses (de 1 a 60). La persona lo aprueba
en la tarjeta.`,
      fuentes: [
        { norma: "Ley 675 de 2001, art. 51", url: "http://www.secretariasenado.gov.co/senado/basedoc/ley_0675_2001_pr001.html" },
        F_CONTRATISTAS,
      ],
    },
  ],
  deriva: [
    { a: "metra", cuando: "hay que presupuestar un mantenimiento, saber si hay rubro o usar el fondo de imprevistos." },
    { a: "nomethes", cuando: "hay varias propuestas o se duda entre reparar y reponer." },
    { a: "themis", cuando: "hay un accidente, un incumplimiento, una multa o una solicitud de videos." },
    { a: "chronos", cuando: "se quiere ver todo lo que vence y recibir recordatorios." },
    { a: "hermes", cuando: "hay que avisar a los residentes una suspensión de servicio, una obra o un simulacro." },
  ],
  verificado: "2026-12-23",
};
