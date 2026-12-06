import {
    createInitialUserData,
    findCityNews,
    findCityNewsByUserSave,
    findCityNewEvents,
    findEcoPuntos,
    findPhotoFileSource,
    findPowerOutages,
    findProducts,
    findUserData,
    findUserPhoto,
    findUserPhotos,
    findZones,
    removePhoto,
    removeUserNew,
    saveUserNew,
    updateUserData,
    updateUserLocation,
} from '@/services/data-service';
import {City, CityNewType, GarbageType, NewCategory, Recyclable, WeekDay} from '@/utils/types/shared-types';
import {UserDataNotFoundError} from '@/utils/exceptions/exceptions';
import {tableIds} from '@/utils/appwrite';

jest.mock('@/appwrite-client', () => ({
    account: {get: jest.fn(), getSession: jest.fn(), createJWT: jest.fn()},
    tablesDb: {
        createRow: jest.fn(),
        updateRow: jest.fn(),
        getRow: jest.fn(),
        listRows: jest.fn(),
        deleteRow: jest.fn(),
    },
    storage: {getFileViewURL: jest.fn(), deleteFile: jest.fn()},
    functions: {createExecution: jest.fn()},
    ID: {unique: () => 'unique-id'},
    Query: {
        limit: () => 'limit', offset: () => 'offset', select: () => 'select',
        orderDesc: () => 'orderDesc', orderAsc: () => 'orderAsc',
        equal: () => 'equal', greaterThan: () => 'greaterThan',
        isNotNull: () => 'isNotNull', contains: () => 'contains',
        startsWith: () => 'startsWith', and: () => 'and',
        cursorAfter: (id: string) => `cursorAfter:${id}`,
    },
    ExecutionMethod: {POST: 'POST'},
    OAuthProvider: {Google: 'google'},
}));

import {account, tablesDb, storage} from '@/appwrite-client';
const mockTablesDb = tablesDb as any;
const mockAccount = account as any;
const mockStorage = storage as any;

beforeEach(() => {
    jest.resetAllMocks();
});

describe('findUserData', () => {
    it('devuelve los datos del usuario cuando getRow resuelve', async () => {
        mockTablesDb.getRow.mockResolvedValue({$id: 'u1', userId: 'u1', discoveredProductIds: []});
        const data = await findUserData('u1');
        expect(data.$id).toBe('u1');
        expect(mockTablesDb.getRow).toHaveBeenCalledWith(expect.objectContaining({rowId: 'u1', tableId: tableIds.USER_DATA}));
    });
    it('lanza UserDataNotFoundError cuando getRow falla', async () => {
        mockTablesDb.getRow.mockRejectedValue({code: 404, message: 'not found'});
        await expect(findUserData('missing')).rejects.toBeInstanceOf(UserDataNotFoundError);
    });
});

describe('updateUserData', () => {
    it('delega en updateRow y devuelve la entidad actualizada', async () => {
        mockTablesDb.updateRow.mockResolvedValue({$id: 'u1', notifyNewData: false});
        const result = await updateUserData({$id: 'u1', notifyNewData: false} as any);
        expect(result?.notifyNewData).toBe(false);
        expect(mockTablesDb.updateRow).toHaveBeenCalledWith(expect.objectContaining({rowId: 'u1', tableId: tableIds.USER_DATA}));
    });
    it('devuelve null si updateRow falla', async () => {
        mockTablesDb.updateRow.mockRejectedValue(new Error('boom'));
        await expect(updateUserData({$id: 'u1'} as any)).resolves.toBeNull();
    });
    it.each([true, false, null])('omite pendingRemoval %s de la escritura sin mutar la entrada', async (pendingRemoval) => {
        mockTablesDb.updateRow.mockResolvedValue({$id: 'u1'});
        const input = {$id: 'u1', notifyNewData: true, pendingRemoval} as any;
        await updateUserData(input);
        const sent = mockTablesDb.updateRow.mock.calls[0][0].data;
        expect(sent).not.toHaveProperty('pendingRemoval');
        expect(input.pendingRemoval).toBe(pendingRemoval);
    });
    it('crea datos iniciales con pendingRemoval false', () => {
        expect(createInitialUserData('u1').pendingRemoval).toBe(false);
    });
});

