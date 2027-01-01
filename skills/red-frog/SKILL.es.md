---
name: red-frog
description: Úsala para compilar, ejecutar, probar, cambiar o publicar Red Frog Hunt (el repositorio red-frog), o para hacer a partir de él otro juego multijugador pequeño de navegador en Blood con red-sync y redraw. Explica las opciones del servidor, los certificados, dónde están las reglas, la predicción y el dibujo, y errores como "Can't reach the match server", una página que no pasa de la carga o un cazador que se desliza solo.
---

# red-frog

Un juego multijugador en el que decide el servidor. `pond/` tiene las reglas y se compila dos veces: en el servidor, y en el WebAssembly de la página, que ejecuta tus propios movimientos antes que el servidor. **Después de cambiar las reglas, compila los dos con `./build.sh` y reinicia el servidor.**

En inglés: [SKILL.md](SKILL.md). Para personas: [la guía](../../docs/GUIDE.es.md).

## Compilar y ejecutar

Necesitas Blood 0.0.29 y git. La compilación descarga red-sync y redraw.

```bash
./build.sh          # out/red-frog (servidor) y out/web (página)
```

Sin certificados, solo en este ordenador:

```bash
out/red-frog
python3 -m http.server 8000 --bind 127.0.0.1 --directory out/web     # en otra terminal
```

Abre <http://localhost:8000>. La página busca el servidor de partidas en su mismo host, puerto 9443.

