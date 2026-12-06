/**
 * @jest-environment jsdom
 */
import {
    getPushAvailability,
    isRunningStandalone,
    registerWebPushTarget,
    requestWebPushToken,
    getExistingWebPushToken,
    unregisterWebPush,
    onForegroundMessage,
    isMessagingSupported,
} from '@/services/push-service.web';
import type {UserData} from '@/utils/types/database';

jest.mock('@/appwrite-client', () => ({
    account: {
        createPushTarget: jest.fn(),
        updatePushTarget: jest.fn(),
        deletePushTarget: jest.fn(),
    },
    ID: {unique: jest.fn().mockReturnValue('target-1')},
    storage: {}, functions: {}, Query: {},
    OAuthProvider: {Google: 'google'},
    ExecutionMethod: {POST: 'POST'},
}));
jest.mock('@/services/auth-service', () => ({
    getLoggedInUser: jest.fn(),
}));
jest.mock('@/services/data-service', () => ({
    findUserData: jest.fn(),
    updateUserData: jest.fn(),
}));
jest.mock('firebase/app', () => ({
    initializeApp: jest.fn(),
    getApps: jest.fn().mockReturnValue([]),
    getApp: jest.fn(),
}));
jest.mock('firebase/messaging', () => ({
    getMessaging: jest.fn().mockReturnValue({}),
    getToken: jest.fn(),
    onMessage: jest.fn().mockReturnValue(() => {}),
    deleteToken: jest.fn(),
    isSupported: jest.fn().mockResolvedValue(true),
}));
jest.mock('@/services/firebase-client.web', () => ({
    ...jest.requireActual('@/services/firebase-client.web'),
    getExistingWebPushToken: jest.fn(),
    deleteWebPushToken: jest.fn(),
}));

import {account, ID} from '@/appwrite-client';
import {getLoggedInUser} from '@/services/auth-service';
import {findUserData, updateUserData} from '@/services/data-service';
import {getToken, deleteToken, onMessage, isSupported} from 'firebase/messaging';
import {deleteWebPushToken} from '@/services/firebase-client.web';

const mockAccount = account as any;
const mockID = ID as any;
const mockGetLoggedInUser = getLoggedInUser as jest.Mock;
const mockFindUserData = findUserData as jest.Mock;
const mockUpdateUserData = updateUserData as jest.Mock;
const mockGetToken = getToken as jest.Mock;
const mockDeleteToken = deleteToken as jest.Mock;
const mockOnMessage = onMessage as jest.Mock;
const mockIsSupported = isSupported as jest.Mock;
const mockGetExistingWebPushToken = getExistingWebPushToken as jest.Mock;
const mockDeleteWebPushToken = deleteWebPushToken as jest.Mock;

// jsdom provides window/navigator but no serviceWorker or PushManager.
// Save and restore state between tests.
const originalServiceWorker = (navigator as any).serviceWorker;
const originalPushManager = (window as any).PushManager;
const originalNotification = (window as any).Notification;
const originalMatchMedia = window.matchMedia;

function setStandalone(standalone: boolean) {
    window.matchMedia = (query: string) => ({
        matches: standalone && query === '(display-mode: standalone)',
        media: query,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
        onchange: null,
    }) as any;
}

function setIOSUserAgent() {
    Object.defineProperty(navigator, 'userAgent', {
        value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)',
        configurable: true,
    });
    Object.defineProperty(navigator, 'platform', {
        value: 'iPhone',
        configurable: true,
    });
}

function setDesktopUserAgent() {
    Object.defineProperty(navigator, 'userAgent', {
        value: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        configurable: true,
    });
    Object.defineProperty(navigator, 'platform', {
        value: 'Win32',
        configurable: true,
    });
}

function setServiceWorker(available: boolean) {
    if (available) {
        (navigator as any).serviceWorker = {
            getRegistration: jest.fn().mockResolvedValue(undefined),
            register: jest.fn().mockResolvedValue({}),
        };
        (window as any).PushManager = class PushManager {};
    } else {
        delete (navigator as any).serviceWorker;
        delete (window as any).PushManager;
    }
}

function setNotification(permission: 'default' | 'granted' | 'denied') {
    (window as any).Notification = class Notification {
        static permission = permission;
        static requestPermission = jest.fn().mockResolvedValue(permission);
    };
}