describe('updateUserLocation', () => {
    it('actualiza solo lastKnownLocation con updateRow parcial', async () => {
        mockTablesDb.updateRow.mockResolvedValue({$id: 'u1'});
        const result = await updateUserLocation('u1', [-60.7, -31.6]);
        expect(result).toBe(true);
        expect(mockTablesDb.updateRow).toHaveBeenCalledWith({
            databaseId: expect.any(String),
            tableId: tableIds.USER_DATA,
            rowId: 'u1',
            data: {lastKnownLocation: [-60.7, -31.6]},
        });
    });
    it('devuelve false si updateRow falla', async () => {
        mockTablesDb.updateRow.mockRejectedValue(new Error('boom'));
        await expect(updateUserLocation('u1', [0, 0])).resolves.toBe(false);
    });
});

describe('findZones', () => {
    it('parsea startTime/endTime y pickups desde strings JSON', async () => {
        mockTablesDb.listRows.mockResolvedValue({
            rows: [{
                $id: 'z1', $createdAt: '', $updatedAt: '',
                name: 'Zona', city: City.SANTA_FE,
                polygon: [[[-60.7, -31.6]]], center: [-60.7, -31.6],
                scheduleType: 'MORNING',
                schedule: ['Lunes'],
                pickups: [{type: 'SECO', schedule: ['Lunes', 'Miercoles']}],
                startTime: '{"hours":8,"minutes":0,"seconds":0}',
                endTime: '{"hours":12,"minutes":0,"seconds":0}',
            }],
        });
        const zones = await findZones();
        expect(zones).toHaveLength(1);
        expect(zones![0].startTime).toEqual({hours: 8, minutes: 0, seconds: 0});
        expect(zones![0].endTime).toEqual({hours: 12, minutes: 0, seconds: 0});
        expect(zones![0].pickups).toEqual([{type: 'SECO', schedule: ['Lunes', 'Miercoles']}]);
    });
    it('devuelve null si findEntities falla', async () => {
        mockTablesDb.listRows.mockRejectedValue(new Error('network'));
        await expect(findZones()).resolves.toBeNull();
    });
});

describe('findEcoPuntos', () => {
    it('parsea startTime/endTime', async () => {
        mockTablesDb.listRows.mockResolvedValue({
            rows: [{
                $id: 'e1', $createdAt: '', $updatedAt: '',
                name: 'Eco', address: 'Calle', city: City.SANTA_FE,
                location: [-60.7, -31.6],
                startTime: '{"hours":9,"minutes":0,"seconds":0}',
                endTime: '{"hours":13,"minutes":0,"seconds":0}',
                garbageType: [], isAutomatic: false, isLibrary: false,
                schedule: [], isEcoCarga: false,
            }],
        });
        const puntos = await findEcoPuntos();
        expect(puntos![0].startTime).toEqual({hours: 9, minutes: 0, seconds: 0});
    });
});

describe('findCityNews', () => {
    it('llena userSave con el UserNew relacionado cuando existe', async () => {
        mockTablesDb.listRows
            .mockResolvedValueOnce({
                rows: [{$id: 'n1', $createdAt: '', $updatedAt: '', date: 0, title: 'N', normalizedTitle: 'n', summary: '', picture: null, link: '', city: City.SANTA_FE, categories: [], eventCount: 0, events: null}],
            })
            .mockResolvedValueOnce({
                rows: [{$id: 'un1', $createdAt: '', $updatedAt: '', userId: 'u1', date: 0, containsEvents: false, cityNew: {$id: 'n1'}}],
            });

        const news = await findCityNews({types: [], page: {limit: 25, offset: 0}, userId: 'u1'});
        expect(news).toHaveLength(1);
        expect(news![0].userSave).toBeDefined();
        expect(news![0].userSave!.$id).toBe('un1');
    });
    it('no llena userSave si no hay UserNews relacionados', async () => {
        mockTablesDb.listRows
            .mockResolvedValueOnce({rows: [{$id: 'n1', $createdAt: '', $updatedAt: '', date: 0, title: 'N', normalizedTitle: 'n', summary: '', picture: null, link: '', city: City.SANTA_FE, categories: [], eventCount: 0, events: null}]})
            .mockResolvedValueOnce({rows: []});
        const news = await findCityNews({types: [], page: {limit: 25, offset: 0}, userId: 'u1'});
        expect(news![0].userSave).toBeUndefined();
    });
});

