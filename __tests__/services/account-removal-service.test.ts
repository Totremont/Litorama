import {closeAccountSessions, requestAccountRemoval} from '@/services/account-removal-service';
import {appwriteProjectIds, tableIds} from '@/utils/appwrite';
import type {AuthUser} from '@/utils/types/shared-types';

jest.mock('@/appwrite-client', () => ({
    account: {
        deleteSessions: jest.fn(),
    },
    tablesDb: {updateRow: jest.fn()},
    storage: {}, functions: {}, ID: {}, Query: {},
    OAuthProvider: {Google: 'google'},
    ExecutionMethod: {POST: 'POST'},
}));
jest.mock('@/services/auth-service', () => ({
    getLoggedInUser: jest.fn(),
}));

import {account, tablesDb} from '@/appwrite-client';
import {getLoggedInUser} from '@/services/auth-service';

const mockAccount = account as any;
const mockTablesDb = tablesDb as any;
const mockGetLoggedInUser = getLoggedInUser as jest.Mock;

const user: AuthUser = {id: 'u1', isAnonymous: false, name: 'John'};

beforeEach(() => {
    jest.resetAllMocks();
    mockGetLoggedInUser.mockResolvedValue(user);
    mockTablesDb.updateRow.mockResolvedValue({$id: 'u1', pendingRemoval: true});
    mockAccount.deleteSessions.mockResolvedValue({});
});

describe('requestAccountRemoval', () => {
    it('marca pendingRemoval y cierra las sesiones devolviendo true', async () => {
        await expect(requestAccountRemoval()).resolves.toBe(true);
        expect(mockTablesDb.updateRow).toHaveBeenCalledWith({
            databaseId: appwriteProjectIds.DATABASE_ID,
            tableId: tableIds.USER_DATA,
            rowId: 'u1',
            data: {pendingRemoval: true, targetId: null},
        });
        expect(mockAccount.deleteSessions).toHaveBeenCalledTimes(1);
    });

    it('no cierra sesiones si falla la escritura del marcador', async () => {
        mockTablesDb.updateRow.mockRejectedValue(new Error('db down'));
        await expect(requestAccountRemoval()).rejects.toThrow('db down');
        expect(mockAccount.deleteSessions).not.toHaveBeenCalled();
    });

    it('rechaza si la respuesta no confirma el marcador', async () => {
        mockTablesDb.updateRow.mockResolvedValue({$id: 'u1', pendingRemoval: false});
        await expect(requestAccountRemoval()).rejects.toThrow();
        expect(mockAccount.deleteSessions).not.toHaveBeenCalled();
    });

    it('devuelve false cuando deleteSessions falla sin revertir el marcador', async () => {
        mockAccount.deleteSessions.mockRejectedValue(new Error('sessions down'));
        await expect(requestAccountRemoval()).resolves.toBe(false);
        expect(mockTablesDb.updateRow).toHaveBeenCalledTimes(1);
    });

    it('no cierra sesiones hasta que el marcador quede persistido', async () => {
        let resolveUpdate: (v: unknown) => void = () => {};
        mockTablesDb.updateRow.mockImplementation(() => new Promise(r => { resolveUpdate = r; }));
        const pending = requestAccountRemoval();
        await new Promise(resolve => setImmediate(resolve));
        expect(mockTablesDb.updateRow).toHaveBeenCalled();
        expect(mockAccount.deleteSessions).not.toHaveBeenCalled();
        resolveUpdate({$id: 'u1', pendingRemoval: true});
        await pending;
        expect(mockAccount.deleteSessions).toHaveBeenCalledTimes(1);
    });

    it('aplica la misma mutación parcial para cuentas anónimas', async () => {
        mockGetLoggedInUser.mockResolvedValue({id: 'u2', isAnonymous: true, name: 'Anonimo'});
        await expect(requestAccountRemoval()).resolves.toBe(true);
        expect(mockTablesDb.updateRow).toHaveBeenCalledWith(expect.objectContaining({
            tableId: tableIds.USER_DATA,
            rowId: 'u2',
            data: {pendingRemoval: true, targetId: null},
        }));
    });

    it('propaga el error de getLoggedInUser sin mutaciones', async () => {
        mockGetLoggedInUser.mockRejectedValue(new Error('no user'));
        await expect(requestAccountRemoval()).rejects.toThrow('no user');
        expect(mockTablesDb.updateRow).not.toHaveBeenCalled();
        expect(mockAccount.deleteSessions).not.toHaveBeenCalled();
    });
});

describe('closeAccountSessions', () => {
    it('devuelve true al cerrar todas las sesiones', async () => {
        await expect(closeAccountSessions()).resolves.toBe(true);
    });
    it('devuelve false sin propagar errores de autenticación', async () => {
        mockAccount.deleteSessions.mockRejectedValue({code: 401, type: 'user_unauthorized'});
        await expect(closeAccountSessions()).resolves.toBe(false);
    });
});
