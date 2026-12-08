# Cumplimiento de la rúbrica — Aplicaciones Web Progresivas (IDGS 10.º A/B)

Proyecto: **Órbita Kids** v1.5.0. Cada fila indica dónde está la evidencia. Lo marcado ⚠️ depende de acciones tuyas fuera del código.

## Unidad I · 1.1 Entorno, fundamentos y requisitos técnicos (15 %)

| Requisito (Excelente) | Evidencia |
| --- | --- |
| Entorno profesional: VS Code, Node.js, Git/GitHub, DevTools | `package.json` (`engines: node >=22.13`), ESLint (`npm run lint`), repositorio Git con commits por funcionalidad (`git log`) |
| ⚠️ Repositorio en GitHub | Crea el repositorio y haz `git push` (ver `docs/DESPLIEGUE.md`, paso 1) |
| HTTPS | Cookie `Secure` + `Strict-Transport-Security` tras el proxy del hosting (`TRUST_PROXY=1`); ⚠️ aplica al publicar |
| Diseño responsivo | Etiqueta `viewport`, CSS adaptable (portada, panel y acceso se ven en teléfono y escritorio; capturas en `public/screenshots/`) |
| Instalabilidad | Manifest + service worker; botón «Instalar» con `beforeinstallprompt` |
| Ventajas frente a web tradicional, nativa y multiplataforma | README → «Por qué una PWA…» (tabla comparativa y decisión) |

## Unidad II

### 2.1 App Shell, manifest y renderizado (15 %)

| Requisito | Evidencia |
| --- | --- |
| App Shell separado del contenido | `src/layouts/AppShell.jsx` (barra lateral + encabezado) y pantallas cargadas por partes con `lazy`; `navigateFallback: /index.html` |
| `manifest.json` al 100 % | `vite.config.js` → `name`, `short_name`, `icons` (192, 512, maskable), `start_url`, `theme_color`, `background_color`, `display`, `scope`, `id`, atajos y capturas |
| Estrategia de renderizado justificada | README → «Estrategia de renderizado: CSR» |

### 2.2 Almacenamiento local, REST y sincronización (20 %)

| Requisito | Evidencia |
| --- | --- |
| IndexedDB robusto | `src/state/vault.js`: IndexedDB cifrado con AES-GCM por cuenta |
| Consumo de API REST con `fetch` | `src/state/api.js` (tiempo límite, errores tipificados) → `/api/*` |
| Operaciones offline y sincronización automática | Cola de cambios con id único (`src/state/AppState.jsx`, `optimistic.js`), idempotente en el servidor (`server/changes.js`) |
| **Background Sync** | `src/state/backgroundSync.js` + evento `sync` en `public/sw-extras.js`; prueba real en `tests/e2e/background-sync.py` |

### 2.3 Service Worker, push y APIs del dispositivo (30 %)

| Requisito | Evidencia |
| --- | --- |
| Ciclo de vida del Service Worker | `registerType: 'prompt'`, `cleanupOutdatedCaches`, `skipWaiting` al aceptar, revisión de versión cada hora (`UpdatePrompt.jsx`) |
| Estrategias de caché | Precache (App Shell), **Network First** (`version.json`), **Stale-While-Revalidate** (íconos), **Cache First** (fuentes) — `vite.config.js` |
| Operación offline fluida | Pantallas y fuentes precargadas; datos desde IndexedDB; pantalla «Sin conexión» |
| Notificaciones Push | Push API + VAPID: suscripción guardada (`push_subscriptions`), envío real al generarse un aviso (`server/push.js`), 10 pruebas automáticas |
| APIs del dispositivo | **Cámara** (`getUserMedia` + jsQR) para leer el QR del grupo (`src/pages/teacher/Groups.jsx`); notificaciones; almacenamiento (`navigator.storage.estimate`) |

### 2.4 Lighthouse, pruebas y publicación (20 %)

| Requisito | Evidencia |
| --- | --- |
| Lighthouse > 90 % | Local: móvil 98/100/100/100, escritorio 100/100/100/100 (`docs/lighthouse/`, `docs/REPORTE-PRUEBAS.md`) |
| Informe de pruebas | `docs/REPORTE-PRUEBAS.md` (23 pruebas de API + prueba E2E) |
| ⚠️ Publicada en hosting HTTPS público | Configurada para Render y Fly.io (`render.yaml`, `fly.toml`, `Dockerfile`); falta que la publiques y pegues aquí la URL: `https://________` |
| Instalación y actualización vía Service Worker | Flujo «Hay una versión nueva» (pantalla 14); ⚠️ demuéstralo en la URL pública (paso 5 de `docs/DESPLIEGUE.md`) |
| ⚠️ Lighthouse sobre la URL pública | `npm run lighthouse -- https://TU-URL` |

## Criterios complementarios (Saber / Hacer / Ser)

Documentación técnica (README, `docs/`), código organizado y comentado, pruebas automatizadas y trazabilidad en Git. Las evidencias de asistencia y entrega puntual dependen de tu equipo.