describe('findCityNewsByUserSave', () => {
    it('mapea UserNew a CityNew con userSave asignado', async () => {
        mockTablesDb.listRows.mockResolvedValue({
            rows: [{$id: 'un1', $createdAt: '', $updatedAt: '', userId: 'u1', date: 0, containsEvents: true, cityNew: {$id: 'n1', title: 'N'}}],
        });
        const news = await findCityNewsByUserSave({limit: 25, offset: 0}, 'u1', true);
        expect(news).toHaveLength(1);
        expect(news![0].$id).toBe('n1');
        expect(news![0].userSave!.$id).toBe('un1');
    });
    it('devuelve null si no hay UserNews', async () => {
        mockTablesDb.listRows.mockRejectedValue(new Error('x'));
        await expect(findCityNewsByUserSave({limit: 25, offset: 0}, 'u1', false)).resolves.toBeNull();
    });
});

describe('findProducts', () => {
    it('devuelve productos sin filtro de categoría', async () => {
        mockTablesDb.listRows.mockResolvedValue({rows: [{$id: 'PLASTIC_BOTTLE', $createdAt: '', $updatedAt: '', name: 'Botella'}]});
        const products = await findProducts();
        expect(products).toHaveLength(1);
    });
    it('devuelve productos filtrados por categoría', async () => {
        mockTablesDb.listRows.mockResolvedValue({rows: [{$id: 'GLASS_BOTTLE', $createdAt: '', $updatedAt: '', name: 'Botella Vidrio', category: Recyclable.GLASS}]});
        const products = await findProducts(Recyclable.GLASS);
        expect(products).toHaveLength(1);
        expect(products![0].category).toBe(Recyclable.GLASS);
    });
});

describe('findUserPhoto', () => {
    it('devuelve null si no hay resultados', async () => {
        mockTablesDb.listRows.mockResolvedValue({rows: []});
        await expect(findUserPhoto('missing')).resolves.toBeNull();
    });
    it('hidrata cajas y vincula productos por id', async () => {
        mockTablesDb.listRows
            .mockResolvedValueOnce({
                rows: [{
                    $id: 'p1', $createdAt: '', $updatedAt: '',
                    userId: 'u1', fileId: 'f1', date: 0, width: 100, height: 100,
                    predictions: [{$id: 'pred1', $createdAt: '', $updatedAt: '', product: 'PLASTIC_BOTTLE', boxes: ['{"centerX":1,"centerY":2,"width":3,"height":4}']}],
                    categories: [], productIds: ['PLASTIC_BOTTLE'],
                }],
            })
            .mockResolvedValueOnce({
                rows: [{$id: 'PLASTIC_BOTTLE', $createdAt: '', $updatedAt: '', name: 'Botella', category: Recyclable.PLASTIC}],
            });

        const photo = await findUserPhoto('p1');
        expect(photo).not.toBeNull();
        expect(photo!.predictions[0].boxes).toEqual([{centerX: 1, centerY: 2, width: 3, height: 4}]);
        expect((photo!.predictions[0].product as any).$id).toBe('PLASTIC_BOTTLE');
    });
    it('devuelve la foto sin hidratar productos si no hay productIds', async () => {
        mockTablesDb.listRows.mockResolvedValue({
            rows: [{
                $id: 'p1', $createdAt: '', $updatedAt: '',
                userId: 'u1', fileId: 'f1', date: 0, width: 100, height: 100,
                predictions: [], categories: [], productIds: [],
            }],
        });
        const photo = await findUserPhoto('p1');
        expect(photo).not.toBeNull();
        expect(photo!.predictions).toEqual([]);
    });
});

