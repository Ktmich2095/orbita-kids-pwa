# Reporte de pruebas y auditoría — Órbita Kids v1.5.0

Fecha: 8 de diciembre de 2026 · Entorno: Node 22, Chromium 1243 (headless), servidor local (`npm start`).

## 1. Pruebas automáticas de la API (`npm test`)

**23 de 23 pasan.** Usan una base SQLite en memoria.

| Grupo | Qué comprueba |
| --- | --- |
| Acceso (5) | Contraseña incorrecta y bloqueo a la 3.ª; docente recibe su llave de datos; dirección pasa por dos pasos; estudiantes no entran al panel; cerrar sesión invalida la cookie |
| Datos (2) | Cifras del grupo 2.º A y de la licencia coinciden con el diseño |
| Sincronización (4) | El mismo cambio enviado dos veces se aplica una vez; cambios fuera del rol y de grupos ajenos se rechazan; aprobar una solicitud cambia la plantilla |
| Protecciones (2) | Rechaza escrituras desde otro origen (CSRF); formulario de contacto valida y entrega folio |
| Suscripciones push (5) | Exige sesión; entrega la llave VAPID; guarda y borra la suscripción; rechaza servicios push no permitidos; ignora endpoints con puerto o credenciales |
| Envío push (3) | Un aviso genera push a los dispositivos de la dirección; un cambio repetido no envía de nuevo; la prueba envía y deja el dispositivo suscrito |
| Llaves VAPID (2) | Se generan una vez y se conservan; sin llaves en producción el push queda apagado |

`npm run lint` sin advertencias.

## 2. Prueba en navegador real: Background Sync (`tests/e2e/background-sync.py`)

| Paso | Resultado |
| --- | --- |
| Service worker activo y controlando la página | ✔ |
| Cambio hecho **sin conexión** desde la interfaz (Perfil → preferencia) | ✔ queda en la cola cifrada de IndexedDB (`ana:queue`) |
| Se cierra la ventana de la app (`about:blank`) y vuelve la red | ✔ |
| El navegador dispara el evento `sync` (`orbita-sync`) | ✔ el **service worker** descifra la cola y envía a `/api/sync` |
| El servidor registra el cambio | ✔ `chg-… update-preferences applied`; la preferencia quedó guardada |

Limitación del entorno: el Chromium sin interfaz de las pruebas rechaza *registrar* el sync (`Background Sync is disabled`), por eso el evento se dispara con DevTools Protocol (`ServiceWorker.dispatchSyncEvent`). El registro (`sync.register`) está en el código y funciona en Chrome/Edge de escritorio y Android; repite la comprobación manual del punto 3 de `docs/DESPLIEGUE.md` en tu navegador.

## 3. Lighthouse 13.7 (servidor local, portada `/`)

| Perfil | Rendimiento | Accesibilidad | Buenas prácticas | SEO | LCP | TBT | CLS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Móvil (simulado 4G lento, CPU ×4) | **98** | **100** | **100** | **100** | 0.8 s | 160 ms | 0 |
| Escritorio | **100** | **100** | **100** | **100** | 0.2 s | 0 ms | 0 |

Informes completos: `docs/lighthouse/inicio-mobile.report.html` y `inicio-desktop.report.html`.

Optimizaciones aplicadas (antes: Rendimiento 67 en móvil, LCP 4.3 s):
- Compresión gzip en el servidor (el JS principal baja de ~380 KB a ~120 KB).
- Portada incluida en el paquete principal (se elimina una descarga en cadena).
- Fuentes críticas precargadas (`<link rel="preload">`).
- Aviso de actualización y registro del service worker cargados cuando el navegador queda libre.
- `robots.txt` real (antes devolvía la portada) → SEO 100.

**Pendiente de tu parte:** repetir `npm run lighthouse -- https://TU-URL` sobre la URL pública y guardar ese informe.
