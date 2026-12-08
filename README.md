# Órbita Kids · PWA web + backend (v1.5.0)

Versión web (React + Vite) del prototipo de Figma **Orbita Kids V1 → 06 · Web · Prototipo**: sitio público, acceso, app de escritorio instalable, espacio docente, espacio de institución, trabajo sin conexión y cuenta. 35 pantallas y 53 estados, más un **backend en Node (Express + SQLite)** que guarda los datos, valida el acceso y recibe la cola de cambios hechos sin conexión.

## Cómo correrla

Requiere **Node 22.13 o más reciente** (usa el SQLite que ya trae Node; no hay que instalar una base de datos).

```bash
npm install
npm run dev        # frontend http://localhost:5173 + API http://localhost:3001 (sin service worker)
npm run preview    # compila y sirve la PWA + API en http://localhost:4173 (aquí sí es instalable y offline)
npm start          # igual que preview, sin volver a compilar (después de npm run build)
npm test           # pruebas de la API (base de datos en memoria)
npm run db:reset   # borra la base de demostración; se vuelve a crear al arrancar
npm run lint
npm run lighthouse # auditoría Lighthouse móvil + escritorio (guarda los informes en docs/lighthouse)
npm run vapid      # genera llaves VAPID para las notificaciones push en producción
```

Para probar la instalación y el modo sin conexión usa `npm run preview` y ábrela en Chrome o Edge.

## Arquitectura

```text
Navegador (frontend)                                      Servidor (backend)
┌──────────────────────────────────────────┐   /api      ┌───────────────────────────────┐
│ React + React Router (pantallas)         │ ──────────▶ │ Express (server/app.js)       │
│ AppState: sesión, datos, cola de cambios │  JSON +     │  · /api/auth/*  acceso        │
│ IndexedDB cifrado por cuenta (vault.js)  │  cookie     │  · /api/data    datos por rol │
│ Service worker: guarda la app (offline)  │  httpOnly   │  · /api/sync    cola de cambios│
└──────────────────────────────────────────┘             │ SQLite (server/data/*.sqlite) │
                                                         └───────────────────────────────┘
```

- **El service worker es frontend**: corre en el navegador y solo guarda la app (JS, CSS, HTML, íconos y fuentes) para abrirla sin red. Nunca responde las rutas `/api`.
- **Datos sin conexión**: lo que llega de `/api/data` y la cola de cambios se guardan en IndexedDB **cifrados con AES-256-GCM**. Cada cuenta tiene su propia llave, que entrega el servidor al iniciar sesión y se guarda como llave no exportable. Al cerrar sesión la llave se borra; si quedaban cambios pendientes, siguen cifrados en el equipo y se envían la próxima vez que entra esa misma cuenta.
- **Cola de cambios**: todo cambio (publicar una actividad, asignar un refuerzo, aprobar a un docente…) recibe un id `chg-xxxxxx` y entra a la cola. Con red se envía enseguida; sin red espera y se envía solo al reconectar. El servidor guarda cada id: si un cambio llega dos veces, no lo aplica dos veces.
- **Seguridad**: contraseñas con `scrypt`; sesión en cookie `httpOnly` + `SameSite=Lax` (el token se guarda en la base solo como SHA-256); bloqueo 15 min tras 3 intentos; verificación en dos pasos; protección CSRF (origen + JSON); límite de intentos por IP; cabeceras de seguridad y CSP; cada cambio valida que el grupo, estudiante o docente pertenezca a quien lo envía.

## Cuentas de demostración

| Cómo entrar | Resultado |
| --- | --- |
| `ana.rios` / `orbita` o «Continuar con Google» → ana.rios | Docente (Mtra. Ana) |
| `laura.mendez` / `orbita` → código `246810` | Dos pasos → elegir espacio (docente o institución) |
| `luna.m` / `orbita` o la cuenta de estudiante en Google | 07a · Cuenta de estudiante |
| nuevo.docente en Google → «Solicitar acceso» | 07b · Sin rol → 07c · la solicitud le llega a la dirección |
| 3 contraseñas incorrectas | 07d · Cuenta bloqueada 15 minutos (`npm run db:reset` para desbloquear) |
| `/invitacion` | 10 · Aceptar invitación de Raúl Domínguez (Google, Microsoft o contraseña nueva) |