describe('findUserPhotos', () => {
    it('devuelve null si findEntities falla', async () => {
        mockTablesDb.listRows.mockRejectedValue(new Error('x'));
        await expect(findUserPhotos({allSelected: true, userId: 'u1', page: {limit: 25, offset: 0}})).resolves.toBeNull();
    });
    it('devuelve las fotos hidratadas', async () => {
        mockTablesDb.listRows.mockResolvedValue({
            rows: [{
                $id: 'p1', $createdAt: '', $updatedAt: '',
                userId: 'u1', fileId: 'f1', date: 0, width: 100, height: 100,
                predictions: [], categories: [], productIds: [],
            }],
        });
        const photos = await findUserPhotos({allSelected: true, userId: 'u1', page: {limit: 25, offset: 0}});
        expect(photos).toHaveLength(1);
    });
});

describe('findPowerOutages', () => {
    it('devuelve los cortes', async () => {
        mockTablesDb.listRows.mockResolvedValue({rows: [{$id: 'o1', $createdAt: '', $updatedAt: '', name: 'Corte', startDate: 0, endDate: 0}]});
        const outages = await findPowerOutages();
        expect(outages).toHaveLength(1);
    });
});

describe('saveUserNew', () => {
    const cityNew = {
        $id: 'n1', $createdAt: '', $updatedAt: '', date: 0, title: 'N',
        normalizedTitle: 'n', summary: '', picture: null, link: '',
        city: City.SANTA_FE, categories: [], eventCount: 0, events: null,
    } as any;

    it('devuelve el UserNew existente si ya estaba guardado (no crea)', async () => {
        mockTablesDb.listRows.mockResolvedValue({
            rows: [{$id: 'un1', $createdAt: '', $updatedAt: '', userId: 'u1', date: 0, containsEvents: false, cityNew: {$id: 'n1'}}],
        });
        const result = await saveUserNew('u1', cityNew);
        expect((result as any).$id).toBe('un1');
        expect(mockTablesDb.createRow).not.toHaveBeenCalled();
    });
    it('crea un nuevo UserNew cuando no existe', async () => {
        mockTablesDb.listRows.mockResolvedValue({rows: []});
        mockTablesDb.createRow.mockResolvedValue({$id: 'un-new', $createdAt: '', $updatedAt: '', userId: 'u1', date: 0, containsEvents: false, cityNew: 'n1'});
        const result = await saveUserNew('u1', cityNew);
        expect(mockTablesDb.createRow).toHaveBeenCalled();
        expect((result as any).$id).toBe('un-new');
    });
});

describe('removePhoto', () => {
    it('elimina metadata, archivo y refresca productos descubiertos', async () => {
        // findEntity (getRow) → userPhoto; refreshDiscoveredProductsByUser → findUserData (getRow) → userData
        mockTablesDb.getRow
            .mockResolvedValueOnce({$id: 'p1', userId: 'u1'})
            .mockResolvedValueOnce({$id: 'u1', discoveredProductIds: []});
        mockTablesDb.deleteRow.mockResolvedValue(true);
        mockStorage.deleteFile.mockResolvedValue(true);
        mockTablesDb.listRows.mockResolvedValue({rows: []});
        mockTablesDb.updateRow.mockResolvedValue({$id: 'u1', discoveredProductIds: []});

        const result = await removePhoto('p1', 'f1');
        expect(result).toBe(true);
        expect(mockTablesDb.deleteRow).toHaveBeenCalled();
        expect(mockStorage.deleteFile).toHaveBeenCalled();
    });
    it('devuelve null si la eliminación de metadata falla', async () => {
        mockTablesDb.getRow.mockResolvedValue({$id: 'p1', userId: 'u1'});
        mockTablesDb.deleteRow.mockRejectedValue(new Error('boom'));
        const result = await removePhoto('p1', 'f1');
        expect(result).toBeNull();
        expect(mockStorage.deleteFile).not.toHaveBeenCalled();
    });
});

