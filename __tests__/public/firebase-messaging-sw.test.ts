import vm from 'vm';
import fs from 'fs';
import path from 'path';

function loadWorker(clients: any[] = [], firebaseConfig: Record<string, string> | null = null) {
    const listeners: Record<string, (event: any) => void> = {};
    const sequence: string[] = [];
    const showNotification = jest.fn(() => Promise.resolve());
    const sandbox: Record<string, any> = {
        importScripts: jest.fn((url: string) => {
            sequence.push('importScripts');
            if (url === '/firebase-config.js') {
                sandbox.self.FIREBASE_CONFIG = firebaseConfig;
            }
        }),
        firebase: {
            initializeApp: jest.fn(),
            messaging: jest.fn(() => ({
                onBackgroundMessage: jest.fn(),
            })),
        },
        self: {
            registration: {showNotification},
            addEventListener: (name: string, cb: any) => {
                sequence.push(`listener:${name}`);
                listeners[name] = cb;
            },
            clients: {
                matchAll: jest.fn(() => Promise.resolve(clients)),
                openWindow: jest.fn(() => Promise.resolve()),
                claim: jest.fn(() => Promise.resolve()),
            },
            location: {origin: 'https://app.example', hostname: 'app.example'},
            skipWaiting: jest.fn(),
        },
        caches: {
            open: jest.fn(() => Promise.resolve({addAll: jest.fn(), put: jest.fn()})),
            keys: jest.fn(() => Promise.resolve([])),
            delete: jest.fn(() => Promise.resolve()),
            match: jest.fn(() => Promise.resolve(undefined)),
        },
        fetch: jest.fn(),
        URL,
        URLSearchParams,
        console,
    };
    vm.createContext(sandbox);
    const code = fs.readFileSync(
        path.join(__dirname, '..', '..', 'public', 'firebase-messaging-sw.js'),
        'utf8',
    );
    vm.runInContext(code, sandbox);
    return {listeners, sequence, showNotification, sandbox};
}

function makePushEvent(payload: any) {
    let waited: Promise<any> | undefined;
    const event = {
        data:
            payload === 'THROWS'
                ? {json: () => { throw new Error('malformed'); }}
                : payload == null
                  ? null
                  : {json: () => payload},
        stopImmediatePropagation: jest.fn(),
        waitUntil: jest.fn((p: Promise<any>) => {
            waited = p;
        }),
    };
    return {event, waited: () => waited};
}

function makeClickEvent(data: any) {
    let waited: Promise<any> | undefined;
    const event = {
        notification: {data, close: jest.fn()},
        stopImmediatePropagation: jest.fn(),
        waitUntil: jest.fn((p: Promise<any>) => {
            waited = p;
        }),
    };
    return {event, waited: () => waited};
}

function makeClient(overrides: any = {}) {
    return {
        url: 'https://app.example/',
        visibilityState: 'hidden',
        navigate: jest.fn(() => Promise.resolve()),
        focus: jest.fn(() => Promise.resolve()),
        postMessage: jest.fn(),
        ...overrides,
    };
}

describe('firebase-messaging-sw - registration order', () => {
    it('installs push and notificationclick listeners before loading Firebase', () => {
        const {sequence} = loadWorker();
        expect(sequence.slice(0, 2)).toEqual(['listener:push', 'listener:notificationclick']);
        expect(sequence.indexOf('importScripts')).toBeGreaterThan(1);
    });

    it('initializes Firebase with the generated config', () => {
        const config = {apiKey: 'key', projectId: 'project', messagingSenderId: '1', appId: 'app'};
        const {sandbox} = loadWorker([], config);
        expect(sandbox.importScripts).toHaveBeenCalledTimes(3);
        expect(sandbox.firebase.initializeApp).toHaveBeenCalledWith(config);
    });

    it('skips Firebase when the generated config is missing', () => {
        const {sandbox} = loadWorker();
        expect(sandbox.importScripts).toHaveBeenCalledTimes(1);
        expect(sandbox.firebase.initializeApp).not.toHaveBeenCalled();
    });
});

