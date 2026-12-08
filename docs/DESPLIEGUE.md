# Publicar Órbita Kids con HTTPS

La app es **un solo servicio Node** (Express sirve la PWA compilada y la API, SQLite guarda los datos), así que se publica en un hosting que ejecute Node o Docker. Netlify, Vercel y Firebase Hosting solo sirven sitios estáticos: la PWA se vería, pero sin API no habría acceso ni sincronización. **Render** y **Fly.io** dan URL pública con HTTPS gratis y están ya configurados en el repositorio.

## Opción A · Render (la más sencilla)

1. Sube el proyecto a GitHub (`git remote add origin <URL> && git push -u origin main`).
2. En <https://render.com> → **New → Blueprint** → elige el repositorio. Render lee `render.yaml` y construye el `Dockerfile`.
3. En el panel del servicio → **Environment**, pega las llaves del push (genéralas en tu computadora con `npm run vapid`):
   - `VAPID_PUBLIC_KEY`
   - `VAPID_PRIVATE_KEY`
   - `VAPID_SUBJECT` = `mailto:tu-correo@…`
4. Abre `https://orbita-kids.onrender.com` (o la URL que te asigne). Comprueba `https://…/api/health`.

Notas del plan gratuito: el servicio se duerme tras 15 min sin uso (la primera visita tarda unos segundos) y la base de datos es temporal; al reiniciar se vuelve a crear con los datos de demostración. Para conservar datos, usa un plan con disco y cambia `DB_PATH` a la ruta del disco.

## Opción B · Fly.io (con disco persistente)

```bash
fly launch --no-deploy --copy-config
fly volumes create orbita_data --size 1
fly secrets set VAPID_PUBLIC_KEY=… VAPID_PRIVATE_KEY=… VAPID_SUBJECT=mailto:tu-correo@…
fly deploy
```

## Variables de entorno

| Variable | Para qué |
| --- | --- |
| `TRUST_PROXY=1` | Obligatoria detrás de un hosting: confía en el proxy HTTPS, así la cookie de sesión es `Secure`, se envía `Strict-Transport-Security` y el límite de intentos usa la IP real |
| `DEMO_MODE=1` | Mantiene las cuentas y atajos de demostración (`0` los apaga) |
| `DB_PATH` | Archivo SQLite (en un disco persistente si quieres conservar datos) |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` | Notificaciones push. Sin ellas, en demostración se generan y se guardan en la base (se pierden si la base es temporal) |
| `PORT` | Puerto (el hosting lo define) |

## Después de publicar: lista de verificación

1. **Instalación:** abre la URL en Chrome/Edge → icono «Instalar» en la barra → la app se abre en su ventana.
2. **Sin conexión:** DevTools → Application → Service Workers → marca *Offline* y recarga: la app abre y muestra tus grupos.
3. **Background Sync:** inicia sesión, desconecta la red, cambia una preferencia (Perfil), cierra la app, vuelve a conectar: el cambio llega al servidor (Sincronización → *Confirmados recientemente*).
4. **Push:** Perfil → **Activar** → **Probar notificación**.
5. **Actualización:** publica una versión nueva (sube `version` en `package.json` y haz push); la app instalada muestra «Hay una versión nueva».
6. **Lighthouse:** `npm run lighthouse -- https://TU-URL` y guarda los informes de `docs/lighthouse/` en el entregable.