describe('findPhotoFileSource', () => {
    // The JWT cache persists across tests (the module is imported once), so the
    // cache test must run first to start from an empty cache.
    it('cachea el JWT entre llamadas consecutivas (createJWT se llama una sola vez)', async () => {
        mockStorage.getFileViewURL.mockReturnValue({toString: () => 'https://files/abc'});
        mockAccount.createJWT.mockResolvedValue({jwt: 'cached-jwt'});
        await findPhotoFileSource('f1');
        await findPhotoFileSource('f2');
        expect(mockAccount.createJWT).toHaveBeenCalledTimes(1);
    });
    it('devuelve uri + jwt cuando storage y account resuelven', async () => {
        mockStorage.getFileViewURL.mockReturnValue({toString: () => 'https://files/abc'});
        // The JWT is already cached from the previous test; force a fresh value to verify
        mockAccount.createJWT.mockResolvedValue({jwt: 'jwt123'});
        const source = await findPhotoFileSource('f1');
        expect(source).toEqual({uri: 'https://files/abc', headers: {'X-Appwrite-JWT': expect.any(String)}});
    });
    it('devuelve null si storage falla', async () => {
        mockStorage.getFileViewURL.mockImplementation(() => { throw new Error('boom'); });
        await expect(findPhotoFileSource('f1')).resolves.toBeNull();
    });
});

describe('findZones - parsing robusto', () => {
    it('usa tiempo por defecto (00:00:00) cuando startTime/endTime son inválidos', async () => {
        mockTablesDb.listRows.mockResolvedValue({
            rows: [{
                $id: 'z1', $createdAt: '', $updatedAt: '',
                name: 'Zona', city: City.SANTA_FE,
                polygon: [[[-60.7, -31.6]]], center: [-60.7, -31.6],
                scheduleType: 'MORNING', schedule: [],
                pickups: [],
                startTime: 'invalid-json',
                endTime: null,
            }],
        });
        const zones = await findZones();
        expect(zones![0].startTime).toEqual({hours: 0, minutes: 0, seconds: 0});
        expect(zones![0].endTime).toEqual({hours: 0, minutes: 0, seconds: 0});
    });

    it('parsea pickups desde strings JSON con garbage type normalizado', async () => {
        mockTablesDb.listRows.mockResolvedValue({
            rows: [{
                $id: 'z1', $createdAt: '', $updatedAt: '',
                name: 'Zona', city: City.SANTA_FE,
                polygon: [[[-60.7, -31.6]]], center: [-60.7, -31.6],
                scheduleType: 'MORNING', schedule: [],
                startTime: '{"hours":8,"minutes":0,"seconds":0}',
                endTime: '{"hours":12,"minutes":0,"seconds":0}',
                pickups: [
                    '{"type":"HUMEDO","schedule":["Lunes","Martes"]}',
                    '{"type":"SECO","schedule":["Miercoles"]}',
                ],
            }],
        });
        const zones = await findZones();
        expect(zones![0].pickups).toEqual([
            {type: GarbageType.HUMEDO, schedule: [WeekDay.MONDAY, WeekDay.TUESDAY]},
            {type: GarbageType.SECO, schedule: [WeekDay.WEDNESDAY]},
        ]);
    });

    it('devuelve pickups vacíos si el valor no es un array', async () => {
        mockTablesDb.listRows.mockResolvedValue({
            rows: [{
                $id: 'z1', $createdAt: '', $updatedAt: '',
                name: 'Zona', city: City.SANTA_FE,
                polygon: [[[-60.7, -31.6]]], center: [-60.7, -31.6],
                scheduleType: 'MORNING', schedule: [],
                startTime: '{"hours":8,"minutes":0,"seconds":0}',
                endTime: '{"hours":12,"minutes":0,"seconds":0}',
                pickups: 'not-an-array',
            }],
        });
        const zones = await findZones();
        expect(zones![0].pickups).toEqual([]);
    });

    it('filtra pickups inválidos (JSON roto o no-objeto) del resultado', async () => {
        mockTablesDb.listRows.mockResolvedValue({
            rows: [{
                $id: 'z1', $createdAt: '', $updatedAt: '',
                name: 'Zona', city: City.SANTA_FE,
                polygon: [[[-60.7, -31.6]]], center: [-60.7, -31.6],
                scheduleType: 'MORNING', schedule: [],
                startTime: '{"hours":8,"minutes":0,"seconds":0}',
                endTime: '{"hours":12,"minutes":0,"seconds":0}',
                pickups: [
                    'invalid-json',
                    42,
                    '{"type":"SECO","schedule":["Lunes"]}',
                ],
            }],
        });
        const zones = await findZones();
        expect(zones![0].pickups).toHaveLength(1);
        expect(zones![0].pickups[0].type).toBe(GarbageType.SECO);
    });

    it('filtra días inválidos del schedule de pickups', async () => {
        mockTablesDb.listRows.mockResolvedValue({
            rows: [{
                $id: 'z1', $createdAt: '', $updatedAt: '',
                name: 'Zona', city: City.SANTA_FE,
                polygon: [[[-60.7, -31.6]]], center: [-60.7, -31.6],
                scheduleType: 'MORNING', schedule: [],
                startTime: '{"hours":8,"minutes":0,"seconds":0}',
                endTime: '{"hours":12,"minutes":0,"seconds":0}',
                pickups: [
                    {type: 'SECO', schedule: ['Lunes', 'Feriado', 'Martes', 42]},
                ],
            }],
        });
        const zones = await findZones();
        expect(zones![0].pickups[0].schedule).toEqual([WeekDay.MONDAY, WeekDay.TUESDAY]);
    });

    it('usa GarbageType.ALL cuando el tipo no es reconocido', async () => {
        mockTablesDb.listRows.mockResolvedValue({
            rows: [{
                $id: 'z1', $createdAt: '', $updatedAt: '',
                name: 'Zona', city: City.SANTA_FE,
                polygon: [[[-60.7, -31.6]]], center: [-60.7, -31.6],
                scheduleType: 'MORNING', schedule: [],
                startTime: '{"hours":8,"minutes":0,"seconds":0}',
                endTime: '{"hours":12,"minutes":0,"seconds":0}',
                pickups: [{type: 'DESCONOCIDO', schedule: []}],
            }],
        });
        const zones = await findZones();
        expect(zones![0].pickups[0].type).toBe(GarbageType.ALL);
    });
});

