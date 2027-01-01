# Guía de Red Frog Hunt

[English](GUIDE.md) · **Español**

Cómo se juega, cómo arrancarlo en tu ordenador, cómo jugar con amigos y cómo cambiarlo. El juego está en inglés: aquí tienes qué significa cada botón.

## Cómo se juega

Escribe tu nombre, de hasta 12 letras. Después:

- **Play with anyone** (jugar con cualquiera) te lleva a una sala con otras personas. Con dos jugadores la partida empieza sola en 10 segundos, y la siguiente, 12 segundos después de cada final. Si no llega nadie en 5 segundos, juegan contigo dos bots, y siguen hasta que llegue alguien. Sus nombres empiezan por "Bot". Quien entra ocupa el sitio del que tenga menos puntos, y con dos personas la siguiente partida ya no tiene bots.
- **Create a room for friends** (crear una sala para amigos) hace una sala que solo encuentra quien tenga su enlace o sus 6 letras. Quien abre el enlace solo tiene que escribir un nombre y elegir **Join room** (entrar en la sala). Tú eres el anfitrión: con dos jugadores o más, solo tú puedes elegir **Start** (empezar). Si te vas, el anfitrión es quien lleve más tiempo dentro.

Puedes esperar en otra pestaña: el título de la página dice quién ha entrado, y suena un aviso.

Antes de una partida puedes pasear y probar la red. Es un calentamiento (**Warm-up**): puedes atrapar ranas, pero los puntos empiezan con la partida. **Leave** (salir) te saca en cualquier momento: durante una partida púlsalo dos veces, y pierdes tus puntos.

No se admiten nombres con palabrotas en inglés, tampoco escritas con números, espacios o letras repetidas. Ninguna lista las tiene todas.

| | Ordenador | Móvil |
|---|---|---|
| Moverte | Flechas, o W A S D | Pon un dedo en cualquier punto de la mitad izquierda y deslízalo, en cualquier dirección |
| Lanzar la red | Barra espaciadora, o apunta y haz clic con el ratón | Toca cualquier punto de la mitad derecha |
| Impulso | E, o el botón derecho del ratón | El botón **Dash**, junto al de la red |

La red cae delante de ti, donde está el círculo de puntos, y tarda un segundo en estar lista otra vez. El círculo vuelve a salir cuando lo está. Con el ratón, el círculo gira a tu alrededor hacia el puntero, mientras caminas hacia cualquier otro lado. La red llega igual de lejos.

Puedes mantener pulsado el botón para lanzar una vez por segundo, y nadie puede lanzar más rápido: el servidor cuenta ese segundo. Apuntar da muchos más puntos que lanzar sin parar.

Un impulso te lleva hacia donde caminas, tres veces más rápido, durante un cuarto de segundo. Si estás quieto, va hacia el ratón, o hacia donde miras. La barra bajo tus pies se llena en 4 segundos, y entonces puedes repetirlo. Las rocas y los troncos te paran igual, y puedes lanzar la red a la vez.

El botón de arriba a la derecha, o la tecla M, quita los sonidos y la música, y tu navegador lo recuerda.

- Una rana roja vale 1 punto. Una dorada vale 3, y es más rápida y te ve desde más lejos.
- Las ranas saltan cuando te acercas, y después descansan un momento. Ese es el momento de lanzar.
- Una red puede atrapar varias ranas. Basta con medio cuerpo debajo, y cuenta lo que viste cuando cayó, también con una conexión lenta.
- Las rocas, los troncos, los arbustos y los faroles cortan el paso: rodéalos. Las ranas pueden subirse a ellos, y tu red llega hasta allí.
- Sobre las tablas corres, y entre los juncos vas despacio.
- Si hay dos remolinos, uno te lleva al otro. Para usarlo otra vez, sal antes de él.
- La tabla del lado tiene los puntos de esta partida, en orden. Desaparece cuando la partida termina.
- Una partida dura 90 segundos. Después ves quién ha ganado, bailando con una corona sobre la tabla, y el anfitrión puede empezar otra en la misma sala, en otro estanque, con **Play again** (jugar otra vez).

Si se corta tu conexión, tienes 10 segundos para volver, y la página lo intenta sola. No la recargues: te daría un asiento nuevo con 0 puntos. Si pasas 5 minutos sin pulsar nada, pierdes tu asiento.

## Arráncalo en tu ordenador

