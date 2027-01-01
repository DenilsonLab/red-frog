# Pon Red Frog Hunt en un servidor pequeño

[English](SERVER.md) · **Español**

Para un servidor que compartes con otros proyectos. El juego entra aparte, con un límite, y se quita con un comando. Un túnel de Cloudflare trae a los jugadores.

```
players ──► Cloudflare ──► tunnel ──► page (red-https)
                              └─────► matches (red-frog)
```

- **No se abre ningún puerto**, y tu servidor web no se toca: el túnel llama hacia fuera. Nadie ve la dirección de tu servidor.
- **Como mucho ocupa** el 60 % de un procesador, 320 MB de memoria y 20 salas (160 jugadores). En reposo usa unos 15 MB. Cuando el servidor está ocupado, tus otros proyectos van primero.
- **Está aparte.** El juego y la página no pueden ver los archivos ni los programas de los demás, escribir en el disco ni conectarse a nada.

Necesitas:

- un servidor con systemd, en x86-64 (Intel o AMD), con Ubuntu 22.04, Debian 12 o más nuevo,
- un dominio en Cloudflare. Basta el plan gratis.

## 1. Haz el paquete

En tu ordenador, con lo que pide [la guía](GUIDE.es.md#juega-con-amigos) y red-https en la carpeta de al lado:

```bash
deploy/pack.sh
```

Crea `out/red-frog-server.tar.gz`, de unos 5 MB. En el servidor no se compila nada.

## 2. Prepara Cloudflare

Aquí la dirección es `frogs.example`: escribe la tuya.

1. En el [panel](https://dash.cloudflare.com/?to=/:account/tunnels), **Networking → Tunnels**, crea un túnel llamado `red-frog`.
2. Añádele dos rutas, en este orden, las dos para `frogs.example`:

   | Path | Service | Más ajustes |
   |---|---|---|
   | `^/play$` | `http://127.0.0.1:19443` | |
   | (vacío) | `https://127.0.0.1:18443` | Origin server name: `localhost`. Certificate authority pool: `/cert.pem` |

3. En tu dominio, **Rules → Redirect Rules**, manda `http://frogs.example` a `https://frogs.example`.
4. Copia el token del túnel, en su pestaña **Overview**. Es una contraseña: quien lo tenga puede responder en lugar de tu servidor.

## 3. Instala

Copia el paquete al servidor, desde tu ordenador:

```bash
scp red-frog-server.tar.gz root@YOUR_SERVER:
```

En el servidor:

```bash
tar xzf red-frog-server.tar.gz
```

```bash
cd red-frog-server && sudo ./install.sh frogs.example
```

Pide el token, descarga `cloudflared` de Cloudflare y comprueba cada parte. Al final dice `Play on https://frogs.example`.

Si se para a la mitad, ejecútalo otra vez: sigue con lo que haya.

## Ponlo al día

Haz el paquete otra vez y repite el paso 3: cópialo, descomprímelo y ejecuta `install.sh` con la misma dirección. Conserva el token y tus límites, y no toca Cloudflare. Las partidas de ese momento terminan. Quien tenga la página abierta debe recargarla.

## Cuídalo

| Para | Ejecuta |
|---|---|
| Ver si funciona | `systemctl status 'red-frog*'` |
| Ver cuánto usa | `systemd-cgtop frogs.slice` |
| Leer sus mensajes | `journalctl -u red-frog -u red-frog-page -u red-frog-tunnel -n 50` |
| Arrancarlo otra vez. Termina las partidas | `sudo systemctl restart red-frog` |
| Pararlo todo | `sudo systemctl stop red-frog red-frog-page red-frog-tunnel` |
| Cambiar el token | `sudo rm /etc/red-frog/token`, y otra vez `install.sh` |
| Quitarlo | `sudo ./install.sh --remove`. Luego borra el túnel y su dirección en Cloudflare |

### Cambia los límites

```bash
sudo systemctl edit frogs.slice
```

Escribe solo lo que cambia, por ejemplo un procesador entero:

```ini
[Slice]
CPUQuota=100%
```

Para las salas, o los jugadores de una misma dirección, ejecuta `sudo systemctl edit red-frog`. La línea vacía hace falta:

```ini
[Service]
ExecStart=
ExecStart=/red-frog --port 19443 --proxy 127.0.0.1 --rooms 40 --per-address 128
```

Después, `sudo systemctl restart red-frog`. Estos cambios se conservan al actualizar.

## Si algo va mal

| Lo que ves | Qué hacer |
|---|---|
| `port 18443 is taken by another program` | Mira cuál es: `sudo ss -ltnp 'sport = :18443'` |
| `the tunnel doesn't connect` | ¿Es correcto el token? ¿Algún cortafuegos cierra la salida al puerto 7844? |
| El navegador dice error 1033 o 530 | El túnel está caído: `systemctl status red-frog-tunnel` |
| El navegador dice error 502 | La página está caída, o la segunda ruta no está como en el paso 2 |
| "Can’t reach the match server." (no llega al servidor de partidas) | La primera ruta no está como en el paso 2, o no es la primera |
| "The server is full" (servidor lleno), o partidas a tirones | Llegó a su límite: mira [Cambia los límites](#cambia-los-límites) |

## Qué se probó y qué no

Se instaló en máquinas virtuales con Ubuntu 22.04, Ubuntu 24.04 y Debian 12, con 2 procesadores y 1 GB: los límites, el aislamiento, una partida en dos navegadores y quitarlo. Allí no se pudo probar la conexión del túnel, ni cuánto procesador necesita `cloudflared` con muchos jugadores.

- El juego no puede conectarse a nada. El túnel sí: necesita internet, y también llega por la red a los otros programas del servidor. Quien controle tu cuenta de Cloudflare puede usar eso.
- Todos los programas del servidor comparten un solo Linux. Para más separación que esta, usa otro servidor.
