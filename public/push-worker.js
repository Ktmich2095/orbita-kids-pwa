self.addEventListener('push', (event) => {
  event.waitUntil(self.registration.showNotification('Órbita Kids', {
    body: 'Las notificaciones de este dispositivo funcionan.',
    icon: '/pwa-192.png',
    tag: 'orbita-test',
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(self.clients.openWindow('/app'))
})