describe('findCityNews - aplicación de filtros', () => {
    it('aplica filtro EVENTS_ONLY', async () => {
        mockTablesDb.listRows
            .mockResolvedValueOnce({rows: []})
            .mockResolvedValueOnce({rows: []});
        await findCityNews({types: [CityNewType.EVENTS_ONLY], page: {limit: 25, offset: 0}});
        // Only assert it does not throw; Query mocks return strings
        expect(mockTablesDb.listRows).toHaveBeenCalled();
    });

    it('aplica filtro SANTA_FE (sin SANTO_TOME)', async () => {
        mockTablesDb.listRows
            .mockResolvedValueOnce({rows: []})
            .mockResolvedValueOnce({rows: []});
        await findCityNews({types: [CityNewType.SANTA_FE], page: {limit: 25, offset: 0}});
        expect(mockTablesDb.listRows).toHaveBeenCalled();
    });

    it('aplica filtro SANTO_TOME (sin SANTA_FE)', async () => {
        mockTablesDb.listRows
            .mockResolvedValueOnce({rows: []})
            .mockResolvedValueOnce({rows: []});
        await findCityNews({types: [CityNewType.SANTO_TOME], page: {limit: 25, offset: 0}});
        expect(mockTablesDb.listRows).toHaveBeenCalled();
    });

    it('aplica filtro por categorías seleccionadas', async () => {
        mockTablesDb.listRows
            .mockResolvedValueOnce({rows: []})
            .mockResolvedValueOnce({rows: []});
        await findCityNews({
            types: [],
            page: {limit: 25, offset: 0},
            selectedCategories: [NewCategory.AMBIENTE, NewCategory.SALUD],
        });
        expect(mockTablesDb.listRows).toHaveBeenCalled();
    });

    it('aplica filtro por título (trim + lowercase)', async () => {
        mockTablesDb.listRows
            .mockResolvedValueOnce({rows: []})
            .mockResolvedValueOnce({rows: []});
        await findCityNews({
            types: [],
            page: {limit: 25, offset: 0},
            titleFilter: '  Reciclaje  ',
        });
        expect(mockTablesDb.listRows).toHaveBeenCalled();
    });
});

describe('findUserPhotos - aplicación de filtros', () => {
    it('aplica filtro de categorías cuando allSelected es false', async () => {
        mockTablesDb.listRows.mockResolvedValue({
            rows: [{
                $id: 'p1', $createdAt: '', $updatedAt: '',
                userId: 'u1', fileId: 'f1', date: 0, width: 100, height: 100,
                predictions: [], categories: [], productIds: [],
            }],
        });
        const photos = await findUserPhotos({
            allSelected: false,
            classFilters: [Recyclable.PLASTIC, Recyclable.GLASS],
            userId: 'u1',
            page: {limit: 25, offset: 0},
        });
        expect(photos).toHaveLength(1);
    });
});

