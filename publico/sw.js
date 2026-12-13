const CACHE_NAME = 'helpdesk-static-v15';

const SHELL_FILES = [
    '/manifest.webmanifest',
    '/icons/icon-192.png',
    '/icons/icon-512.png',
    '/login.html',
    '/index.html',
    '/abertura.html',
    '/atendimentos.html',
    '/dashboard.html',
    '/usuarios.html',

    '/css/abertura.css',
    '/css/atendimentos.css',
    '/css/conta.css',
    '/css/dashboard.css',
    '/css/design-tokens.css',
    '/css/layout.css',

    '/js/abertura.js',
    '/js/app.js',
    '/js/atendimentos.js',
    '/js/offline-store.js',
    '/js/offline-status.js',
    '/js/auth.bundle.js',
    '/js/chamados-service.js',
    '/js/push-notifications.js',
    '/js/layout.js',
    '/js/login.js',
    '/js/usuarios.js',

    '/js/dashboard/api-erro.js',
    '/js/dashboard/api.js',
    '/js/dashboard/app.js',
    '/js/dashboard/config.js',
    '/js/dashboard/mock-api.js',
    '/js/dashboard/regras-ui.js'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll(SHELL_FILES))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(
                keys
                    .filter((key) => key.startsWith('helpdesk-static-') && key !== CACHE_NAME)
                    .map((key) => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('push', (event) => {
    let data = {};
    try { data = event.data ? event.data.json() : {}; } catch { data = {}; }
    event.waitUntil(self.registration.showNotification(data.title || 'Alerta Help Desk', {
        body: data.body || 'Um chamado P1 precisa de atenção.',
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        tag: data.ticketId ? `helpdesk-p1-${data.ticketId}` : 'helpdesk-p1',
        data: { url: data.url || '/atendimentos.html' }
    }));
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const target = new URL(event.notification.data?.url || '/atendimentos.html', self.location.origin).href;
    event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
        const existing = clients.find((client) => client.url === target);
        return existing ? existing.focus() : self.clients.openWindow(target);
    }));
});

self.addEventListener('fetch', (event) => {
    const request = event.request;
    const url = new URL(request.url);

    // Não intercepta gravações nem chamadas à API.
    if (
        request.method !== 'GET' ||
        url.origin !== self.location.origin ||
        url.pathname.startsWith('/api/')
    ) {
        return;
    }

    // A rede fornece a versão atual em reloads normais; o cache mantém o shell
    // disponível quando estiver offline e é atualizado após cada resposta válida.
    event.respondWith((async () => {
        const cached = await caches.match(request);

        try {
            const response = await fetch(request);
            if (response.ok) {
                const cache = await caches.open(CACHE_NAME);
                await cache.put(request, response.clone());
            }
            return response;
        } catch {
            if (cached) return cached;
            if (request.mode === 'navigate') {
                return (await caches.match('/login.html')) || Response.error();
            }
            return Response.error();
        }
    })());
});