Atajos: `/demo/docente` y `/demo/institucion` abren una sesión de demostración; aceptan `?to=/ruta`. El proveedor de Google/Microsoft y los atajos están **simulados** y solo existen en modo demostración (`DEMO_MODE=0` los apaga); en producción se valida el `id_token` del proveedor (OIDC).

## API

| Método y ruta | Para qué |
| --- | --- |
| `GET /api/health` | Estado del servidor y la base (lo usa la app para saber si hay conexión) |
| `POST /api/auth/login` · `/verify` · `/resend` · `/sso` · `/logout` | Contraseña, dos pasos, proveedor simulado y cierre de sesión |
| `GET /api/auth/me` · `GET /api/auth/sessions` · `POST /api/auth/sessions/revoke` | Sesión actual y sesiones abiertas en otros equipos |
| `POST /api/auth/recover` · `/access-request` | Recuperar contraseña y pedir acceso |
| `GET /api/invitations/:token` · `POST …/accept` · `POST …/reject` | Invitaciones a docentes |
| `GET /api/data` | Todo lo que la cuenta puede ver (docente y/o institución) |
| `POST /api/sync` | Recibe la cola `{ changes: [{ id, type, payload }] }` y devuelve resultados + datos frescos |
| `POST /api/contact` · `GET /api/schools` | Formulario del sitio y directorio de escuelas |
| `GET /api/push/key` · `POST /api/push/subscribe` · `/unsubscribe` · `/status` · `/test` | Notificaciones push: llave pública VAPID, alta y baja de este dispositivo, estado y envío de prueba |

## Pantallas y rutas

| Figma | Ruta |
| --- | --- |
| 01 Portada · 02 Planes · 03a/b Solicitar información · 35a/b/c Explorar sin cuenta | `/` · `/planes` · `/contacto` · `/explorar` |
| Privacidad · Términos · Estado del servicio · 404 (nuevas) | `/privacidad` · `/terminos` · `/estado` · cualquier ruta desconocida |
| 04a/b/c Iniciar sesión · 05 Proveedor · 06 Institución | `/login` · `/login/google` · `/login/microsoft` · `/login/institucion` |
| 07a–d Estados · 07e Recuperar · 08a/b Dos pasos · 09 Espacio · 10 Invitación | `/acceso/:estado` · `/recuperar` · `/login/verificacion` · `/espacio` · `/invitacion` |
| 11a/b Instalar · 12 Primer arranque · 13 Navegadores · 14 Versión nueva | `/instalar` · `/bienvenida` · `/instalar/navegadores` · aviso automático |
| 15a/b/c Inicio docente · 16 Mis grupos · 17a/b Grupo · 18 Estudiante | `/docente` · `/docente/grupos` · `/docente/grupos/2a` · `/docente/estudiantes/diego-l` |
| 19a/b/c Crear actividad · 20 Actividades · 21 Resultados · 22 Avisos | `/docente/actividades/nueva` · `/docente/actividades` · `/docente/resultados` · `/docente/avisos` |
| 23 Institución · 24a/b Docentes · 25a/b Grupos y códigos | `/institucion` · `/institucion/docentes` · `/institucion/grupos` |
| 26 Licencia · 27 Reportes · 28 Configuración | `/institucion/licencia` · `/institucion/reportes` · `/institucion/configuracion` |
| 29 Sin conexión · 30 Sincronización | `/docente/sin-conexion` · `/docente/sincronizacion` |
| 31 Perfil · 32 Seguridad · 33 Ayuda · 34 Cerrar sesión | `/cuenta/perfil` · `/cuenta/seguridad` · `/cuenta/ayuda` · `/cuenta/cerrar-sesion` |

## Qué hace como PWA