Necesitas [Blood](https://github.com/anomalyco/blood/releases/tag/v0.0.29) 0.0.29, Python 3 y git. Estos pasos se han probado en Linux.

```bash
./build.sh
out/red-frog
```

En otra terminal:

```bash
python3 -m http.server 8000 --bind 127.0.0.1 --directory out/web
```

Abre <http://localhost:8000>. Para verlo funcionar tú solo, ábrelo en dos ventanas: una crea la sala y la otra entra. `Ctrl` + `C` para cada programa.

Sirve cualquier otro servidor web que use `http://localhost`. Abrir `index.html` como archivo no funciona.

## Juega con amigos

Los demás ordenadores solo pueden conectarse con un certificado. Necesitas además [red-https](https://github.com/DenilsonLab/red-https) en una carpeta al lado de esta, y OpenSSL. Compílalo una vez:

```bash
(cd ../red-https && blood build red_https_cli.main --release -o out/red-https)
```

### En la misma red

> Estos pasos se han probado en un solo ordenador, a través de su dirección de red. Nadie los ha probado todavía con un segundo ordenador ni con un móvil real.

1. Busca la dirección de tu ordenador: `hostname -I` en Linux. Aquí es `192.168.1.20`: escribe la tuya.

   ```bash
   IP=192.168.1.20
   ```

2. Haz un certificado para esa dirección:

   ```bash
   sed "s/IP:127.0.0.1/IP:127.0.0.1,IP:$IP/" ../red-https/scripts/dev-cert.sh | sh -s out/cert
   ```

3. Arranca el servidor de partidas:

   ```bash
   out/red-frog --public --cert out/cert/cert.pem --key out/cert/key.pem
   ```

4. En otra terminal, escribe otra vez `IP=` y arranca la página:

   ```bash
   ../red-https/out/red-https --public --root out/web --cert out/cert/cert.pem --key out/cert/key.pem \
     --csp "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' wss://$IP:9443; require-trusted-types-for 'script'; trusted-types 'none'"
   ```

5. Manda `out/cert/ca.pem` a cada amigo. **No mandes nunca `key.pem`.** Cada aparato tiene que confiar en él antes de jugar: no basta con aceptar el aviso de la página, porque el servidor de partidas no puede mostrar ninguno.
   - Chromium o Chrome en Linux: `mkdir -p ~/.pki/nssdb`, y después `certutil -d sql:$HOME/.pki/nssdb -A -t C,, -n red-frog -i ca.pem`.
   - Windows, macOS, Android, iPhone y Firefox: impórtalo como autoridad de confianza en los ajustes del sistema o del navegador. No los hemos probado.
6. Todos abren `https://192.168.1.20:8443`, con tu dirección.

Si no se abre, mira el cortafuegos de tu ordenador: debe dejar entrar por los puertos 8443 y 9443. El certificado dura 90 días. Al terminar, tus amigos pueden quitarlo de sus aparatos.

### En internet

**Para un servidor pequeño, o que compartes con otros proyectos, usa [un túnel de Cloudflare](SERVER.es.md).** Es menos trabajo y no toca tu servidor web. Lo que sigue es para un servidor propio, con nginx.

> `tests/deploy.mjs` prueba los archivos de [`deploy/`](../deploy) en un solo ordenador: una partida en dos navegadores a través de nginx, y los límites. Los servicios se probaron en una máquina virtual.

Delante va nginx, con el certificado real. La página y el servidor de partidas se quedan detrás, cerrados al exterior. Necesitas un servidor Linux con systemd, nginx y nftables, un dominio, los puertos 80 y 443 abiertos, y un certificado de Let's Encrypt para el dominio.

Escribe tu dominio en lugar de `frogs.example`:

```bash
deploy/pack.sh
../red-https/scripts/dev-cert.sh out/cert
DOMAIN=frogs.example
mkdir -p out/deploy
for f in nginx.conf red-frog.service red-frog-page.service; do sed "s/frogs\.example/$DOMAIN/g" deploy/$f > out/deploy/$f; done
```

```bash
sudo mkdir -p /opt/red-frog /etc/red-frog
(cd out/red-frog-server && sudo cp -r red-frog red-https web lib lib64 /opt/red-frog/)
sudo install -m 644 out/cert/cert.pem out/cert/ca.pem /etc/red-frog/
sudo install -m 600 out/cert/key.pem /etc/red-frog/
sudo cp out/deploy/*.service deploy/frogs.slice /etc/systemd/system/
sudo cp out/deploy/nginx.conf /etc/nginx/conf.d/red-frog.conf
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now red-frog red-frog-page
sudo nginx -t && sudo systemctl reload nginx
sudo nft -f deploy/limits.nft
```

Qué hace cada archivo:

| Archivo | Para qué |
|---|---|
| `nginx.conf` | El certificado, y quién es cada visitante. Pone la página en `/` y las partidas en `/play` |
| `red-frog.service`, `red-frog-page.service` | Arrancan los dos programas con la máquina, y otra vez si terminan. Solo ven `/opt/red-frog`, y no pueden escribir ni conectarse a nada |
| `frogs.slice` | Lo que pueden ocupar los dos: el 60 % de un procesador y 320 MB. En un servidor propio, súbelo |
| `limits.nft` | Como mucho 64 conexiones de cada dirección, también las calladas, que nginx no cuenta |

Antes de hacerlo, ten en cuenta:

- **Carga `limits.nft` después de cada reinicio de la máquina**, o inclúyelo en `/etc/nftables.conf`.
- Hay 20 salas: cambia `--rooms` en `red-frog.service`. Cada dirección puede tener 32 jugadores y 8 salas. Un colegio o una oficina comparten una sola dirección: para más, añade `--per-address 128` a `red-frog.service`, y sube el 64 de `nginx.conf` y el de `limits.nft`.
- Cada jugador ocupa dos conexiones de nginx. Su `worker_connections 768` habitual basta para unos 380 jugadores en cada uno de sus procesos.
- El certificado entre nginx y la página dura 90 días. Antes de eso, ejecuta `dev-cert.sh`, copia otra vez sus tres archivos, reinicia `red-frog-page` y recarga nginx.
- Reiniciar `red-frog` termina las partidas.
- Esto frena a un ordenador que quiera hacer daño, no a miles a la vez. Para eso, pon delante un servicio como Cloudflare.
- Blood y su capa de TLS son jóvenes, y nadie los ha auditado.

## Cambia el juego

Después de cada cambio, ejecuta `./build.sh`, y arranca otra vez `out/red-frog` y la página. Todos deben recargar la página: cada archivo se pide con su hash, así que nadie recibe uno antiguo.

| Para tener | En | Cambia | Por |
|---|---|---|---|
| Partidas de 60 segundos | `pond/pond.blood` | `MATCH: u64 = 90 * 30` | `MATCH: u64 = 60 * 30` |
| Ranas rojas de 2 puntos y doradas de 5 | `pond/pond.blood` | `if f.gold { 3 } else { 1 }` | `if f.gold { 5 } else { 2 }` |
| Más o menos el doble de ranas doradas | `pond/pond.blood` | `p.roll(6) == 0` | `p.roll(3) == 0` |
| Cazadores más rápidos | `pond/pond.blood` | `SPEED: i64 = 40` | `SPEED: i64 = 60` |
| Ranas verdes en el primer aspecto | `client/theme.blood` | `frog: hex(0xd94e4e)` | `frog: hex(0x7ac83e)` |
| Mapas con menos cosas en medio | `pond/map.blood` | `let wanted = 6 + dice.roll(4)` | `let wanted = 2 + dice.roll(3)` |
| Otro texto en un botón | `web/index.html` | `Create a room for friends` | Lo que quieras |

Los colores de los cuatro aspectos, también los de los jugadores y los de la página, están en `client/theme.blood`.

`blood test pond/ client/ --release` comprueba las reglas. Si cambias la duración o los puntos, falla donde está escrito el valor antiguo: pon el nuevo en `pond/pond_tests.blood`.

Para lo demás, como la red, el número de ranas o el de jugadores, mira las tablas de [la skill](../skills/red-frog/SKILL.es.md). También puede usarla un agente de IA.

## Si algo va mal

| Lo que ves | Qué hacer |
|---|---|
| "Can’t reach the match server." (no llega al servidor de partidas) | ¿Está en marcha `out/red-frog`? Con certificados: ¿confía este aparato en `ca.pem`, y tiene `connect-src` tu dirección? |
| Solo el fondo, sin menú | Ábrelo desde un servidor web y no como archivo. Con red-https, revisa la línea de `--csp` |
| "There is no room with that code." (no hay ninguna sala con ese código) | Las salas terminan cuando se van todos, o cuando se para el servidor |
| "That room is full. It holds 8." (la sala está llena) | Crea otra sala |
| "Choose another name. That one has a word we don’t allow." (elige otro nombre) | Usa otro nombre. Si el tuyo es bueno, añádelo a `FINE` en `pond/names.blood` |
| "Too many tries, or too many rooms. Wait a minute." (demasiados intentos o salas) | Demasiados códigos equivocados o salas desde tu dirección, que quizá compartes con otros. Espera, o mira `--per-address` en [la skill](../skills/red-frog/SKILL.es.md) |
| "is the port in use?" (¿está ocupado el puerto?) | El programa ya está en marcha en otra terminal |
| Un nombre con `?` sobre el jugador | Las letras del estanque son solo latinas. El nombre sale bien en la tabla |
