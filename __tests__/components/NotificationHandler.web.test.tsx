/**
 * @jest-environment jsdom
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import NotificationHandler from '@/components/shared/NotificationHandler.web';
import {onForegroundMessage} from '@/services/push-service.web';

jest.mock('expo-router', () => {
    const registry = {push: jest.fn()};
    return {
        __esModule: true,
        __registry: registry,
        useRouter: () => registry,
    };
});

jest.mock('@/services/push-service.web', () => {
    const registry = {callback: undefined as any};
    return {
        __esModule: true,
        __registry: registry,
        getPushAvailability: jest.fn(() => 'supported'),
        isMessagingSupported: jest.fn(() => Promise.resolve(true)),
        onForegroundMessage: jest.fn((cb: any) => {
            registry.callback = cb;
            return jest.fn();
        }),
    };
});

const pushReg = (jest.requireMock('@/services/push-service.web') as any).__registry;
const routerReg = (jest.requireMock('expo-router') as any).__registry;
const mockOnForegroundMessage = onForegroundMessage as jest.Mock;
const showNotification = jest.fn(() => Promise.resolve());
const swListeners: Record<string, (event: any) => void> = {};

let registrationResult: any;

const originalServiceWorker = (navigator as any).serviceWorker;
const originalNotification = (window as any).Notification;

async function mountHandler(pushGranted = true) {
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
        renderer = TestRenderer.create(<NotificationHandler pushGranted={pushGranted}/>);
    });
    return renderer;
}

function notificationInstances() {
    return ((window as any).Notification as any).instances as any[];
}

beforeEach(() => {
    jest.clearAllMocks();
    pushReg.callback = undefined;
    routerReg.push.mockClear();
    showNotification.mockClear();
    for (const key of Object.keys(swListeners)) {
        delete swListeners[key];
    }
    registrationResult = {showNotification};
    (navigator as any).serviceWorker = {
        getRegistration: jest.fn(() => Promise.resolve(registrationResult)),
        addEventListener: jest.fn((name: string, cb: any) => {
            swListeners[name] = cb;
        }),
        removeEventListener: jest.fn(),
    };
    (window as any).Notification = class MockNotification {
        static permission = 'granted';
        static instances: any[] = [];
        onclick: (() => void) | null = null;
        close = jest.fn();
        constructor(public title: string, public options: any) {
            MockNotification.instances.push(this);
        }
    };
});

afterAll(() => {
    if (originalServiceWorker) (navigator as any).serviceWorker = originalServiceWorker;
    else delete (navigator as any).serviceWorker;
    if (originalNotification) (window as any).Notification = originalNotification;
    else delete (window as any).Notification;
});

describe('NotificationHandler.web foreground notifications', () => {
    it('shows a system notification with badge for a notification payload', async () => {
        const renderer = await mountHandler();
        expect(mockOnForegroundMessage).toHaveBeenCalled();

        await act(async () => {
            pushReg.callback({
                notification: {title: 'Título push', body: 'Cuerpo push'},
                data: {type: 'NEWS'},
            });
            await Promise.resolve();
        });

        expect(showNotification).toHaveBeenCalledWith('Título push', {
            body: 'Cuerpo push',
            data: {type: 'NEWS'},
            icon: '/icons/notification-icon-192.png',
            badge: '/icons/notification-badge-96.png',
            tag: 'NEWS',
        });
        act(() => renderer.unmount());
    });

    it('uses data title and body for data-only payloads', async () => {
        const renderer = await mountHandler();

        await act(async () => {
            pushReg.callback({
                data: {title: 'Data título', body: 'Data cuerpo', type: 'ECOPUNTOS', mapId: 'eco-9'},
            });
            await Promise.resolve();
        });

        expect(showNotification).toHaveBeenCalledWith('Data título', {
            body: 'Data cuerpo',
            data: {title: 'Data título', body: 'Data cuerpo', type: 'ECOPUNTOS', mapId: 'eco-9'},
            icon: '/icons/notification-icon-192.png',
            badge: '/icons/notification-badge-96.png',
            tag: 'ECOPUNTOS',
        });
        act(() => renderer.unmount());
    });

    it('shows the same notification for service-worker push messages', async () => {
        const renderer = await mountHandler();

        await act(async () => {
            swListeners['message']({
                data: {
                    type: 'HUELLA_PUSH_MESSAGE',
                    payload: {
                        notification: {title: 'SW título', body: 'SW cuerpo'},
                        data: {type: 'NEWS'},
                    },
                },
            });
            await Promise.resolve();
        });

        expect(showNotification).toHaveBeenCalledWith('SW título', {
            body: 'SW cuerpo',
            data: {type: 'NEWS'},
            icon: '/icons/notification-icon-192.png',
            badge: '/icons/notification-badge-96.png',
            tag: 'NEWS',
        });
        act(() => renderer.unmount());
    });

    it('displays service-worker push messages even before pushGranted propagates', async () => {
        const renderer = await mountHandler(false);

        await act(async () => {
            swListeners['message']({
                data: {
                    type: 'HUELLA_PUSH_MESSAGE',
                    payload: {data: {type: 'NEWS', title: 'Temprano', body: 'Push recibido'}},
                },
            });
            await Promise.resolve();
        });

        expect(showNotification).toHaveBeenCalledWith('Temprano', expect.objectContaining({
            body: 'Push recibido',
            badge: '/icons/notification-badge-96.png',
        }));
        expect(mockOnForegroundMessage).not.toHaveBeenCalled();
        act(() => renderer.unmount());
    });

    it('ignores unrelated service-worker messages', async () => {
        const renderer = await mountHandler();

        await act(async () => {
            swListeners['message']({data: {type: 'OTHER_MESSAGE', payload: {}}});
            swListeners['message']({data: undefined});
            await Promise.resolve();
        });

        expect(showNotification).not.toHaveBeenCalled();
        act(() => renderer.unmount());
    });

    it('navigates on tap with normalized legacy aliases', async () => {
        registrationResult = undefined;
        (navigator as any).serviceWorker.getRegistration = jest.fn(() => Promise.resolve(undefined));
        const renderer = await mountHandler();

        await act(async () => {
            swListeners['message']({
                data: {
                    type: 'HUELLA_PUSH_MESSAGE',
                    payload: {
                        data: {type: 'EVENTS', itemId: 'e-9', filterTypes: 'Eventos', title: 'Evento'},
                    },
                },
            });
            await Promise.resolve();
        });

        const instances = notificationInstances();
        expect(instances).toHaveLength(1);
        act(() => {
            instances[0].onclick();
        });
        expect(routerReg.push).toHaveBeenCalledWith({
            pathname: '/map',
            params: {itemId: 'e-9', filterTypes: 'Eventos'},
        });
        expect(instances[0].close).toHaveBeenCalled();
        act(() => renderer.unmount());
    });
});