beforeEach(() => {
    jest.resetAllMocks();
    mockID.unique.mockReturnValue('target-1');
    mockIsSupported.mockResolvedValue(true);
    mockGetToken.mockResolvedValue('fcm-token-123');
    mockDeleteToken.mockResolvedValue(true);
    mockGetExistingWebPushToken.mockResolvedValue(null);
    mockDeleteWebPushToken.mockResolvedValue(undefined);
    mockOnMessage.mockReturnValue(() => {});
    setDesktopUserAgent();
    setStandalone(false);
    setServiceWorker(true);
    setNotification('default');
});

afterAll(() => {
    window.matchMedia = originalMatchMedia;
    if (originalServiceWorker) (navigator as any).serviceWorker = originalServiceWorker;
    if (originalPushManager) (window as any).PushManager = originalPushManager;
    if (originalNotification) (window as any).Notification = originalNotification;
});

describe('push-service.web - getPushAvailability', () => {
    it('devuelve "supported" en desktop con serviceWorker y PushManager', () => {
        setDesktopUserAgent();
        setServiceWorker(true);
        expect(getPushAvailability()).toBe('supported');
    });
    it('devuelve "unsupported" cuando no hay serviceWorker', () => {
        setDesktopUserAgent();
        setServiceWorker(false);
        expect(getPushAvailability()).toBe('unsupported');
    });
    it('devuelve "ios-not-installed" en iOS sin standalone', () => {
        setIOSUserAgent();
        setStandalone(false);
        setServiceWorker(true);
        expect(getPushAvailability()).toBe('ios-not-installed');
    });
    it('devuelve "supported" en iOS standalone con serviceWorker', () => {
        setIOSUserAgent();
        setStandalone(true);
        setServiceWorker(true);
        expect(getPushAvailability()).toBe('supported');
    });
});

describe('push-service.web - isRunningStandalone', () => {
    it('true cuando matchMedia reporta standalone', () => {
        setStandalone(true);
        expect(isRunningStandalone()).toBe(true);
    });
    it('false cuando no es standalone', () => {
        setStandalone(false);
        expect(isRunningStandalone()).toBe(false);
    });
});

describe('push-service.web - requestWebPushToken', () => {
    it('devuelve null cuando Firebase no está configurado (sin env vars)', () => {
        // Without env vars, ensureFirebase returns null
        (process.env as any).EXPO_PUBLIC_FIREBASE_API_KEY = undefined;
        (process.env as any).EXPO_PUBLIC_FIREBASE_APP_ID = undefined;
        (process.env as any).EXPO_PUBLIC_FIREBASE_VAPID_KEY = undefined;
        return expect(requestWebPushToken()).resolves.toBeNull();
    });
});

describe('push-service.web - getExistingWebPushToken', () => {
    it('devuelve null cuando Firebase no está configurado', () => {
        (process.env as any).EXPO_PUBLIC_FIREBASE_API_KEY = undefined;
        (process.env as any).EXPO_PUBLIC_FIREBASE_APP_ID = undefined;
        (process.env as any).EXPO_PUBLIC_FIREBASE_VAPID_KEY = undefined;
        return expect(getExistingWebPushToken()).resolves.toBeNull();
    });
});

