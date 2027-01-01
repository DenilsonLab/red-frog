# Cómo se hizo Red Frog Hunt

[English](HOW-IT-WAS-MADE.md) · **Español**

El juego está escrito en [Blood](https://blood-lang.org) de principio a fin: el servidor que envía la página, el que lleva las partidas, las reglas, los mapas y cada píxel del estanque. Solo los botones, el menú y la tabla de puntos son HTML, CSS y JavaScript corrientes. La página cuenta una versión más corta de esto, debajo del estanque, en inglés.

## Tres programas, y cada uno funciona solo

| Programa | Qué hace |
|---|---|
| [red-https](https://github.com/DenilsonLab/red-https) | Envía la página por HTTPS. Tiene sus archivos en memoria desde el principio, así que ninguna petición toca el disco |
| [red-sync](https://github.com/DenilsonLab/red-sync) | Las salas: códigos, asientos, conexiones cifradas y volver después de un corte. No sabe nada de ranas |
| red-frog | Las ranas: reglas, mapas y dibujo |

## Un estanque nuevo en cada partida

El servidor envía un número de 32 bits, y cada navegador construye con él el mismo mapa, con el mismo código (`pond/map.blood`).

1. Una de seis formas de agua: un lago, un río, un lago con isla, islas, una marisma, o agua casi en todas partes.
2. Las tablas que le van: un muelle, dos puentes, dos caminos que se cruzan.
3. Lo que corta el paso: rocas, troncos, arbustos y faroles, de 6 a 9. Siempre hay dos celdas libres entre ellos, así que siempre hay un camino.
4. En dos de cada tres mapas, dos remolinos lejos uno del otro.
5. Nenúfares, donde les gusta descansar a las ranas, y juncos cerca de la orilla.

Cada cosa tiene un número limitado de intentos para encontrar su sitio, así que hacer un mapa siempre termina. Un mapa con pocos nenúfares se hace de nuevo, tres veces como mucho.

Un mal mapa estropearía una partida, así que una prueba busca trampas: un sitio sin salida, una rana a la que no llega ninguna red, un jugador que empieza dentro de algo. Pasó por 320.000 mapas sin encontrar ninguna. También rompimos el generador a propósito, para ver que la prueba se entera.

## Nadie espera solo

En una sala para cualquiera, dos bots juegan con quien llega solo. Viven en las reglas del servidor, en `pond/bots.blood`, y caminan y lanzan con los mismos pasos y el mismo segundo de recarga que las personas. Solo miran el estanque una o dos veces por segundo, y fallan un poco. Los primeros sacaban 54 puntos por partida; ahora uno saca 13 y el otro 3, para que las personas puedan ganar.

## Sonidos sin archivos

`web/sound.js` hace todos los sonidos en el navegador, con ondas y ruido. Las reglas dicen qué ha pasado, como un lanzamiento o una captura, y la página lo hace sonar. Tu propio lanzamiento suena al momento, sin esperar al servidor.

La música son cuatro compases que dan vueltas, con gotas que cambian cada vez. Tiene más ritmo durante una partida, y se para mientras miras otra pestaña. Está en la misma tonalidad que los sonidos, así que una captura siempre suena afinada.

## Puntos que nadie puede falsificar

- Una página envía qué botones se pulsan, hacia dónde apunta la red y qué paso del estanque está mostrando, y nada más. El servidor mueve a los cazadores, decide qué atrapa cada red, y cuenta. Ningún mensaje dice "tengo 10 puntos".
- El número del mapa no dice nada de dónde saldrá la próxima rana: salen de dos mitades distintas de la semilla.
- Lo que ves llega un momento tarde, porque cruza internet, y las ranas corren. Por eso el servidor recuerda los últimos pasos, y una red atrapa lo que su cazador vio debajo. Mira como mucho 400 milisegundos atrás: una página que mienta sobre el momento puede elegir entre esos, pero no inventarse una rana.
- Una red tarda un segundo en estar lista, y lo cuenta el servidor. Le enviamos el doble de movimientos, y movimientos a ráfagas, durante 20 segundos: ningún asiento lanzó más de 20 redes.
- Un impulso espera 4 segundos, que también cuenta el servidor. Son tres pasos en uno, cada uno con su comprobación, así que nadie atraviesa una roca.
- Un nombre, un código o un enlace con HTML dentro se muestra como texto. La página nunca crea HTML a partir de texto, y una política le dice al navegador que lo rechace si alguna vez lo intentara. `tests/rooms.mjs` entra con siete nombres como `<img src=x>`, y se ven tal cual, sin crear nada en la página.
- En `tests/e2e.mjs`, una jugadora llamada Eve envía estados y puntos inventados por su conexión real durante toda una partida. Termina con 0.
- La tabla solo está durante la partida, y no se guarda nada.

Lo que queda abierto, como en cualquier juego, es un programa que pulse bien los botones por alguien. Aun así tendría que jugar con las reglas. En 40 partidas simuladas, uno que pasea al azar y no para de lanzar sacó 4 puntos por partida, y uno que apunta, 25.

## Qué aporta Blood

| Qué usamos | Para qué |
|---|---|
| El mismo código para el procesador del servidor y para WebAssembly | La página adelanta tus movimientos al servidor, con las mismas reglas, choques y mapa. Los dos coinciden siempre |
| `caps: []` en cada paquete | `pond/`, `client/` y la biblioteca que dibuja no usan disco, red ni reloj. Si una lo intentara, no compilaría |
| Pruebas con `seed` y `std.Tape` | Movimientos, mapas y bytes al azar. Cuando una falla, Blood reduce el caso y escribe el comando que lo repite |
| Comprobaciones que siguen en la versión rápida | Salirse de una lista, o pasar del número más grande, para el programa en lugar de escribir encima de otra cosa |
| Propiedad de los datos, sin recolector de basura | Ninguna pausa en medio de un fotograma, y un servidor que necesita poca memoria |
| `needs` y `fails` en cada función | En su primera línea lees qué toca y cómo puede fallar |

### Al lado de otros lenguajes

| Lo que necesita este juego | Blood | JavaScript | C | Go | Rust |
|---|---|---|---|---|---|
| Las mismas reglas en el servidor y en la página | Sí | Sí | Sí | Sí, llevando su runtime | Sí |
| Sin recolector de basura | Sí | No | Sí | No | Sí |
| Se para al salirse de una lista | Sí | Da `undefined` | No | Sí | Sí |
| Se para si un número se desborda, en la versión rápida | Sí | Pierde precisión | No | No | Solo si lo activas |
| El compilador limita lo que puede tocar cada biblioteca | Sí | No | No | No | No |
| Pruebas al azar que reducen el fallo | En el lenguaje | Con una biblioteca | Con una biblioteca | En sus herramientas | Con una biblioteca |

Este juego se podría escribir en cualquiera de ellos, y Rust es el que más se acerca. Lo que hace Blood es darlo todo junto, y desde el principio. No hemos escrito el juego otra vez en los demás, así que no decimos que sería más lento. Y los demás tienen lo que Blood no: años de uso, muchas bibliotecas y gente que los ha auditado.

## Cuánto pesa

| | |
|---|---|
| Reglas, mapas y dibujo para el navegador | 254 KB, 79 comprimidos |
| Dibujar un fotograma con 8 cazadores | 0,5 ms. Una pantalla de 60 Hz da 16 |
| Hacer un mapa y pintarlo | 12 ms, una vez por partida |
| El servidor de partidas, sin nadie jugando | 3,5 MB de memoria |
| El servidor de partidas con 160 jugadores en 20 salas | 5 MB, y el 3 % de un procesador |

Medido en una máquina virtual con 4 procesadores: la parte del navegador con Node 22, y los jugadores desde la misma máquina, sin certificados. Tu aparato dará otros números.
