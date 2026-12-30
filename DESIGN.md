# Cómo se ve SOPH.IA

Léelo antes de tocar una pantalla. La app es para quien administra edificios en Colombia: abre una reunión, pide un acta, entrega un
informe. Lo principal son **los agentes** y **las actas e informes**; los demás módulos acompañan.

## Lo que la hace reconocible

- **Las caras de los seis agentes.** Bustos de mármol con un detalle dorado que dice su oficio. En pequeño, siempre redondas (`Sigilo`).
  Juntas forman la banda (`BandaDeEquipo`), que va una sola vez por pantalla.
- **El edificio de noche.** Azul noche en el menú, en los bloques que mandan y en la portada. La luz amarilla (`--luz`) es una ventana
  encendida: solo lo hecho o lo elegido.

## Reglas

1. **Color.** Azul noche para actuar (`--accent`), azul más claro para enlaces, amarillo para lo hecho o elegido, rojo para el peligro. El
   resto es neutro. Nada de índigo ni violeta, ni degradados de fondo, ni texto con degradado, ni halos.
2. **Vidrio** (`.v-flota`) solo donde una pieza flota sobre contenido que se mueve: las barras y el cuadro del chat, el dock del teléfono,
   los menús y los diálogos. Nunca en tarjetas, ni sobre un fondo liso, ni un vidrio dentro de otro.
3. **Forma.** 10 px lo que se toca, 12 px lo que contiene, 16 px lo que flota. Redondo del todo: caras y marcas de estado. Sin cápsulas.
4. **Separar.** Un filo de 1 px o una sombra, no los dos. La sombra es de lo que flota. Sin franjas de color al costado de una caja.
5. **Jerarquía.** Primero el contenido: listas con reglas finas antes que tarjetas; una tarjeta dentro de otra, nunca. Un solo bloque
   oscuro por pantalla. Nada de filas de cuatro cifras iguales si no responden una pregunta.
6. **Letra.** Sofia Sans; los títulos y las cifras, en Semi Condensed. Los documentos que se entregan (acta, informe) llevan Source Serif 4
   en el texto. Sin rótulos en mayúsculas sobre los títulos.
7. **Movimiento.** Aparecer o cambiar de color, 100 a 200 ms. Sin rebotes ni piezas que crecen al pasar el cursor.
8. **Texto.** Español llano y concreto. El botón dice lo que hace. El error dice qué pasó y cómo se arregla. No prometer lo que no existe.
9. **Estados.** Toda pantalla resuelve: cargando, vacío, sin conexión, error, texto largo, teléfono y modo oscuro.

Los colores y las medidas están en `src/app/material.css` (manda) y `src/app/globals.css`.

## Antes de entregar

- `npm run diseno` pasa el revisor de [Impeccable](https://github.com/pbakaus/impeccable) (63 reglas fijas, sin IA; el rastreo va apagado).
- Mirar la pantalla en claro, oscuro y teléfono, con datos largos y sin datos.
- Texto con contraste de 4,5 o más, foco visible y uso completo con teclado.

Estas reglas salen de estudiar, en diciembre de 2026, Impeccable, No Slop UI, Design Anti-Slop y Taste Skill, y de elegir lo que le sirve
a esta app.
