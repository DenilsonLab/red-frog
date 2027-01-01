# red-frog

[English](README.md) · **Español**

Red Frog Hunt: de 2 a 8 jugadores cazan ranas en el mismo estanque, en el ordenador o en el móvil. Escrito en [Blood](https://blood-lang.org).

![Ocho cazadores con redes entre ranas rojas, nenúfares y puentes, y la tabla de puntos a su lado](docs/match.png)

Cada jugador tiene una red que se recarga en un segundo, y un impulso que se recarga en cuatro. Una rana roja vale 1 punto, y una dorada, más rápida, vale 3. A los 90 segundos gana quien tenga más puntos. Cada partida es en un estanque nuevo, hecho a partir de un número: rocas, troncos y arbustos en medio, tablas para correr, juncos que te frenan y remolinos que te llevan al otro lado. Juega con quien esté, o crea una sala, comparte su enlace y empieza cuando seáis al menos dos. El juego está en inglés.

- [Guía](docs/GUIDE.es.md): cómo se juega, también con amigos, y cómo cambiar el juego.
- [Cómo se hizo](docs/HOW-IT-WAS-MADE.es.md): los mapas, los puntos que nadie puede falsificar y qué aporta Blood.
- [Skill](skills/red-frog/SKILL.es.md): lo mismo para agentes de IA, y para empezar otro juego desde este.

## Juega

Necesitas Blood 0.0.29, y [red-https](https://github.com/DenilsonLab/red-https) al lado de esta carpeta y ya compilado.

```bash
./build.sh
../red-https/scripts/dev-cert.sh out/cert
out/red-frog --cert out/cert/cert.pem --key out/cert/key.pem
```

En otra terminal:

```bash
../red-https/out/red-https --root out/web --cert out/cert/cert.pem --key out/cert/key.pem \
  --csp "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' wss://localhost:9443; require-trusted-types-for 'script'; trusted-types 'none'"
```

Confía antes en `out/cert/ca.pem` en tu sistema: el navegador no deja que una página se salte el aviso para el servidor de partidas. Después abre <https://localhost:8443>.

Sin certificados: ejecuta solo `out/red-frog`, y sirve `out/web` con cualquier servidor en `http://localhost`.

Para otros ordenadores, la [guía](docs/GUIDE.es.md#juega-con-amigos) tiene todos los pasos: en tu red, y en internet. Para ponerlo en un servidor pequeño que compartes con otros proyectos, lee [esta otra](docs/SERVER.es.md).

## Cómo está hecho

| Carpeta | Qué es |
|---|---|
| `pond/` | Las reglas y los mapas, los mismos en el servidor y en el navegador |
| `client/` | Predicción y dibujo, compilados a WebAssembly |
| `server/` | El servidor de partidas |
| `web/` | La página |
| `deploy/` | Para ponerlo en internet: el paquete y su instalador, systemd, nginx y el cortafuegos |

Cada pieza es un proyecto que puedes usar en otros: [redraw](https://github.com/DenilsonLab/redraw) dibuja, [red-sync](https://github.com/DenilsonLab/red-sync) mantiene unidas las salas y red-https sirve la página.

## Pruebas

```bash
blood test pond/ client/ --release
```

```bash
node tests/rooms.mjs
```

```bash
node tests/e2e.mjs
```

La segunda entra con un enlace, sale, juega con desconocidos y usa dos pulgares. La tercera juega una partida entera entre cuatro navegadores, con un corte, clientes hostiles y una jugadora que hace trampas. Necesitan Playwright y red-https. `tests/deploy.mjs` prueba los archivos de `deploy/`, y `tests/load.mjs` llena salas de jugadores.

## Licencia

[MIT](LICENSE). La letra de la página, Jersey, tiene [la suya](web/jersey-license.txt).