describe('push-service.web - registerWebPushTarget', () => {
    const token = 'fcm-token-abc';
    const userData = {$id: 'u1', userId: 'u1', targetId: null} as unknown as UserData;

    it('crea un nuevo push target cuando no hay targetId previo', async () => {
        mockGetLoggedInUser.mockResolvedValue({id: 'u1'});
        mockFindUserData.mockResolvedValue({...userData, targetId: null});
        mockAccount.createPushTarget.mockResolvedValue({});
        mockUpdateUserData.mockResolvedValue({$id: 'u1', targetId: 'target-1'});

        const result = await registerWebPushTarget(token);

        expect(result).toBe(true);
        expect(mockAccount.createPushTarget).toHaveBeenCalledWith(expect.objectContaining({
            targetId: 'target-1',
            identifier: token,
        }));
        expect(mockAccount.updatePushTarget).not.toHaveBeenCalled();
    });

    it('actualiza el push target existente cuando hay targetId previo', async () => {
        mockGetLoggedInUser.mockResolvedValue({id: 'u1'});
        mockFindUserData.mockResolvedValue({...userData, targetId: 'old-target'});
        mockAccount.updatePushTarget.mockResolvedValue({});

        const result = await registerWebPushTarget(token);

        expect(result).toBe(true);
        expect(mockAccount.updatePushTarget).toHaveBeenCalledWith({
            targetId: 'old-target',
            identifier: token,
        });
        expect(mockAccount.createPushTarget).not.toHaveBeenCalled();
    });

    it('recrea el target si updatePushTarget falla con 404', async () => {
        mockGetLoggedInUser.mockResolvedValue({id: 'u1'});
        mockFindUserData.mockResolvedValue({...userData, targetId: 'old-target'});
        mockAccount.updatePushTarget.mockRejectedValue({code: 404, message: 'not found'});
        mockAccount.createPushTarget.mockResolvedValue({});
        mockUpdateUserData.mockResolvedValue({$id: 'u1', targetId: 'target-1'});

        const result = await registerWebPushTarget(token);

        expect(result).toBe(true);
        expect(mockAccount.updatePushTarget).toHaveBeenCalled();
        expect(mockAccount.createPushTarget).toHaveBeenCalledWith(expect.objectContaining({
            identifier: token,
        }));
    });

    it('propaga errores de updatePushTarget que no son 404', async () => {
        mockGetLoggedInUser.mockResolvedValue({id: 'u1'});
        mockFindUserData.mockResolvedValue({...userData, targetId: 'old-target'});
        mockAccount.updatePushTarget.mockRejectedValue(new Error('network down'));

        const result = await registerWebPushTarget(token);

        expect(result).toBe(false);
    });

    it('hace rollback si updateUserData falla tras crear el target', async () => {
        mockGetLoggedInUser.mockResolvedValue({id: 'u1'});
        mockFindUserData.mockResolvedValue({...userData, targetId: null});
        mockAccount.createPushTarget.mockResolvedValue({});
        mockUpdateUserData.mockResolvedValue(null); // fails
        mockAccount.deletePushTarget.mockResolvedValue({});

        const result = await registerWebPushTarget(token);

        expect(result).toBe(false);
        expect(mockAccount.deletePushTarget).toHaveBeenCalledWith({targetId: 'target-1'});
    });

    it('devuelve false si getLoggedInUser falla', async () => {
        mockGetLoggedInUser.mockRejectedValue(new Error('no session'));
        const result = await registerWebPushTarget(token);
        expect(result).toBe(false);
    });

    it('rota el token FCM y reintenta cuando el identifier ya está en uso', async () => {
        mockGetLoggedInUser.mockResolvedValue({id: 'u1'});
        mockFindUserData.mockResolvedValue({...userData, targetId: null});
        mockAccount.createPushTarget
            .mockRejectedValueOnce({code: 409, type: 'user_target_already_exists', message: 'already exists'})
            .mockResolvedValueOnce({});
        mockUpdateUserData.mockResolvedValue({$id: 'u1', targetId: 'target-1'});
        mockGetExistingWebPushToken.mockResolvedValue('fresh-token');

        const result = await registerWebPushTarget(token);

        expect(result).toBe(true);
        expect(mockDeleteWebPushToken).toHaveBeenCalledTimes(1);
        expect(mockAccount.createPushTarget).toHaveBeenCalledTimes(2);
        expect(mockAccount.createPushTarget).toHaveBeenLastCalledWith(expect.objectContaining({
            identifier: 'fresh-token',
        }));
    });

    it('rota el token también cuando updatePushTarget reporta el identifier en uso', async () => {
        mockGetLoggedInUser.mockResolvedValue({id: 'u1'});
        mockFindUserData.mockResolvedValue({...userData, targetId: 'old-target'});
        mockAccount.updatePushTarget
            .mockRejectedValueOnce({code: 409, type: 'user_target_already_exists'})
            .mockResolvedValueOnce({});
        mockGetExistingWebPushToken.mockResolvedValue('fresh-token');

        const result = await registerWebPushTarget(token);

        expect(result).toBe(true);
        expect(mockAccount.updatePushTarget).toHaveBeenLastCalledWith({
            targetId: 'old-target',
            identifier: 'fresh-token',
        });
        expect(mockAccount.createPushTarget).not.toHaveBeenCalled();
    });

    it('devuelve false sin reintentar si el token rotado es el mismo', async () => {
        mockGetLoggedInUser.mockResolvedValue({id: 'u1'});
        mockFindUserData.mockResolvedValue({...userData, targetId: null});
        mockAccount.createPushTarget.mockRejectedValue({code: 409, type: 'user_target_already_exists'});
        mockGetExistingWebPushToken.mockResolvedValue(token);

        const result = await registerWebPushTarget(token);

        expect(result).toBe(false);
        expect(mockAccount.createPushTarget).toHaveBeenCalledTimes(1);
    });

    it('devuelve false si el reintento con el nuevo token también falla', async () => {
        mockGetLoggedInUser.mockResolvedValue({id: 'u1'});
        mockFindUserData.mockResolvedValue({...userData, targetId: null});
        mockAccount.createPushTarget.mockRejectedValue({code: 409, type: 'user_target_already_exists'});
        mockGetExistingWebPushToken.mockResolvedValue('fresh-token');

        const result = await registerWebPushTarget(token);

        expect(result).toBe(false);
        expect(mockAccount.createPushTarget).toHaveBeenCalledTimes(2);
    });
});