describe('firebase-messaging-sw - push handling', () => {
    it('intercepts notification payloads and shows the custom notification', async () => {
        const {listeners, showNotification} = loadWorker();
        const {event, waited} = makePushEvent({
            notification: {title: 'Push', body: 'Cuerpo'},
            data: {type: 'NEWS'},
        });

        listeners['push'](event);
        await waited();

        expect(event.stopImmediatePropagation).toHaveBeenCalled();
        expect(showNotification).toHaveBeenCalledWith('Push', {
            body: 'Cuerpo',
            icon: '/icons/notification-icon-192.png',
            badge: '/icons/notification-badge-96.png',
            data: {type: 'NEWS', mapId: '', mapTypes: ''},
            tag: 'NEWS',
        });
    });

    it('shows the system notification for data-only payloads with click data', async () => {
        const {listeners, showNotification} = loadWorker();
        const {event, waited} = makePushEvent({
            data: {title: 'Nuevo evento', body: 'Mañana 18hs', type: 'EVENTS', mapId: 'e-1', mapTypes: 'EVENTS'},
        });

        listeners['push'](event);
        await waited();

        expect(showNotification).toHaveBeenCalledWith('Nuevo evento', {
            body: 'Mañana 18hs',
            icon: '/icons/notification-icon-192.png',
            badge: '/icons/notification-badge-96.png',
            data: {type: 'EVENTS', mapId: 'e-1', mapTypes: 'EVENTS'},
            tag: 'EVENTS',
        });
    });

    it('maps legacy itemId/filterTypes payload keys to mapId/mapTypes', async () => {
        const {listeners, showNotification} = loadWorker();
        const {event, waited} = makePushEvent({
            data: {type: 'ECOPUNTOS', itemId: 'eco-1', filterTypes: 'EcoPuntos'},
        });

        listeners['push'](event);
        await waited();

        expect(showNotification).toHaveBeenCalledWith('Litorama', expect.objectContaining({
            data: {type: 'ECOPUNTOS', mapId: 'eco-1', mapTypes: 'EcoPuntos'},
        }));
    });

    it('posts the normalized payload to visible clients without showing a notification', async () => {
        const visible = makeClient({visibilityState: 'visible'});
        const hidden = makeClient({visibilityState: 'hidden'});
        const {listeners, showNotification} = loadWorker([visible, hidden]);
        const {event, waited} = makePushEvent({
            notification: {title: 'Push', body: 'Cuerpo'},
            data: {type: 'NEWS'},
        });

        listeners['push'](event);
        await waited();

        expect(visible.postMessage).toHaveBeenCalledWith({
            type: 'HUELLA_PUSH_MESSAGE',
            payload: {notification: {title: 'Push', body: 'Cuerpo'}, data: {type: 'NEWS'}},
        });
        expect(hidden.postMessage).not.toHaveBeenCalled();
        expect(showNotification).not.toHaveBeenCalled();
    });

    it.each(['THROWS', null])('does not intercept pushes without a usable payload (%s)', async (payload) => {
        const {listeners, showNotification} = loadWorker();
        const {event, waited} = makePushEvent(payload);

        listeners['push'](event);

        expect(event.stopImmediatePropagation).not.toHaveBeenCalled();
        expect(event.waitUntil).not.toHaveBeenCalled();
        expect(waited()).toBeUndefined();
        expect(showNotification).not.toHaveBeenCalled();
    });
});

describe('firebase-messaging-sw - notificationclick', () => {
    it('navigates an existing same-origin client then focuses it', async () => {
        const client = makeClient({url: 'https://app.example/'});
        const {listeners} = loadWorker([client]);
        const {event, waited} = makeClickEvent({type: 'NEWS'});

        listeners['notificationclick'](event);
        await waited();

        expect(event.stopImmediatePropagation).toHaveBeenCalled();
        expect(event.notification.close).toHaveBeenCalled();
        expect(client.navigate).toHaveBeenCalledWith('https://app.example/home');
        expect(client.focus).toHaveBeenCalled();
        expect(client.navigate.mock.invocationCallOrder[0])
            .toBeLessThan(client.focus.mock.invocationCallOrder[0]);
    });

    it('only focuses when the client already shows the target', async () => {
        const client = makeClient({url: 'https://app.example/home'});
        const {listeners} = loadWorker([client]);
        const {event, waited} = makeClickEvent({type: 'NEWS'});

        listeners['notificationclick'](event);
        await waited();

        expect(client.navigate).not.toHaveBeenCalled();
        expect(client.focus).toHaveBeenCalled();
    });

    it('opens an absolute /home window when no client exists', async () => {
        const {listeners, sandbox} = loadWorker([]);
        const {event, waited} = makeClickEvent({type: 'NEWS'});

        listeners['notificationclick'](event);
        await waited();

        expect(sandbox.self.clients.openWindow).toHaveBeenCalledWith('https://app.example/home');
    });

    it.each([
        {FCM_MSG: {data: {type: 'EVENTS', mapId: 'e-1', mapTypes: 'Eventos'}}},
        {type: 'POWER_OUTAGES', itemId: 'o-1', filterTypes: 'Cortes'},
    ])('routes map notifications with legacy aliases (%#)', async (data) => {
        const {listeners, sandbox} = loadWorker([]);
        const {event, waited} = makeClickEvent(data);

        listeners['notificationclick'](event);
        await waited();

        expect(sandbox.self.clients.openWindow).toHaveBeenCalledWith(
            expect.stringMatching(/^https:\/\/app\.example\/map\?itemId=.+&filterTypes=.+$/),
        );
    });
});
