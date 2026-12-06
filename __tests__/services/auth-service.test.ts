import {
    closeCurrentSession,
    convertUser,
    createUserData,
    getLoggedInUser,
    isCurrentSessionAnonymous,
    signInAsAnonymous,
    startLoginProcess,
} from '@/services/auth-service';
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
jest.mock('expo-auth-session', () => ({makeRedirectUri: jest.fn().mockReturnValue('https://localhost/login')}));
jest.mock('expo-web-browser', () => ({openAuthSessionAsync: jest.fn()}));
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
jest.mock('expo-notifications', () => ({
    getDevicePushTokenAsync: jest.fn(),
}));

import {account, tablesDb} from '@/appwrite-client';
import {findUserData, createInitialUserData} from '@/services/data-service';
import {clearAnonymousPushTarget, releaseDevicePushTarget} from '@/services/push-target-service';
import * as WebBrowser from 'expo-web-browser';
import * as Notifications from 'expo-notifications';
import {makeRedirectUri} from 'expo-auth-session';

const mockAccount = account as any;
const mockTablesDb = tablesDb as any;
const mockFindUserData = findUserData as jest.Mock;
const mockCreateInitialUserData = createInitialUserData as jest.Mock;
const mockOpenAuthSessionAsync = WebBrowser.openAuthSessionAsync as jest.Mock;
const mockMakeRedirectUri = makeRedirectUri as jest.Mock;
const mockClearAnonymousPushTarget = clearAnonymousPushTarget as jest.Mock;
const mockReleaseDevicePushTarget = releaseDevicePushTarget as jest.Mock;
const mockGetDevicePushTokenAsync = Notifications.getDevicePushTokenAsync as jest.Mock;

beforeEach(() => {
    jest.resetAllMocks();
    // resetAllMocks clears the factory mockReturnValue; restore it here.
    mockMakeRedirectUri.mockReturnValue('https://localhost/login');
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
});