- **Instalable** (`vite-plugin-pwa`): manifiesto con íconos, atajos y `window-controls-overlay`. El botón «Instalar» usa el diálogo real del navegador (`beforeinstallprompt`); si no está disponible, lleva a los pasos por navegador.
- **Sin conexión**: el service worker precarga la app, cada pantalla (se descargan por partes) y las fuentes (también precargadas). Los datos de la cuenta se leen de IndexedDB cifrado, así que la app abre y muestra tus grupos aunque no haya Internet. En Sincronización hay un interruptor «Simular sin conexión» para la demostración.
- **Conexión real**: además de `navigator.onLine`, la app consulta `/api/health` (cada 30 s con red y cada 5 s sin ella), porque en las escuelas es común tener Wi-Fi sin Internet.
- **Actualizaciones**: con `registerType: 'prompt'`, cuando hay una versión nueva aparece la pantalla 14 y tú decides cuándo actualizar.
- **Primer arranque**: la app instalada abre `/app`, que muestra la bienvenida (12) la primera vez.

## Por qué una PWA (y no web tradicional, app nativa o multiplataforma)

| | Web tradicional | App nativa (Android/iOS) | Multiplataforma (Flutter, React Native) | **Esta PWA** |
| --- | --- | --- | --- | --- |
| Código | Uno | Uno por sistema (Kotlin + Swift) | Uno, con puente nativo | **Uno (HTML/JS/React)** |
| Instalación | No | Tienda (revisión, cuenta de desarrollador) | Tienda | **Desde el navegador, sin tienda** |
| Sin conexión | No | Sí | Sí | **Sí** (service worker + IndexedDB cifrado) |
| Notificaciones push | No | Sí | Sí | **Sí** (Push API + VAPID) |
| Actualizaciones | Al recargar | El usuario descarga desde la tienda | Igual que nativa | **Automáticas**, con aviso de versión nueva |
| Cámara y otros dispositivos | Limitado | Completo | Completo | **Suficiente** (cámara para leer el QR del grupo) |
| Costo y tiempo | Bajo | Alto | Medio | **Bajo** |

Decisión: Órbita Kids es un panel para docentes y direcciones que se usa en computadora y teléfono, en escuelas donde el Wi-Fi falla. Necesita abrir sin Internet, guardar cambios y enviarlos después, avisar y actualizarse sola; todo eso lo da una PWA sin pasar por una tienda y con un solo código. Una app nativa no aporta nada que esta necesite y multiplicaría el mantenimiento. Límite conocido: en iOS el push y Background Sync son más restringidos, por eso la app conserva el reintento mientras está abierta.

## Estrategia de renderizado: CSR

La app usa **renderizado en el cliente (CSR)** con React + Vite. Razones:

- Casi toda la app es **privada y personalizada** (grupos, resultados, estudiantes): no hay contenido público que un buscador deba indexar, así que SSR/ISR no aportan SEO donde importa.
- Debe **abrir sin conexión**: el App Shell (HTML + JS + CSS) se precarga en el service worker y se pinta desde caché; los datos salen de IndexedDB. Con SSR cada pantalla dependería del servidor.
- El sitio público (portada, planes, contacto) es pequeño: va en el paquete principal para evitar descargas en cadena, y las demás pantallas se cargan por partes (`lazy`). Resultado medido: LCP de 0.8 s en móvil simulado.
- Si en el futuro el sitio público necesitara posicionarse, se podría **prerenderizar solo esas rutas (SSG/ISR)** sin tocar el panel.

## Background Sync (sincronización en segundo plano)

1. Sin red, cada cambio entra a la cola cifrada (IndexedDB) y la app pide `registration.sync.register('orbita-sync')` (`src/state/backgroundSync.js`).
2. Cuando vuelve la conexión, el navegador despierta el service worker (`public/sw-extras.js`) **aunque la app esté cerrada**.
3. Si hay una ventana visible, el service worker le avisa y ella sincroniza. Si no, **el service worker mismo** comprueba la sesión (`/api/auth/me`), descifra la cola de esa cuenta con la llave guardada, la envía a `/api/sync`, guarda la respuesta y avisa con una notificación.
4. Si falla la red, lanza un error y el navegador **reintenta solo**. Como cada cambio tiene un id único, nunca se aplica dos veces.
5. Navegadores sin Background Sync (Safari, Firefox): la app sigue enviando la cola al reconectar mientras está abierta (eventos `online`, comprobación a `/api/health` cada 5 s sin red).