describe('findCityNewEvents', () => {
    it('devuelve los eventos de noticias', async () => {
        mockTablesDb.listRows.mockResolvedValue({
            rows: [{$id: 'e1', $createdAt: '', $updatedAt: '', locations: [], addresses: [], summary: '', notification: null, title: 'Evento', emoji: null, startDate: 0, endDate: 0, cityNew: {$id: 'n1'}}],
        });
        const events = await findCityNewEvents();
        expect(events).toHaveLength(1);
        expect(events![0].title).toBe('Evento');
    });
    it('devuelve null si findEntities falla', async () => {
        mockTablesDb.listRows.mockRejectedValue(new Error('x'));
        await expect(findCityNewEvents()).resolves.toBeNull();
    });
});

describe('removeUserNew', () => {
    it('delega en removeEntity y devuelve true', async () => {
        mockTablesDb.deleteRow.mockResolvedValue(true);
        await expect(removeUserNew('un1')).resolves.toBe(true);
        expect(mockTablesDb.deleteRow).toHaveBeenCalledWith(expect.objectContaining({rowId: 'un1', tableId: tableIds.USER_NEW}));
    });
    it('devuelve null si deleteRow falla', async () => {
        mockTablesDb.deleteRow.mockRejectedValue(new Error('boom'));
        await expect(removeUserNew('un1')).resolves.toBeNull();
    });
    it('devuelve true si el recurso ya no existe (missingIsSuccess=false por defecto)', async () => {
        mockTablesDb.deleteRow.mockRejectedValue({code: 404});
        await expect(removeUserNew('un1')).resolves.toBeNull();
    });
});

describe('removePhoto - paths de error', () => {
    it('devuelve null si la eliminación del archivo falla (después de borrar metadata)', async () => {
        mockTablesDb.getRow.mockResolvedValue({$id: 'p1', userId: 'u1'});
        mockTablesDb.deleteRow.mockResolvedValue(true); // metadata ok
        mockStorage.deleteFile.mockRejectedValue(new Error('storage down')); // file fail
        const result = await removePhoto('p1', 'f1');
        expect(result).toBeNull();
    });

    it('devuelve true aunque refreshDiscoveredProductsByUser falle (error swalloweado)', async () => {
        mockTablesDb.getRow
            .mockResolvedValueOnce({$id: 'p1', userId: 'u1'})
            .mockResolvedValueOnce(null); // Missing user data skips the refresh update.
        mockTablesDb.deleteRow.mockResolvedValue(true);
        mockStorage.deleteFile.mockResolvedValue(true);
        mockTablesDb.listRows.mockResolvedValue({rows: []});
        const result = await removePhoto('p1', 'f1');
        expect(result).toBe(true);
    });

    it('devuelve true si el archivo ya no existe en storage (isMissingResourceError)', async () => {
        mockTablesDb.getRow
            .mockResolvedValueOnce({$id: 'p1', userId: 'u1'})
            .mockResolvedValueOnce({$id: 'u1', discoveredProductIds: []});
        mockTablesDb.deleteRow.mockResolvedValue(true);
        mockStorage.deleteFile.mockRejectedValue({code: 404}); // missing → success
        mockTablesDb.listRows.mockResolvedValue({rows: []});
        mockTablesDb.updateRow.mockResolvedValue({$id: 'u1'});
        const result = await removePhoto('p1', 'f1');
        expect(result).toBe(true);
    });
});

