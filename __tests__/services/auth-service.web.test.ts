/**
 * @jest-environment jsdom
 */
// Polyfills: jest-expo + jsdom don't expose URL/TextEncoder as globals.
import {URL} from 'url';
import {TextEncoder, TextDecoder} from 'util';
(global as any).URL = URL;
(global as any).TextEncoder = TextEncoder;
(global as any).TextDecoder = TextDecoder;

import {
    closeCurrentSession,
    convertUser,
    createUserData,
    getLoggedInUser,
    isCurrentSessionAnonymous,
    signInAsAnonymous,
    startLoginProcess,
} from '@/services/auth-service.web';
import {
    AccountBlockedError,
    AccountPendingRemovalError,
    LoggedUserNotFoundError,
    UserDataCreationError,
    UserDataNotFoundError
} from '@/utils/exceptions/exceptions';
import type {AuthUser} from '@/utils/types/shared-types';

jest.mock('@/appwrite-client', () => ({
    account: {
        get: jest.fn(),
        getSession: jest.fn(),
        createAnonymousSession: jest.fn(),
        createOAuth2Token: jest.fn(),
        createSession: jest.fn(),
        deleteSession: jest.fn(),
    },
    tablesDb: {createRow: jest.fn()},
    storage: {}, functions: {}, ID: {}, Query: {},
    OAuthProvider: {Google: 'google'},
    ExecutionMethod: {POST: 'POST'},
}));
jest.mock('@/services/data-service', () => ({
    findUserData: jest.fn(),
    createInitialUserData: jest.fn().mockImplementation((userId: string) => ({
        lastKnownLocation: null,
        userId,
        targetId: null,
        catSubscriptions: [],
        citySubscriptions: [],
        lastCityNewPushDate: null,
        notifyNearbyEvents: true,
        notifyNearbyOutages: true,
        notifyNewData: true,
        pendingRemoval: false,
        discoveredProductIds: [],
    })),
}));

jest.mock('@/services/push-target-service', () => ({
    clearAnonymousPushTarget: jest.fn(),
    releaseDevicePushTarget: jest.fn(),
}));
jest.mock('@/services/firebase-client.web', () => ({
    getExistingWebPushToken: jest.fn(),
    deleteWebPushToken: jest.fn(),
}));

import {account, tablesDb} from '@/appwrite-client';
import {findUserData, createInitialUserData} from '@/services/data-service';
import {clearAnonymousPushTarget, releaseDevicePushTarget} from '@/services/push-target-service';
import {deleteWebPushToken, getExistingWebPushToken} from '@/services/firebase-client.web';

const mockAccount = account as any;
const mockTablesDb = tablesDb as any;
const mockFindUserData = findUserData as jest.Mock;
const mockCreateInitialUserData = createInitialUserData as jest.Mock;
const mockClearAnonymousPushTarget = clearAnonymousPushTarget as jest.Mock;
const mockReleaseDevicePushTarget = releaseDevicePushTarget as jest.Mock;
const mockGetExistingWebPushToken = getExistingWebPushToken as jest.Mock;
const mockDeleteWebPushToken = deleteWebPushToken as jest.Mock;

const originalLocation = window.location;
const originalHistory = window.history;

beforeEach(() => {
    jest.resetAllMocks();
    mockCreateInitialUserData.mockImplementation((userId: string) => ({
        lastKnownLocation: null,
        userId,
        targetId: null,
        catSubscriptions: [],
        citySubscriptions: [],
        lastCityNewPushDate: null,
        notifyNearbyEvents: true,
        notifyNearbyOutages: true,
        notifyNewData: true,
        pendingRemoval: false,
        discoveredProductIds: [],
    }));
    // Clear query params between tests
    window.history.replaceState({}, '', 'http://localhost/');
});

afterAll(() => {
    (window as unknown as {location: typeof originalLocation}).location = originalLocation;
    (window as unknown as {history: typeof originalHistory}).history = originalHistory;
});

