# Guía de Frog Hunt

[English](GUIDE.md) · **Español**

Cómo se juega, cómo arrancarlo en tu ordenador, cómo jugar con amigos y cómo cambiarlo. El juego está en inglés: aquí tienes qué significa cada botón.

## Cómo se juega

1. Escribe tu nombre, de hasta 12 letras, y elige **Create a room** (crear una sala).
2. Manda a tus amigos las 4 letras de la sala, o el enlace de **Copy link** (copiar enlace). Ellos escriben el código y eligen **Join** (entrar).
3. Con dos jugadores o más, cualquiera puede elegir **Start** (empezar). Antes puedes pasear y probar la red.

| | Ordenador | Móvil |
|---|---|---|
| Moverte | Flechas, o W A S D | El círculo de la izquierda |
| Lanzar la red | Barra espaciadora | El botón **Net** |

La red cae delante de ti, donde está el círculo de puntos, y tarda un segundo en estar lista otra vez. El círculo vuelve a salir cuando lo está.

- Una rana verde vale 1 punto. Una dorada vale 3, y es más rápida y te ve desde más lejos.
- Las ranas saltan cuando te acercas, y después descansan un momento. Ese es el momento de lanzar.
- Una red puede atrapar varias ranas.
- Una partida dura 90 segundos. Después ves quién ha ganado, y **Play again** (jugar otra vez) empieza otra en la misma sala. **Leave** es salir.

Si se corta tu conexión, tienes 10 segundos para volver, y la página lo intenta sola. No la recargues: te daría un asiento nuevo con 0 puntos.

## Arráncalo en tu ordenador

Necesitas [Blood](https://github.com/anomalyco/blood/releases/tag/v0.0.29) 0.0.29, Python 3, y acceso con git a [red-sync](https://github.com/DenilsonLab/red-sync), que es privado. Estos pasos se han probado en Linux.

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

Los demás ordenadores solo pueden conectarse con un certificado. Necesitas además [red-https](https://github.com/DenilsonLab/red-https), también privado, en una carpeta al lado de esta, y OpenSSL. Compílalo una vez:

```bash
(cd ../red-https && blood build red_https.main --release -o out/red-https)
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
     --csp "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' wss://$IP:9443"
   ```

5. Manda `out/cert/ca.pem` a cada amigo. **No mandes nunca `key.pem`.** Cada aparato tiene que confiar en él antes de jugar: no basta con aceptar el aviso de la página, porque el servidor de partidas no puede mostrar ninguno.
   - Chromium o Chrome en Linux: `mkdir -p ~/.pki/nssdb`, y después `certutil -d sql:$HOME/.pki/nssdb -A -t C,, -n red-frog -i ca.pem`.
   - Windows, macOS, Android, iPhone y Firefox: impórtalo como autoridad de confianza en los ajustes del sistema o del navegador. No los hemos probado.
6. Todos abren `https://192.168.1.20:8443`, con tu dirección.

Si no se abre, mira el cortafuegos de tu ordenador: debe dejar entrar por los puertos 8443 y 9443. El certificado dura 90 días. Al terminar, tus amigos pueden quitarlo de sus aparatos.

### En internet

> Probado solo en un ordenador, con un dominio inventado. Nadie lo ha puesto todavía en internet.

Necesitas un servidor con un dominio y un certificado real para él, como uno de Let's Encrypt. Con uno real, nadie tiene que confiar en nada. Abre los puertos 443 y 9443, y escribe tu dominio y dónde está tu certificado:

```bash
out/red-frog --public --cert fullchain.pem --key privkey.pem
```

```bash
../red-https/out/red-https --public --port 443 --root out/web --cert fullchain.pem --key privkey.pem \
  --csp "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' wss://frogs.example:9443"
```

Antes de hacerlo, ten en cuenta:

- El puerto 443 necesita permiso del sistema. Sin él, usa el 8443 y escríbelo en la dirección.
- Los certificados se leen al arrancar. Cuando se renueve el tuyo, reinicia los dos programas. Eso termina las partidas.
- Cualquiera que tenga la dirección puede crear salas, y no hay un límite por persona.
- Blood y su capa de TLS son jóvenes, y nadie los ha auditado.

## Cambia el juego

Después de cada cambio, ejecuta `./build.sh`, y arranca otra vez `out/red-frog` y la página. Todos deben recargar la página.

| Para tener | En | Cambia | Por |
|---|---|---|---|
| Partidas de 60 segundos | `pond/pond.blood` | `MATCH: u64 = 90 * 30` | `MATCH: u64 = 60 * 30` |
| Ranas verdes de 2 puntos y doradas de 5 | `pond/pond.blood` | `if f.gold { 3 } else { 1 }` | `if f.gold { 5 } else { 2 }` |
| Más o menos el doble de ranas doradas | `pond/pond.blood` | `p.roll(6) == 0` | `p.roll(3) == 0` |
| Cazadores más rápidos | `pond/pond.blood` | `SPEED: i64 = 40` | `SPEED: i64 = 60` |
| Ranas rojas en lugar de verdes | `client/draw.blood` | `c(122, 200, 62), c(196, 240, 130), c(28, 78, 36)` | `c(230, 90, 60), c(255, 170, 140), c(90, 20, 20)` |
| Otro texto en un botón | `web/index.html` | `Create a room` | Lo que quieras |
| Una página más oscura alrededor del estanque | `web/style.css` | `--deep: #1a5c68` | `--deep: #0d3038` |

El color de cada jugador está en dos sitios, y los dos deben ser iguales: `RIBBONS` en `client/draw.blood`, y `RIBBONS` en `web/game.js`.

`blood test pond/ client/` comprueba las reglas. Si cambias la duración o los puntos, falla donde está escrito el valor antiguo: pon el nuevo en `pond/pond_tests.blood`.

Para lo demás, como la red, el número de ranas o el de jugadores, mira las tablas de [la skill](../skills/red-frog/SKILL.es.md). También puede usarla un agente de IA.

## Si algo va mal

| Lo que ves | Qué hacer |
|---|---|
| "Can’t reach the match server." (no llega al servidor de partidas) | ¿Está en marcha `out/red-frog`? Con certificados: ¿confía este aparato en `ca.pem`, y tiene `connect-src` tu dirección? |
| Solo el fondo, sin menú | Ábrelo desde un servidor web y no como archivo. Con red-https, revisa la línea de `--csp` |
| "There is no room with that code." (no hay ninguna sala con ese código) | Las salas terminan cuando se van todos, o cuando se para el servidor |
| "That room is full. It holds 8." (la sala está llena) | Crea otra sala |
| "is the port in use?" (¿está ocupado el puerto?) | El programa ya está en marcha en otra terminal |
| Un nombre con `?` sobre el jugador | Las letras del estanque son solo latinas. El nombre sale bien en la lista de arriba |