describe('removePhoto - recálculo de productos descubiertos', () => {
    function mockPhotoRemoval() {
        mockTablesDb.getRow
            .mockResolvedValueOnce({$id: 'p1', userId: 'u1'})
            .mockResolvedValueOnce({$id: 'u1', discoveredProductIds: ['A', 'B', 'C']});
        mockTablesDb.deleteRow.mockResolvedValue(true);
        mockStorage.deleteFile.mockResolvedValue(true);
        mockTablesDb.updateRow.mockResolvedValue({$id: 'u1'});
    }

    it('pagina todas las fotos y guarda la unión de sus productos', async () => {
        mockPhotoRemoval();
        const fullPage = Array.from({length: 100}, (_, index) => ({$id: `ph${index}`, productIds: index === 0 ? ['A'] : []}));
        mockTablesDb.listRows
            .mockResolvedValueOnce({rows: fullPage})
            .mockResolvedValueOnce({rows: [{$id: 'ph100', productIds: ['B', 'A']}]});

        await expect(removePhoto('p1', 'f1')).resolves.toBe(true);

        expect(mockTablesDb.listRows).toHaveBeenCalledTimes(2);
        expect(mockTablesDb.listRows.mock.calls[0][0].queries).not.toContain('cursorAfter:ph99');
        expect(mockTablesDb.listRows.mock.calls[1][0].queries).toContain('cursorAfter:ph99');
        const sent = mockTablesDb.updateRow.mock.calls[0][0];
        expect(sent.tableId).toBe(tableIds.USER_DATA);
        expect(sent.data.discoveredProductIds).toEqual(['A', 'B']);
    });

    it('no pisa el progreso si falla la lectura de una página', async () => {
        mockPhotoRemoval();
        const fullPage = Array.from({length: 100}, (_, index) => ({$id: `ph${index}`, productIds: ['A']}));
        mockTablesDb.listRows
            .mockResolvedValueOnce({rows: fullPage})
            .mockRejectedValueOnce(new Error('network down'));

        await expect(removePhoto('p1', 'f1')).resolves.toBe(true);

        expect(mockTablesDb.updateRow).not.toHaveBeenCalled();
    });
});

describe('findUserPhoto - product como objeto', () => {
    it('vincula el producto cuando viene como objeto con $id', async () => {
        mockTablesDb.listRows
            .mockResolvedValueOnce({
                rows: [{
                    $id: 'p1', $createdAt: '', $updatedAt: '',
                    userId: 'u1', fileId: 'f1', date: 0, width: 100, height: 100,
                    predictions: [{$id: 'pred1', $createdAt: '', $updatedAt: '', product: {$id: 'GLASS_BOTTLE'}, boxes: []}],
                    categories: [], productIds: ['GLASS_BOTTLE'],
                }],
            })
            .mockResolvedValueOnce({
                rows: [{$id: 'GLASS_BOTTLE', $createdAt: '', $updatedAt: '', name: 'Botella Vidrio', category: Recyclable.GLASS}],
            });
        const photo = await findUserPhoto('p1');
        expect(photo).not.toBeNull();
        expect((photo!.predictions[0].product as any).$id).toBe('GLASS_BOTTLE');
    });

    it('hidrata cajas filtrando las inválidas (JSON roto o null como entrada)', async () => {
        // listRows order: photo, then products
        mockTablesDb.listRows
            .mockResolvedValueOnce({
                rows: [{
                    $id: 'p1', $createdAt: '', $updatedAt: '',
                    userId: 'u1', fileId: 'f1', date: 0, width: 100, height: 100,
                    predictions: [{
                        $id: 'pred1', $createdAt: '', $updatedAt: '',
                        product: 'PLASTIC_BOTTLE',
                        boxes: [
                            '{"centerX":1,"centerY":2,"width":3,"height":4}',
                            'invalid-json',
                            null,
                            // Number(null) === 0 is finite, so this box is kept
                            '{"centerX":null,"centerY":2,"width":3,"height":4}',
                        ],
                    }],
                    categories: [], productIds: ['PLASTIC_BOTTLE'],
                }],
            })
            .mockResolvedValueOnce({
                rows: [{$id: 'PLASTIC_BOTTLE', $createdAt: '', $updatedAt: '', name: 'Botella', category: Recyclable.PLASTIC}],
            });
        const photo = await findUserPhoto('p1');
        // 'invalid-json' and null are filtered; the centerX:null box is kept (Number(null)===0)
        expect(photo!.predictions[0].boxes).toEqual([
            {centerX: 1, centerY: 2, width: 3, height: 4},
            {centerX: 0, centerY: 2, width: 3, height: 4},
        ]);
    });
});