Con certificados necesitas además [red-https](https://github.com/DenilsonLab/red-https) al lado de esta carpeta, y OpenSSL:

```bash
(cd ../red-https && blood build red_https_cli.main --release -o out/red-https)
../red-https/scripts/dev-cert.sh out/cert
out/red-frog --cert out/cert/cert.pem --key out/cert/key.pem
# en otra terminal:
../red-https/out/red-https --root out/web --cert out/cert/cert.pem --key out/cert/key.pem \
  --csp "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' wss://localhost:9443; require-trusted-types-for 'script'; trusted-types 'none'"
```

Confía en `out/cert/ca.pem` antes de abrir <https://localhost:8443>. Para Chromium en Linux:

```bash
mkdir -p ~/.pki/nssdb
certutil -d sql:$HOME/.pki/nssdb -A -t C,, -n red-frog -i out/cert/ca.pem    # -D -n red-frog lo quita
```

Para otros ordenadores, sigue [la guía](../../docs/GUIDE.es.md#juega-con-amigos).

### Opciones de `out/red-frog`

| Opción | Qué hace |
|---|---|
| `--port PORT` | 9443 si no dices otro. Con otro, compila con la dirección entera, `./build.sh wss://localhost:9500`, y escríbela en `connect-src` |
| `--cert FILE`, `--key FILE` | Cadena de certificados y clave privada, en PEM. Los dos o ninguno. Ninguno significa `ws://` |
| `--origin URL` | Otro origen cuyas páginas pueden jugar, como `https://example.com`. Exacto, con su puerto. Se puede repetir |
| `--per-address N` | Conexiones que puede tener una dirección a la vez: 32. También N / 4 salas abiertas, y N salas y N códigos equivocados por minuto. 0 es sin límite |
| `--rooms N` | Salas a la vez: 256. Los servicios de `deploy/` usan 20 |
| `--proxy ADDRESS` | El proxy que está delante, como `127.0.0.1`. Tiene que mandar `X-Forwarded-For`, y solo él puede conectarse. Sin esto, todos los que vienen por él comparten un límite |
| `--public` | Escucha a otros ordenadores. Necesita `--cert` y `--key` |

En internet, `deploy/pack.sh` hace un paquete para un servidor detrás de un túnel de Cloudflare, e `install.sh` lo pone allí: mira [los pasos](../../docs/SERVER.es.md). Con nginx, mira [la guía](../../docs/GUIDE.es.md#en-internet).

Los certificados se leen una vez, al arrancar. Las salas viven en memoria: un reinicio las termina.

## Dónde está cada cosa

| Qué | Dónde |
|---|---|
| Reglas, constantes, ranas, puntos | `pond/pond.blood` |
| Quién es el anfitrión, y las salas para cualquiera | `pond/pond.blood`: `host`, `open`, `begin`. `Hunt.welcome_all` en `server/main.blood` |
| Bots para quien está solo | `pond/bots.blood`. `Pond.follow`, en `pond.blood`, dice cuándo vienen y se van |
| Palabras que un nombre no puede tener | `pond/names.blood`. La página pregunta antes, y decide el servidor |
| El estado en bytes, y su lector | `pond/wire.blood`: `Pond.write`, `View.read` |
| Predicción y corrección de tu cazador | `client/client.blood`: `move_`, `state`, `shown` |
| Los mapas: agua, obstáculos, tablas, nenúfares | `pond/map.blood`: `Map.new` hace uno a partir de un número y un aspecto |
| El estanque sin nadie | `client/scene.blood`: `paint`, una vez por mapa |
| Cazadores, ranas y todo lo que se mueve | `client/draw.blood`: `draw`, en cada fotograma. Sus dibujos son letras en `client/sprites.blood` |
| Todos los colores, también los de la página | `client/theme.blood` |
| Funciones que llama la página | `client/web.blood`, todas `hunt_*` |
| Opciones, y la unión con red-sync | `server/main.blood` |
| Pantallas, teclas, dedos, textos | `web/game.js`, `web/index.html`, `web/style.css` |
| Sonidos y música | `web/sound.js`. Lo que ha pasado viene de `Client.heard`, un bit cada cosa: la lista `NEWS` de `game.js` tiene el mismo orden |
| La conexión, y volver tras un corte | `web/red-sync.js`, copia de `js/red-sync.js` de red-sync. No lo edites aquí |

Las distancias son enteros en 1/16 de píxel (`UNIT`), y los tiempos son pasos, 30 por segundo. No uses decimales, el reloj ni otro azar en `pond/`: los dos lados deben obtener lo mismo.

## Cambiar cosas comunes

En `pond/pond.blood` si no se dice otro archivo. "Pruebas" son las de `pond/pond_tests.blood` que llevan escrito el valor antiguo.

| Para cambiar | Edita | Además |
|---|---|---|
| Duración | `MATCH`, segundos × 30. Hasta 65.535 pasos (36 minutos): el reloj viaja en 16 bits | Pruebas: 2700, 2699 y 2650. La descripción de `index.html`, y el tiempo de `tests/e2e.mjs` |
| Puntos | `Pond.catches`: `if f.gold { 3 } else { 1 }` | Pruebas: 1 y 4. `draw.blood` pinta `+3` o más en dorado |
| Cuántas son doradas | `Pond.hatch`: `p.roll(6) == 0` es 1 de cada 6 | |
| Velocidad de los cazadores | `SPEED`, por paso. 40 son 75 píxeles por segundo. `RUN` sobre las tablas y `WADE` entre los juncos | |
| Obstáculos | `Map.scatter` en `map.blood`: `wanted`, y la lista de `turn` | Conserva el hueco de 2 en `m.clear`: con él siempre hay un camino. Ejecuta la prueba de los mapas con `--seeds 0:2000` |
| Otra forma del agua | `Map.dig`: otro número para `shape`, y sus tablas en `Map.build` | `dice.roll(6)` en `Map.new`. La misma prueba |
| Recarga de la red | `RELOAD`, hasta 255 | `game.js`: `(cool * 100) / 30`. Pruebas: 3, 10 y 30 lanzamientos |
| El impulso | `DASH_STEPS` y `BREATH`, pasos, hasta 255. Tres zancadas por paso: `paces` en `Body.step` | `game.js`: `(rush * 100) / 120` |
| Tamaño de la red | `NET`, la que se dibuja, y `CATCH`, la que cuenta | |
| Cuánto retraso puede tener una página y atrapar lo que vio | `BACK`, en pasos, hasta 15 | Pruebas: 22 pasos atrás es demasiado |
| Cómo huyen las ranas | `fear` en `Pond.hop`, `far` en `Pond.leap` | |
| Número de ranas | `wanted` en `Pond.tick`: `6 + 2 * jugadores` | Si pasa de 22: `FROGS`, cada `[Frog; 22]` y `[Frog {}; 22]`, y `[Seen; 22]` y `[Seen {}; 22]` en `wire.blood`. Hasta 128. Pruebas: 10 y 22 |
| Jugar a solas, para probar | `p.players() < 2` en `Pond.start` | `game.js`: `disabled = all.length < 2`. Pruebas: la primera |
| Cuándo empiezan las partidas para cualquiera | `SOON`, 10 segundos, y `NEXT`, 12 | `game.js`: `NEXT` |
| Cuántos bots, y cuándo vienen | `CROWD`, los jugadores contándolos, `LONELY` y `HELLO` en `pond/bots.blood` | Pruebas: 3 jugadores, dos bots en los asientos 6 y 7 |
| Lo bien que juegan los bots | Las parejas `if h.good { ... }` de `Pond.think` | Pruebas: entre 8 y 20 puntos por partida, y entre 2 y 9 |
| Una palabra en los nombres | `INSIDE`, `WHOLE` o `FINE` en `pond/names.blood`, que dicen para qué es cada una | `pond/names_tests.blood` |
| El tacto del mando del móvil | `REACH` y `STILL` en `game.js`, en píxeles | `tests/rooms.mjs` |
| Tiempo sin jugar | `AWAY`, segundos × 30: 5 minutos | `game.js`: "5 minutes". Pruebas: 8999 y 4001 |
| Menos jugadores | `server/main.blood`: añade `seats: 4` a `red_sync.Limits` | `game.js`: "It holds 8" |
| Más jugadores | Lo anterior, y `SEATS`, y cada `[Hunter; 8]` y `[Hunter {}; 8]` en `pond.blood` y `wire.blood` | `game.js`: `SEATS`. `theme.blood`: `seats`. `draw.blood`: los números 30 y 44, donde terminan los cazadores y los faroles. Más ranas, o dejan de crecer. `join` pone los asientos 8 en adelante encima de los primeros: probado con 12 |
| Color de un jugador, de ranas, agua, madera | `client/theme.blood`, para cada uno de los cuatro aspectos | |
| Textos | `index.html`, y `PROBLEMS` y `say(...)` en `game.js` | `tests/e2e.mjs` busca algunos |
| Título | `<title>` y `<h1>` en `index.html`, y `share` en `game.js` | La rana de encima es `icon.svg`. La imagen de los enlaces compartidos es `web/share.png`, de 1200 × 630, y sus textos son las líneas `og:` de `index.html` |

## Qué debe seguir igual

- **Las reglas y los mapas:** servidor y `hunt.wasm` de la misma compilación. El servidor manda el número del mapa, no el mapa. `Pond.write` y `View.read` cambian juntos, byte a byte.
- **`web/game.js` repite valores de `pond/`:** las fases, los bits de un movimiento, `NEXT`, `SEATS`, los 30 pasos por segundo y `RELOAD`. También da por hechos 15 estados por segundo de red-sync (`STATE`) y hasta 4096 bytes en cada uno.
- **El tamaño del estanque, 480 × 270:** `pond.blood`, `map.blood` (30 × 17 celdas de 16), `client.blood`, `SIZE` en `draw.blood`, `game.js` y el lienzo de `index.html`.
- **El texto de la gente** solo llega a la página con `textContent` o `value`. La política de `deploy/red-frog-page.service` prohíbe crear HTML a partir de texto, así que `innerHTML` falla.
- **Las longitudes de las listas** son números y no constantes: `FROGS` y `SEATS` no las cambian.
- Una función que llama la página necesita `@export("hunt_…")`. Los registros que pasan a WebAssembly necesitan `@repr(C) @derive(Copy)`.

## Probar

```bash
blood test pond/ client/ --release                     # 46 pruebas de reglas, nombres, bytes, predicción y dibujo
NODE_PATH=$(npm root -g) node tests/rooms.mjs          # enlaces, salir, el anfitrión, desconocidos, nombres y dos pulgares
NODE_PATH=$(npm root -g) node tests/e2e.mjs            # una partida de 90 segundos en cuatro navegadores, uno de ellos haciendo trampas
NODE_PATH=$(npm root -g) node tests/deploy.mjs         # una partida a través de nginx, y los límites; como root, también el cortafuegos
node tests/load.mjs ws://127.0.0.1:9443 40 8           # 40 salas llenas, 8 segundos, contra un servidor con --per-address 0
```

`e2e.mjs` necesita `./build.sh`, red-https compilado al lado (o `RED_HTTPS=carpeta`), Playwright con Chromium, y libres los puertos 8443, 8444, 9443 y 9444. `rooms.mjs` solo necesita `./build.sh`, Playwright, y los puertos 9460 y 9461. `SHOTS=carpeta` guarda imágenes: la carpeta debe existir. `load.mjs` necesita Node 22.

Puede fallar `somebody caught a frog`, porque sus jugadores se mueven al azar: repítela.

## Errores

| Lo que ves | Causa |
|---|---|
| "Can’t reach the match server." | `out/red-frog` no está en marcha, el navegador no confía en `ca.pem`, a `connect-src` le falta el `wss://host:puerto` exacto, o la página viene de otro host (la consola dice 403: usa `--origin`) |
| "Can’t reach the match server.", detrás de un proxy | Sin `X-Forwarded-For` la respuesta es 400, y por encima del límite 429. 429 para todos: falta `--proxy` |
| `the certificate is an authority's (CA:TRUE)` | Así los hace `openssl req -x509`. Usa `dev-cert.sh`, o añade `-addext basicConstraints=critical,CA:FALSE` |
| La página se queda vacía, `data-screen="loading"` | Falta `'wasm-unsafe-eval'` en la CSP, el servidor web no envía `application/wasm`, o la página se abrió como archivo |
| Aceptas el aviso de la página y la partida sigue sin ir | El navegador no puede saltarse el aviso para `wss://`. Confía en `ca.pem` |
| Un cambio no se ve | Falta `./build.sh`, o el servidor es el antiguo. red-https también lee sus archivos solo al arrancar |
| Tu cazador se desliza o salta todo el rato | `hunt.wasm` y el servidor tienen reglas distintas |
| `index 22 out of bounds for len 22` | Creció `FROGS` y una lista no |
| `can't listen on …: is the port in use?` | Hay otro `red-frog` en marcha |
| `…holds a private key: take it out of the folder` | red-https sirve `out` y no `out/web` |
| Una compilación pide un permiso (`Grant`) | Van solo en el `workspace.blood` de la raíz. `blood pkg lock` se ejecuta dentro de un miembro, como `server/` |

## Empezar otro juego desde este

1. Escribe tus reglas en lugar de `pond/pond.blood`, con un `step` que la página pueda adelantar. Mantén los enteros y la semilla.
2. Escribe lo que ve cada jugador en `wire.blood`, y léelo. Conserva la prueba que compara los dos, y la de bytes al azar: `input` recibe cualquier cosa.
3. `server/main.blood` solo los une: las funciones de `red_sync.Game`.
4. Conserva `move_` y `state` de `client.blood`, y cambia el dibujo y la página.

## Límites

- 8 jugadores por sala, 256 salas y 1.000 conexiones, los valores de red-sync. Los nombres tienen hasta 12 caracteres, y los repetidos llevan un número.
- El filtro de nombres es para el inglés y no lo tiene todo: alguien encontrará cómo saltárselo.
- Los desconocidos solo se encuentran si están a la vez. Mientras tanto, unos bots juegan con quien está solo.
- Un jugador que se corta tiene 10 segundos para volver al mismo asiento. Recargar la página lo pierde.
- La letra del estanque solo tiene el alfabeto latino: los demás muestran `?` sobre el jugador. La tabla de puntos sí los muestra bien.
- Nadie lo ha probado todavía en un móvil real.