describe('auth-service.web - convertUser', () => {
    it('usa el nombre cuando está presente', () => {
        const user = convertUser({$id: 'u1', name: 'John', email: 'j@x.com', $createdAt: '2020-01-01', prefs: {picture: 'pic'}});
        expect(user.name).toBe('John');
        expect(user.email).toBe('j@x.com');
        expect(user.photoURL).toBe('pic');
        expect(user.isAnonymous).toBe(false);
    });
    it('usa "Anonimo" cuando no hay nombre', () => {
        const user = convertUser({$id: 'u1', $createdAt: '2020-01-01'}, true);
        expect(user.name).toBe('Anonimo');
        expect(user.isAnonymous).toBe(true);
    });
    it('photoURL undefined cuando no hay prefs.picture', () => {
        const user = convertUser({$id: 'u1', name: 'A', $createdAt: '2020'});
        expect(user.photoURL).toBeUndefined();
    });
});

describe('auth-service.web - isCurrentSessionAnonymous', () => {
    it('true cuando el provider es anonymous', async () => {
        mockAccount.getSession.mockResolvedValue({provider: 'anonymous'});
        await expect(isCurrentSessionAnonymous()).resolves.toBe(true);
    });
    it('false cuando el provider no es anonymous', async () => {
        mockAccount.getSession.mockResolvedValue({provider: 'google'});
        await expect(isCurrentSessionAnonymous()).resolves.toBe(false);
    });
    it('false cuando getSession falla', async () => {
        mockAccount.getSession.mockRejectedValue(new Error('no session'));
        await expect(isCurrentSessionAnonymous()).resolves.toBe(false);
    });
});

describe('auth-service.web - getLoggedInUser', () => {
    it('devuelve el usuario convertido cuando la sesión es válida y no hay redirect OAuth', async () => {
        mockAccount.get.mockResolvedValue({$id: 'u1', name: 'John', email: 'j@x.com', $createdAt: '2020', prefs: {}});
        mockAccount.getSession.mockResolvedValue({provider: 'google'});
        const user = await getLoggedInUser();
        expect(user.id).toBe('u1');
        expect(user.isAnonymous).toBe(false);
    });
    it('lanza LoggedUserNotFoundError cuando account.get falla con 401', async () => {
        mockAccount.get.mockRejectedValue({code: 401, message: 'unauthorized'});
        await expect(getLoggedInUser()).rejects.toBeInstanceOf(LoggedUserNotFoundError);
    });
    it('propaga otros errores distintos de 401', async () => {
        mockAccount.get.mockRejectedValue(new Error('network down'));
        await expect(getLoggedInUser()).rejects.toThrow('network down');
    });
    it('lanza AccountBlockedError cuando la cuenta está bloqueada (401 user_blocked)', async () => {
        mockAccount.get.mockRejectedValue({code: 401, type: 'user_blocked', message: 'blocked'});
        await expect(getLoggedInUser()).rejects.toBeInstanceOf(AccountBlockedError);
    });
});

