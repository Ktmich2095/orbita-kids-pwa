// Pruebas de las notificaciones push: npm test
import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'
import { createApp } from './app.js'
import { openDb } from './db.js'
import { createPush, parseSubscription } from './push.js'

const KEYS = { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) }
const sub = (id, host = 'fcm.googleapis.com') => ({ endpoint: `https://${host}/fcm/send/${id}`, keys: KEYS })

let db
let server
let base
const sent = []

before(async () => {
  db = await openDb(':memory:')
  // Se sustituye el envío real: cada notificación queda en `sent` para comprobarla.
  const pushSend = async (subscription, body) => {
    sent.push({ endpoint: subscription.endpoint, payload: JSON.parse(body) })
  }
  server = createApp(db, { pushSend }).listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  base = `http://localhost:${server.address().port}/api`
})
after(() => server.close())

function client() {
  let cookie = ''
  return async (path, { method = 'GET', body } = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
    const set = res.headers.get('set-cookie')
    if (set) cookie = set.split(';')[0]
    return { status: res.status, body: await res.json() }
  }
}

async function signIn(username) {
  const api = client()
  const r = await api('/auth/login', { method: 'POST', body: { username, password: 'orbita' } })
  if (r.body.next === '2fa') await api('/auth/verify', { method: 'POST', body: { challenge: r.body.challenge, code: '246810' } })
  return api
}

describe('suscripciones', () => {
  test('hay que haber iniciado sesión', async () => {
    const r = await client()('/push/key')
    assert.equal(r.status, 401)
  })

  test('entrega la llave pública VAPID', async () => {
    const api = await signIn('ana.rios')
    const r = await api('/push/key')
    assert.equal(r.status, 200)
    assert.match(r.body.publicKey, /^[A-Za-z0-9_-]{87}$/)
  })

  test('guarda y borra la suscripción de un dispositivo', async () => {
    const api = await signIn('ana.rios')
    const s = sub('equipo-1')
    assert.equal((await api('/push/subscribe', { method: 'POST', body: s })).status, 201)
    assert.equal((await api('/push/status', { method: 'POST', body: s })).body.registered, true)
    const gone = await api('/push/unsubscribe', { method: 'POST', body: { endpoint: s.endpoint } })
    assert.equal(gone.body.devices, 0)
    assert.equal((await api('/push/status', { method: 'POST', body: s })).body.registered, false)
  })

  test('rechaza servicios push que no son de Google, Mozilla o Apple', async () => {
    const api = await signIn('ana.rios')
    for (const bad of [sub('x', 'evil.example.com'), { endpoint: 'http://fcm.googleapis.com/x', keys: KEYS }, { endpoint: sub('y').endpoint, keys: { p256dh: 'corta', auth: 'x' } }]) {
      assert.equal((await api('/push/subscribe', { method: 'POST', body: bad })).status, 400)
    }
  })

  test('parseSubscription ignora puertos y credenciales en el endpoint', () => {
    assert.equal(parseSubscription({ endpoint: 'https://fcm.googleapis.com:8443/x', keys: KEYS }), null)
    assert.equal(parseSubscription({ endpoint: 'https://user:pw@fcm.googleapis.com/x', keys: KEYS }), null)
    assert.ok(parseSubscription(sub('ok')))
  })
})

describe('envío', () => {
  test('un cambio que genera un aviso envía push a los dispositivos de la dirección', async () => {
    const director = await signIn('laura.mendez')
    await director('/push/subscribe', { method: 'POST', body: sub('direccion-1') })
    sent.length = 0

    const docente = await signIn('ana.rios')
    const r = await docente('/sync', { method: 'POST', body: { changes: [{ id: 'chg-aa11bb', type: 'request-group', payload: { note: 'Necesito un grupo para refuerzo' }, title: 'Solicitar grupo' }] } })
    assert.equal(r.body.results[0].status, 'applied')

    await new Promise((resolve) => setTimeout(resolve, 50)) // el envío no bloquea la respuesta
    const push = sent.find((s) => s.endpoint.endsWith('direccion-1'))
    assert.ok(push, 'la dirección debió recibir el push')
    assert.match(push.payload.body, /solicitó un grupo nuevo/)
    assert.equal(push.payload.url, '/institucion/grupos')
  })

  test('un cambio repetido no vuelve a enviar push', async () => {
    const docente = await signIn('ana.rios')
    sent.length = 0
    const again = { id: 'chg-aa11bb', type: 'request-group', payload: { note: 'Necesito un grupo para refuerzo' }, title: 'Solicitar grupo' }
    const r = await docente('/sync', { method: 'POST', body: { changes: [again] } })
    assert.equal(r.body.results[0].duplicate, true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    assert.equal(sent.length, 0)
  })

  test('la prueba envía la notificación al dispositivo y lo deja suscrito', async () => {
    const api = await signIn('ana.rios')
    sent.length = 0
    const r = await api('/push/test', { method: 'POST', body: sub('prueba-1') })
    assert.equal(r.status, 202)
    assert.equal(sent[0].payload.tag, 'orbita-test')
    assert.equal((await api('/push/status', { method: 'POST', body: sub('prueba-1') })).body.registered, true)
  })
})

describe('llaves VAPID', () => {
  test('en demostración se generan una vez y se conservan al reiniciar', async () => {
    const memory = await openDb(':memory:')
    const first = createPush(memory, { demo: true })
    const second = createPush(memory, { demo: true })
    assert.equal(first.publicKey, second.publicKey)
  })

  test('en producción sin llaves, el push queda apagado', async () => {
    const memory = await openDb(':memory:')
    assert.equal(createPush(memory, { demo: false }).enabled, false)
  })
})
