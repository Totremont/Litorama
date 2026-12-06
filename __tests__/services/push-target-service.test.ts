import {clearAnonymousPushTarget, releaseDevicePushTarget} from '@/services/push-target-service';

jest.mock('@/appwrite-client', () => ({
    account: {
        get: jest.fn(),
        getSession: jest.fn(),
        deletePushTarget: jest.fn(),
    },
    tablesDb: {},
    storage: {}, functions: {}, ID: {}, Query: {},
    OAuthProvider: {Google: 'google'},
    ExecutionMethod: {POST: 'POST'},
}));
jest.mock('@/services/data-service', () => ({
    findUserData: jest.fn(),
    clearUserPushTarget: jest.fn(),
}));

import {account} from '@/appwrite-client';
import {clearUserPushTarget, findUserData} from '@/services/data-service';

const mockAccount = account as any;
const mockFindUserData = findUserData as jest.Mock;
const mockClearUserPushTarget = clearUserPushTarget as jest.Mock;

beforeEach(() => {
    jest.resetAllMocks();
    mockAccount.getSession.mockResolvedValue({provider: 'anonymous'});
    mockAccount.get.mockResolvedValue({$id: 'u1'});
    mockFindUserData.mockResolvedValue({$id: 'u1', userId: 'u1', targetId: 't1'});
    mockClearUserPushTarget.mockResolvedValue(true);
});

describe('clearAnonymousPushTarget', () => {
    it('limpia el targetId almacenado cuando la sesión actual es anónima', async () => {
        await clearAnonymousPushTarget();
        expect(mockClearUserPushTarget).toHaveBeenCalledWith('u1');
    });

    it('no toca el targetId cuando la sesión no es anónima', async () => {
        mockAccount.getSession.mockResolvedValue({provider: 'google'});
        await clearAnonymousPushTarget();
        expect(mockFindUserData).not.toHaveBeenCalled();
        expect(mockClearUserPushTarget).not.toHaveBeenCalled();
    });

    it('no escribe si no hay un targetId almacenado', async () => {
        mockFindUserData.mockResolvedValue({$id: 'u1', userId: 'u1', targetId: null});
        await clearAnonymousPushTarget();
        expect(mockClearUserPushTarget).not.toHaveBeenCalled();
    });

    it('no propaga errores si falla la consulta de sesión', async () => {
        mockAccount.getSession.mockRejectedValue(new Error('no session'));
        await expect(clearAnonymousPushTarget()).resolves.toBeUndefined();
        expect(mockClearUserPushTarget).not.toHaveBeenCalled();
    });

    it('no propaga errores si falla la limpieza del targetId', async () => {
        mockClearUserPushTarget.mockRejectedValue(new Error('db down'));
        await expect(clearAnonymousPushTarget()).resolves.toBeUndefined();
    });
});

describe('releaseDevicePushTarget', () => {
    it('elimina el target cuyo identifier coincide y limpia el targetId almacenado', async () => {
        mockAccount.get.mockResolvedValue({
            $id: 'u1',
            targets: [
                {$id: 'other-target', identifier: 'other-token'},
                {$id: 'device-target', identifier: 'fcm-token'},
            ],
        });
        mockFindUserData.mockResolvedValue({$id: 'u1', userId: 'u1', targetId: 'device-target'});

        await releaseDevicePushTarget('fcm-token');

        expect(mockAccount.deletePushTarget).toHaveBeenCalledWith({targetId: 'device-target'});
        expect(mockClearUserPushTarget).toHaveBeenCalledWith('u1');
    });

    it('elimina el target pero no toca un targetId almacenado de otro dispositivo', async () => {
        mockAccount.get.mockResolvedValue({
            $id: 'u1',
            targets: [{$id: 'device-target', identifier: 'fcm-token'}],
        });
        mockFindUserData.mockResolvedValue({$id: 'u1', userId: 'u1', targetId: 'phone-target'});

        await releaseDevicePushTarget('fcm-token');

        expect(mockAccount.deletePushTarget).toHaveBeenCalledWith({targetId: 'device-target'});
        expect(mockClearUserPushTarget).not.toHaveBeenCalled();
    });

    it('no hace nada si ningún target coincide con el identifier', async () => {
        mockAccount.get.mockResolvedValue({
            $id: 'u1',
            targets: [{$id: 'other-target', identifier: 'other-token'}],
        });

        await releaseDevicePushTarget('fcm-token');

        expect(mockAccount.deletePushTarget).not.toHaveBeenCalled();
        expect(mockFindUserData).not.toHaveBeenCalled();
        expect(mockClearUserPushTarget).not.toHaveBeenCalled();
    });

    it('no hace nada si el usuario no tiene targets', async () => {
        mockAccount.get.mockResolvedValue({$id: 'u1'});

        await releaseDevicePushTarget('fcm-token');

        expect(mockAccount.deletePushTarget).not.toHaveBeenCalled();
    });

    it('no propaga errores si deletePushTarget falla', async () => {
        mockAccount.get.mockResolvedValue({
            $id: 'u1',
            targets: [{$id: 'device-target', identifier: 'fcm-token'}],
        });
        mockAccount.deletePushTarget.mockRejectedValue(new Error('boom'));

        await expect(releaseDevicePushTarget('fcm-token')).resolves.toBeUndefined();
        expect(mockClearUserPushTarget).not.toHaveBeenCalled();
    });
});