describe('convertUser', () => {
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

describe('getLoggedInUser', () => {
    it('devuelve el usuario convertido cuando la sesión es válida', async () => {
        mockAccount.get.mockResolvedValue({$id: 'u1', name: 'John', email: 'j@x.com', $createdAt: '2020', prefs: {}});
        mockAccount.getSession.mockResolvedValue({provider: 'google'});
        const user = await getLoggedInUser();
        expect(user.id).toBe('u1');
        expect(user.isAnonymous).toBe(false);
    });
    it('lanza LoggedUserNotFoundError cuando account.get falla', async () => {
        mockAccount.get.mockRejectedValue({code: 401, message: 'no session'});
        await expect(getLoggedInUser()).rejects.toBeInstanceOf(LoggedUserNotFoundError);
    });
    it('lanza AccountBlockedError cuando la cuenta está bloqueada (401 user_blocked)', async () => {
        mockAccount.get.mockRejectedValue({code: 401, type: 'user_blocked', message: 'blocked'});
        await expect(getLoggedInUser()).rejects.toBeInstanceOf(AccountBlockedError);
    });
});

describe('isCurrentSessionAnonymous', () => {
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

describe('signInAsAnonymous', () => {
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
        await new Promise(r => setImmediate(r));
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

    it('libera el push target del dispositivo antes de reemplazar la sesión', async () => {
        mockGetDevicePushTokenAsync.mockResolvedValue({data: 'fcm-token'});
        mockAccount.deleteSession.mockResolvedValue({});
        mockAccount.createAnonymousSession.mockResolvedValue({});
        mockAccount.get.mockResolvedValue({$id: 'u2', $createdAt: '2020'});
        mockAccount.getSession.mockResolvedValue({provider: 'anonymous'});

        await signInAsAnonymous(true);

        expect(mockReleaseDevicePushTarget).toHaveBeenCalledWith('fcm-token');
        expect(mockAccount.deleteSession).toHaveBeenCalled();
    });
});

describe('closeCurrentSession', () => {
    it('libera el push target del dispositivo y cierra la sesión', async () => {
        mockGetDevicePushTokenAsync.mockResolvedValue({data: 'fcm-token'});
        mockAccount.deleteSession.mockResolvedValue({});

        await closeCurrentSession();

        expect(mockReleaseDevicePushTarget).toHaveBeenCalledWith('fcm-token');
        expect(mockAccount.deleteSession).toHaveBeenCalledWith({sessionId: 'current'});
    });

    it('cierra la sesión aunque no se pueda obtener el token push', async () => {
        mockGetDevicePushTokenAsync.mockRejectedValue(new Error('no token'));
        mockAccount.deleteSession.mockResolvedValue({});

        await closeCurrentSession();

        expect(mockReleaseDevicePushTarget).not.toHaveBeenCalled();
        expect(mockAccount.deleteSession).toHaveBeenCalledWith({sessionId: 'current'});
    });

    it('propaga el error si deleteSession falla', async () => {
        mockGetDevicePushTokenAsync.mockResolvedValue({data: 'fcm-token'});
        mockAccount.deleteSession.mockRejectedValue(new Error('logout failed'));

        await expect(closeCurrentSession()).rejects.toThrow('logout failed');
    });
});

describe('createUserData', () => {
    const user: AuthUser = {id: 'u1', isAnonymous: false, name: 'John'};

    it('no crea datos si el usuario ya existe', async () => {
        mockFindUserData.mockResolvedValue({$id: 'u1'});
        await createUserData(user);
        expect(mockTablesDb.createRow).not.toHaveBeenCalled();
    });
    it('crea datos cuando el usuario no existe (findUserData rechaza)', async () => {
        mockFindUserData.mockRejectedValue(new UserDataNotFoundError());
        mockTablesDb.createRow.mockResolvedValue({$id: 'u1'});
        await createUserData(user);
        expect(mockTablesDb.createRow).toHaveBeenCalledWith(expect.objectContaining({
            rowId: 'u1',
            data: expect.objectContaining({userId: 'u1'}),
        }));
    });
    it('crea con suscripciones y preferencias por defecto', async () => {
        mockFindUserData.mockRejectedValue(new UserDataNotFoundError());
        mockTablesDb.createRow.mockResolvedValue({$id: 'u1'});
        await createUserData(user);
        const call = mockTablesDb.createRow.mock.calls[0][0];
        expect(call.data.notifyNearbyEvents).toBe(true);
        expect(call.data.notifyNearbyOutages).toBe(true);
        expect(call.data.notifyNewData).toBe(true);
        // AI usage is tracked by the assistant support process, not by the app
        expect(call.data).not.toHaveProperty('aiCalls');
        expect(call.data).not.toHaveProperty('lastAiUsage');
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

describe('startLoginProcess', () => {
    beforeEach(() => {
        // Default: non-anonymous session
        mockAccount.getSession.mockResolvedValue({provider: 'google'});
        mockAccount.createOAuth2Token.mockReturnValue('https://appwrite/oauth/google');
    });

    it('devuelve el usuario cuando el redirect OAuth trae secret y userId', async () => {
        mockOpenAuthSessionAsync.mockResolvedValue({type: 'success', url: 'https://localhost/login?secret=abc&userId=u1'});
        mockAccount.createSession.mockResolvedValue({});
        mockAccount.get.mockResolvedValue({$id: 'u1', name: 'John', $createdAt: '2020'});
        const user = await startLoginProcess('login');
        expect(user).not.toBeNull();
        expect(user!.id).toBe('u1');
        expect(mockAccount.createSession).toHaveBeenCalledWith({userId: 'u1', secret: 'abc'});
    });

    it('devuelve null cuando el usuario cancela el login', async () => {
        mockOpenAuthSessionAsync.mockResolvedValue({type: 'cancel'});
        await expect(startLoginProcess()).resolves.toBeNull();
        expect(mockAccount.createSession).not.toHaveBeenCalled();
    });

    it('devuelve null cuando el redirect no trae credenciales', async () => {
        mockOpenAuthSessionAsync.mockResolvedValue({type: 'success', url: 'https://localhost/login'});
        await expect(startLoginProcess()).resolves.toBeNull();
        expect(mockAccount.createSession).not.toHaveBeenCalled();
    });

    it('lanza AccountBlockedError cuando el redirect trae un error user_blocked', async () => {
        const error = encodeURIComponent(JSON.stringify({type: 'user_blocked', message: 'blocked'}));
        mockOpenAuthSessionAsync.mockResolvedValue({type: 'success', url: `https://localhost/login?error=${error}`});
        await expect(startLoginProcess()).rejects.toBeInstanceOf(AccountBlockedError);
        expect(mockAccount.createSession).not.toHaveBeenCalled();
    });

    it('lanza AccountBlockedError cuando createOAuth2Token lanza user_blocked crudo', async () => {
        mockAccount.createOAuth2Token.mockImplementation(() => {
            throw {code: 401, type: 'user_blocked'};
        });
        await expect(startLoginProcess()).rejects.toBeInstanceOf(AccountBlockedError);
    });

    it('lanza AccountBlockedError cuando createSession rechaza con user_blocked crudo', async () => {
        mockOpenAuthSessionAsync.mockResolvedValue({type: 'success', url: 'https://localhost/login?secret=abc&userId=u1'});
        mockAccount.createSession.mockRejectedValue({code: 401, type: 'user_blocked'});
        await expect(startLoginProcess()).rejects.toBeInstanceOf(AccountBlockedError);
    });

    it('devuelve null cuando el redirect trae un error OAuth no bloqueado', async () => {
        const error = encodeURIComponent(JSON.stringify({type: 'general_error'}));
        mockOpenAuthSessionAsync.mockResolvedValue({type: 'success', url: `https://localhost/login?error=${error}`});
        await expect(startLoginProcess()).resolves.toBeNull();
        expect(mockAccount.createSession).not.toHaveBeenCalled();
    });

    it('reintenta createSession (delete + create) si la sesión anónima estaba activa', async () => {
        // Active anonymous session
        mockAccount.getSession.mockResolvedValueOnce({provider: 'anonymous'});
        mockOpenAuthSessionAsync.mockResolvedValue({type: 'success', url: 'https://localhost/login?secret=abc&userId=u1'});
        mockAccount.createSession
            .mockRejectedValueOnce({message: 'session is active'})
            .mockResolvedValueOnce({});
        mockAccount.deleteSession.mockResolvedValue({});
        mockAccount.get.mockResolvedValue({$id: 'u1', $createdAt: '2020'});

        const user = await startLoginProcess();
        expect(user).not.toBeNull();
        expect(mockClearAnonymousPushTarget).toHaveBeenCalledTimes(1);
        expect(mockAccount.deleteSession).toHaveBeenCalledWith({sessionId: 'current'});
        expect(mockAccount.createSession).toHaveBeenCalledTimes(2);
    });
});
