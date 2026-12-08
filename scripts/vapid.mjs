// Genera un par de llaves VAPID para las notificaciones push: npm run vapid
// Guarda la pública y la privada como variables de entorno en el hosting (VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY).
import * as webPush from 'web-push'

const { publicKey, privateKey } = webPush.generateVAPIDKeys()
console.log(`VAPID_PUBLIC_KEY=${publicKey}\nVAPID_PRIVATE_KEY=${privateKey}\n\nLa privada es secreta: no la subas a GitHub.`)