describe('auth-service.web - consumeOAuthRedirect', () => {
    it('crea sesión cuando la URL trae secret y userId', async () => {
        window.history.replaceState({}, '', 'http://localhost/login?secret=abc&userId=u1');
        mockAccount.getSession.mockResolvedValue({provider: 'google'});
        mockAccount.createSession.mockResolvedValue({});
        mockAccount.get.mockResolvedValue({$id: 'u1', name: 'John', $createdAt: '2020'});

        await getLoggedInUser();

        expect(mockAccount.createSession).toHaveBeenCalledWith({userId: 'u1', secret: 'abc'});
    });
    it('limpia los query params de la URL tras consumir el redirect', async () => {
        window.history.replaceState({}, '', 'http://localhost/login?secret=abc&userId=u1');
        mockAccount.getSession.mockResolvedValue({provider: 'google'});
        mockAccount.createSession.mockResolvedValue({});
        mockAccount.get.mockResolvedValue({$id: 'u1', $createdAt: '2020'});

        await getLoggedInUser();

        expect(window.location.search).toBe('');
    });
    it('no crea sesión cuando no hay secret/userId', async () => {
        window.history.replaceState({}, '', 'http://localhost/login');
        mockAccount.getSession.mockResolvedValue({provider: 'google'});
        mockAccount.get.mockResolvedValue({$id: 'u1', $createdAt: '2020'});

        await getLoggedInUser();

        expect(mockAccount.createSession).not.toHaveBeenCalled();
    });
    it('reintenta createSession (delete + create) si la sesión anónima estaba activa', async () => {
        window.history.replaceState({}, '', 'http://localhost/login?secret=abc&userId=u1');
        mockAccount.getSession
            .mockResolvedValueOnce({provider: 'anonymous'})
            .mockResolvedValueOnce({provider: 'anonymous'});
        mockAccount.createSession
            .mockRejectedValueOnce({message: 'session is active'})
            .mockResolvedValueOnce({});
        mockAccount.deleteSession.mockResolvedValue({});
        mockAccount.get.mockResolvedValue({$id: 'u1', $createdAt: '2020'});

        await getLoggedInUser();

        expect(mockClearAnonymousPushTarget).toHaveBeenCalledTimes(1);
        expect(mockAccount.deleteSession).toHaveBeenCalledWith({sessionId: 'current'});
        expect(mockAccount.createSession).toHaveBeenCalledTimes(2);
    });
    it('propaga el error si createSession falla y la sesión no era anónima', async () => {
        window.history.replaceState({}, '', 'http://localhost/login?secret=abc&userId=u1');
        mockAccount.getSession.mockResolvedValue({provider: 'google'});
        mockAccount.createSession.mockRejectedValue(new Error('invalid secret'));

        await expect(getLoggedInUser()).rejects.toThrow('invalid secret');
    });
    it('lanza AccountBlockedError y limpia la URL cuando el redirect trae error user_blocked', async () => {
        const error = encodeURIComponent(JSON.stringify({type: 'user_blocked'}));
        window.history.replaceState({}, '', `http://localhost/login?error=${error}&secret=abc&userId=u1&other=keep`);
        await expect(getLoggedInUser()).rejects.toBeInstanceOf(AccountBlockedError);
        expect(mockAccount.createSession).not.toHaveBeenCalled();
        const params = new URL(window.location.href).searchParams;
        expect(params.get('error')).toBeNull();
        expect(params.get('secret')).toBeNull();
        expect(params.get('userId')).toBeNull();
        expect(params.get('other')).toBe('keep');
    });
    it('lanza un error genérico y limpia la URL ante un error OAuth no bloqueado o malformado', async () => {
        window.history.replaceState({}, '', 'http://localhost/login?error=not-json');
        await expect(getLoggedInUser()).rejects.toThrow('OAuth authentication failed.');
        expect(new URL(window.location.href).searchParams.get('error')).toBeNull();
        expect(mockAccount.createSession).not.toHaveBeenCalled();
    });
});