Verificado en Chromium real (`tests/e2e/background-sync.py`): cambio hecho sin conexión → app cerrada → evento `sync` → el cambio llega al servidor.

## Notificaciones push

- **Suscripción:** en Perfil → «Notificaciones push» se pide permiso, se suscribe con la llave VAPID y se guarda en el servidor (`push_subscriptions`).
- **Envío real:** cuando algo genera un aviso (por ejemplo, un docente solicita un grupo o pide acceso), el servidor envía un push a todos los dispositivos de la dirección (`server/push.js`) y el service worker lo muestra y abre la pantalla correcta al tocarlo. Se respeta la preferencia «notificaciones de escritorio».
- **Seguridad:** solo se aceptan endpoints de Google, Mozilla y Apple; las suscripciones caducadas (404/410) se borran solas; las llaves VAPID salen de variables de entorno (`npm run vapid`) o, en demostración, se generan una vez y se guardan en la base.

## Publicación en producción (HTTPS)

Pasos completos en [`docs/DESPLIEGUE.md`](docs/DESPLIEGUE.md). Resumen: el repositorio incluye `Dockerfile`, `render.yaml` (Render) y `fly.toml` (Fly.io). Detrás del proxy HTTPS del hosting basta `TRUST_PROXY=1` para que la cookie de sesión sea `Secure` y se envíe `Strict-Transport-Security`.

## Auditoría Lighthouse y pruebas

- `npm run lighthouse -- https://TU-URL` genera los informes (JSON + HTML) en `docs/lighthouse/`. Medición local de esta versión: móvil **98 / 100 / 100 / 100** y escritorio **100 / 100 / 100 / 100** (Rendimiento / Accesibilidad / Buenas prácticas / SEO). Repite la auditoría sobre la URL pública y guarda ese informe.
- `npm test`: 23 pruebas de la API (acceso, sincronización idempotente, CSRF, suscripciones push, envío de avisos, llaves VAPID). Detalle y resultados en [`docs/REPORTE-PRUEBAS.md`](docs/REPORTE-PRUEBAS.md).
- Cumplimiento punto por punto de la rúbrica: [`docs/CUMPLIMIENTO-RUBRICA.md`](docs/CUMPLIMIENTO-RUBRICA.md).

## Estructura

```text
server/            backend (Node + Express + SQLite)
  index.js         arranque (puerto 3001 en desarrollo, 4173 sirviendo dist/)
  app.js           rutas de la API, cookies, CSRF, cabeceras de seguridad
  db.js            esquema de la base de datos
  seed.js          datos iniciales (los del prototipo de Figma)
  data.js          arma los datos que ve cada rol
  changes.js       tipos de cambio que acepta /api/sync y sus validaciones
  security.js      scrypt, tokens, cookies, límites de intentos
  push.js          notificaciones push (VAPID, suscripciones, envío)
  api.test.js      pruebas de la API (npm test)
  push.test.js     pruebas de las notificaciones push
src/               frontend (React)
  assets/icons/    141 íconos exportados de «Web · Biblioteca de íconos»
  components/      Icon, Dialog, AppSearch, Splash, LineChart, UpdatePrompt, …
  layouts/         SiteLayout (sitio + footer) y AppShell (barra lateral + encabezado)
  pages/           site, auth, install, teacher, institution, shared, account
  data/catalog.js  etiquetas de la interfaz y tabla de planes
  state/           AppState (sesión, datos, cola), api.js, vault.js (IndexedDB cifrado),
                   optimistic.js (cambios al instante), backgroundSync.js, push.js, preferences.js, format.js
public/sw-extras.js  código del service worker: push + Background Sync
scripts/           lighthouse.mjs · vapid.mjs
docs/              despliegue, cumplimiento de la rúbrica, reporte de pruebas, informes Lighthouse
tests/e2e/         prueba en Chromium real de Background Sync
```

Los datos son de demostración. La base de datos se crea sola en `server/data/orbita.sqlite` la primera vez que arranca el servidor.