describe('push-service.web - unregisterWebPush', () => {
    it('elimina el push target y actualiza UserData', async () => {
        const data = {$id: 'u1', userId: 'u1', targetId: 'target-1'} as unknown as UserData;
        mockAccount.deletePushTarget.mockResolvedValue({});
        mockUpdateUserData.mockResolvedValue({$id: 'u1', targetId: null});

        const result = await unregisterWebPush(data);

        expect(result).toBe(true);
        expect(mockAccount.deletePushTarget).toHaveBeenCalledWith({targetId: 'target-1'});
        expect(data.targetId).toBeNull();
    });

    it('hace rollback del targetId si updateUserData falla', async () => {
        const data = {$id: 'u1', userId: 'u1', targetId: 'target-1'} as unknown as UserData;
        mockAccount.deletePushTarget.mockResolvedValue({});
        mockUpdateUserData.mockResolvedValue(null); // fails

        const result = await unregisterWebPush(data);

        expect(result).toBe(false);
        expect(data.targetId).toBe('target-1');
    });

    it('devuelve true sin eliminar target si no hay targetId', async () => {
        const data = {$id: 'u1', userId: 'u1', targetId: null} as unknown as UserData;
        const result = await unregisterWebPush(data);
        expect(result).toBe(true);
        expect(mockAccount.deletePushTarget).not.toHaveBeenCalled();
    });

    it('devuelve false si deletePushTarget falla', async () => {
        const data = {$id: 'u1', userId: 'u1', targetId: 'target-1'} as unknown as UserData;
        mockAccount.deletePushTarget.mockRejectedValue(new Error('boom'));

        const result = await unregisterWebPush(data);

        expect(result).toBe(false);
        expect(data.targetId).toBe('target-1');
    });
});

describe('push-service.web - onForegroundMessage', () => {
    it('devuelve una función de desuscripción cuando Firebase no está configurado', () => {
        (process.env as any).EXPO_PUBLIC_FIREBASE_API_KEY = undefined;
        (process.env as any).EXPO_PUBLIC_FIREBASE_APP_ID = undefined;
        (process.env as any).EXPO_PUBLIC_FIREBASE_VAPID_KEY = undefined;
        const unsubscribe = onForegroundMessage(() => {});
        expect(typeof unsubscribe).toBe('function');
        expect(mockOnMessage).not.toHaveBeenCalled();
    });
});

describe('push-service.web - isMessagingSupported', () => {
    it('devuelve true cuando isSupported resuelve true', async () => {
        mockIsSupported.mockResolvedValue(true);
        await expect(isMessagingSupported()).resolves.toBe(true);
    });
    it('devuelve false cuando isSupported rechaza', async () => {
        mockIsSupported.mockRejectedValue(new Error('not supported'));
        await expect(isMessagingSupported()).resolves.toBe(false);
    });
});