describe('auth-service.web - signInAsAnonymous', () => {
    it('devuelve el usuario anónimo cuando la creación de sesión resuelve', async () => {
        mockAccount.createAnonymousSession.mockResolvedValue({});
        mockAccount.get.mockResolvedValue({$id: 'u1', $createdAt: '2020'});
        mockAccount.getSession.mockResolvedValue({provider: 'anonymous'});
        const user = await signInAsAnonymous();
        expect(user).not.toBeNull();
        expect(user!.isAnonymous).toBe(true);
    });
    it('devuelve null cuando la creación de sesión falla', async () => {
        mockAccount.createAnonymousSession.mockRejectedValue(new Error('boom'));
        await expect(signInAsAnonymous()).resolves.toBeNull();
    });
    it('propaga AccountBlockedError sin convertirlo a null', async () => {
        mockAccount.createAnonymousSession.mockResolvedValue({});
        mockAccount.get.mockRejectedValue({code: 401, type: 'user_blocked'});
        await expect(signInAsAnonymous()).rejects.toBeInstanceOf(AccountBlockedError);
    });
    it('propaga AccountBlockedError cuando createAnonymousSession rechaza con user_blocked crudo', async () => {
        mockAccount.createAnonymousSession.mockRejectedValue({code: 401, type: 'user_blocked'});
        await expect(signInAsAnonymous()).rejects.toBeInstanceOf(AccountBlockedError);
    });

    it('cierra la sesión actual antes de crear la anónima con replaceCurrentSession', async () => {
        let closed = false;
        let createdAfterClose = false;
        mockAccount.deleteSession.mockImplementation(async () => { closed = true; });
        mockAccount.createAnonymousSession.mockImplementation(async () => { createdAfterClose = closed; });
        mockAccount.get.mockResolvedValue({$id: 'u2', $createdAt: '2020'});
        mockAccount.getSession.mockResolvedValue({provider: 'anonymous'});
        const user = await signInAsAnonymous(true);
        expect(user?.id).toBe('u2');
        expect(mockClearAnonymousPushTarget).toHaveBeenCalledTimes(1);
        expect(mockAccount.deleteSession).toHaveBeenCalledWith({sessionId: 'current'});
        expect(createdAfterClose).toBe(true);
    });

    it('la creación espera a que el cierre diferido resuelva', async () => {
        let resolveDelete: (v: unknown) => void = () => {};
        let created = false;
        mockAccount.deleteSession.mockImplementation(() => new Promise(r => { resolveDelete = r; }));
        mockAccount.createAnonymousSession.mockImplementation(async () => { created = true; });
        mockAccount.get.mockResolvedValue({$id: 'u2', $createdAt: '2020'});
        mockAccount.getSession.mockResolvedValue({provider: 'anonymous'});
        const pending = signInAsAnonymous(true);
        await new Promise(r => setTimeout(r, 0));
        expect(created).toBe(false);
        resolveDelete({});
        await pending;
        expect(created).toBe(true);
    });

    it('no crea sesión nueva si el cierre falla y devuelve null', async () => {
        mockAccount.deleteSession.mockRejectedValue(new Error('logout failed'));
        await expect(signInAsAnonymous(true)).resolves.toBeNull();
        expect(mockAccount.createAnonymousSession).not.toHaveBeenCalled();
    });

    it('propaga AccountBlockedError si el cierre rechaza con user_blocked crudo', async () => {
        mockAccount.deleteSession.mockRejectedValue({code: 401, type: 'user_blocked'});
        await expect(signInAsAnonymous(true)).rejects.toBeInstanceOf(AccountBlockedError);
        expect(mockAccount.createAnonymousSession).not.toHaveBeenCalled();
    });

    it('no borra la sesión actual con el valor por defecto', async () => {
        mockAccount.createAnonymousSession.mockResolvedValue({});
        mockAccount.get.mockResolvedValue({$id: 'u2', $createdAt: '2020'});
        mockAccount.getSession.mockResolvedValue({provider: 'anonymous'});
        await signInAsAnonymous();
        expect(mockAccount.deleteSession).not.toHaveBeenCalled();
        expect(mockClearAnonymousPushTarget).not.toHaveBeenCalled();
        expect(mockReleaseDevicePushTarget).not.toHaveBeenCalled();
    });

    it('libera el push target del browser antes de reemplazar la sesión', async () => {
        mockGetExistingWebPushToken.mockResolvedValue('fcm-token');
        mockAccount.deleteSession.mockResolvedValue({});
        mockAccount.createAnonymousSession.mockResolvedValue({});
        mockAccount.get.mockResolvedValue({$id: 'u2', $createdAt: '2020'});
        mockAccount.getSession.mockResolvedValue({provider: 'anonymous'});

        await signInAsAnonymous(true);

        expect(mockReleaseDevicePushTarget).toHaveBeenCalledWith('fcm-token');
        expect(mockDeleteWebPushToken).toHaveBeenCalledTimes(1);
        expect(mockAccount.deleteSession).toHaveBeenCalled();
    });
});

