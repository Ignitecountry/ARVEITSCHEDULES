self.addEventListener('install', event => {
    event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
    event.waitUntil(self.clients.claim());
});

self.addEventListener('push', event => {
    let data = {};
    try {
        data = event.data ? event.data.json() : {};
    } catch (error) {
        console.error('Could not parse push notification payload:', error);
    }

    const title = data.title || 'Arveit Schedules';
    const options = {
        body: data.body || 'You have a new schedule update.',
        icon: new URL('./icon.svg', self.registration.scope).href,
        badge: new URL('./icon.svg', self.registration.scope).href,
        data: { url: data.url || './' }
    };
    event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', event => {
    event.notification.close();
    const target = new URL(event.notification.data?.url || './', self.registration.scope);
    if (target.origin !== self.location.origin || !target.href.startsWith(self.registration.scope)) {
        target.href = self.registration.scope;
    }

    event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async clients => {
        const appWindow = clients.find(client => client.url.startsWith(self.registration.scope));
        if (appWindow) {
            await appWindow.focus();
            if (appWindow.url !== target.href) await appWindow.navigate(target.href);
            return;
        }
        await self.clients.openWindow(target.href);
    }));
});