describe('auth-service.web - closeCurrentSession', () => {
    it('libera el push target del browser y el token FCM antes de cerrar la sesión', async () => {
        mockGetExistingWebPushToken.mockResolvedValue('fcm-token');
        mockAccount.deleteSession.mockResolvedValue({});

        await closeCurrentSession();

        expect(mockReleaseDevicePushTarget).toHaveBeenCalledWith('fcm-token');
        expect(mockDeleteWebPushToken).toHaveBeenCalledTimes(1);
        expect(mockAccount.deleteSession).toHaveBeenCalledWith({sessionId: 'current'});
    });

    it('borra el token FCM aunque no haya un token existente', async () => {
        mockGetExistingWebPushToken.mockResolvedValue(null);
        mockAccount.deleteSession.mockResolvedValue({});

        await closeCurrentSession();

        expect(mockReleaseDevicePushTarget).not.toHaveBeenCalled();
        expect(mockDeleteWebPushToken).toHaveBeenCalledTimes(1);
        expect(mockAccount.deleteSession).toHaveBeenCalledWith({sessionId: 'current'});
    });

    it('cierra la sesión aunque la liberación del push falle', async () => {
        mockGetExistingWebPushToken.mockRejectedValue(new Error('push down'));
        mockAccount.deleteSession.mockResolvedValue({});

        await closeCurrentSession();

        expect(mockAccount.deleteSession).toHaveBeenCalledWith({sessionId: 'current'});
    });

    it('propaga el error si deleteSession falla', async () => {
        mockGetExistingWebPushToken.mockResolvedValue('fcm-token');
        mockAccount.deleteSession.mockRejectedValue(new Error('logout failed'));

        await expect(closeCurrentSession()).rejects.toThrow('logout failed');
    });

    it('cierra la sesión aunque la liberación del push nunca resuelva', async () => {
        // In iOS standalone Firebase/SW waits can hang forever; logout must not depend on them.
        jest.useFakeTimers();
        try {
            mockGetExistingWebPushToken.mockImplementation(() => new Promise(() => {}));
            mockAccount.deleteSession.mockResolvedValue({});

            const pending = closeCurrentSession();
            await jest.advanceTimersByTimeAsync(4000);
            await pending;

            expect(mockAccount.deleteSession).toHaveBeenCalledWith({sessionId: 'current'});
        } finally {
            jest.useRealTimers();
        }
    });

    it('rechaza con timeout si deleteSession nunca resuelve', async () => {
        jest.useFakeTimers();
        try {
            mockGetExistingWebPushToken.mockResolvedValue(null);
            mockAccount.deleteSession.mockImplementation(() => new Promise(() => {}));

            const pending = closeCurrentSession();
            const assertion = expect(pending).rejects.toThrow('timed out');
            await jest.advanceTimersByTimeAsync(10000);
            await assertion;
        } finally {
            jest.useRealTimers();
        }
    });
});

describe('auth-service.web - startLoginProcess', () => {
    it('invoca createOAuth2Token con redirectUrl basado en window.location.origin y nunca resuelve', async () => {
        mockAccount.createOAuth2Token.mockImplementation(() => {});
        // The promise never resolves (the browser redirects). We assert the call.
        const promise = startLoginProcess('login');
        expect(mockAccount.createOAuth2Token).toHaveBeenCalledWith(expect.objectContaining({
            provider: 'google',
            success: `${window.location.origin}/login`,
            failure: `${window.location.origin}/login`,
            scopes: ['openid', 'profile', 'email'],
        }));
        // Avoid hanging: the promise stays pending; we don't await it.
        // Mark as "not awaited" to avoid the Jest warning.
        promise.catch(() => {});
    });
    it('strips la barra inicial del redirectPath', async () => {
        mockAccount.createOAuth2Token.mockImplementation(() => {});
        const promise = startLoginProcess('/login');
        expect(mockAccount.createOAuth2Token).toHaveBeenCalledWith(expect.objectContaining({
            success: `${window.location.origin}/login`,
        }));
        promise.catch(() => {});
    });
    it('devuelve null si createOAuth2Token lanza', async () => {
        mockAccount.createOAuth2Token.mockImplementation(() => {
            throw new Error('boom');
        });
        await expect(startLoginProcess()).resolves.toBeNull();
    });
    it('lanza AccountBlockedError si createOAuth2Token rechaza con user_blocked', async () => {
        mockAccount.createOAuth2Token.mockImplementation(() => {
            throw {code: 401, type: 'user_blocked'};
        });
        await expect(startLoginProcess()).rejects.toBeInstanceOf(AccountBlockedError);
    });
});

describe('auth-service.web - createUserData', () => {
    const user: AuthUser = {id: 'u1', isAnonymous: false, name: 'John'};

    it('no crea datos si el usuario ya existe', async () => {
        mockFindUserData.mockResolvedValue({$id: 'u1'});
        await createUserData(user);
        expect(mockTablesDb.createRow).not.toHaveBeenCalled();
    });
    it('crea datos cuando findUserData rechaza con UserDataNotFoundError', async () => {
        mockFindUserData.mockRejectedValue(new UserDataNotFoundError());
        mockTablesDb.createRow.mockResolvedValue({$id: 'u1'});
        await createUserData(user);
        expect(mockTablesDb.createRow).toHaveBeenCalledWith(expect.objectContaining({
            rowId: 'u1',
            data: expect.objectContaining({userId: 'u1'}),
        }));
    });
    it('rechaza con UserDataCreationError si la consulta falla', async () => {
        mockFindUserData.mockRejectedValue(new Error('network down'));
        await expect(createUserData(user)).rejects.toBeInstanceOf(UserDataCreationError);
        expect(mockTablesDb.createRow).not.toHaveBeenCalled();
    });
    it('rechaza con UserDataCreationError si createRow falla', async () => {
        mockFindUserData.mockRejectedValue(new UserDataNotFoundError());
        mockTablesDb.createRow.mockRejectedValue(new Error('db down'));
        await expect(createUserData(user)).rejects.toBeInstanceOf(UserDataCreationError);
    });
    it('rechaza con AccountPendingRemovalError si pendingRemoval es true sin crear datos', async () => {
        mockFindUserData.mockResolvedValue({$id: 'u1', pendingRemoval: true});
        await expect(createUserData(user)).rejects.toBeInstanceOf(AccountPendingRemovalError);
        expect(mockTablesDb.createRow).not.toHaveBeenCalled();
    });
    it('permite pendingRemoval false, null o ausente', async () => {
        for (const pendingRemoval of [false, null, undefined]) {
            jest.resetAllMocks();
            mockFindUserData.mockResolvedValue({$id: 'u1', pendingRemoval});
            await expect(createUserData(user)).resolves.toBeUndefined();
            expect(mockTablesDb.createRow).not.toHaveBeenCalled();
        }
    });
    it('crea datos con pendingRemoval false cuando el usuario no existe', async () => {
        mockFindUserData.mockRejectedValue(new UserDataNotFoundError());
        mockTablesDb.createRow.mockResolvedValue({$id: 'u1'});
        await createUserData(user);
        expect(mockTablesDb.createRow).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({pendingRemoval: false}),
        }));
    });
});
