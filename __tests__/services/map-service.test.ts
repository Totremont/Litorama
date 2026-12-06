import {Platform} from 'react-native';
import {
    applyFilter,
    convertUserLocation,
    getClosestEventLocation,
    getColorForZone,
    getDistanceBetweenPoints,
    getDistanceFromPointToZone,
    getItemDistance,
    getItemTitle,
    getMapData,
    getMapExportUrl,
    getMapExportUniversalUrl,
    getMapaDataType,
    getMapPointGroupLabelKey,
    getMarkerOpacity,
    getNearestSheetState,
    getNextOperationalDay,
    groupMapPoints,
    isMapPointGroup,
    pointInsideZone,
    SheetState,
    type MapData,
} from '@/services/map-service';
import {
    City,
    MapDataType,
    WeekDay,
    ZoneScheduleType,
    type LatLng,
} from '@/utils/types/shared-types';
import type {
    CityNewEvent,
    EcoPunto,
    PowerOutage,
    Zone,
} from '@/utils/types/database';
import {customColors} from '@/utils/react';

// data-service is mocked for getMapData (which calls findEcoPuntos/findZones/etc.)
jest.mock('@/services/data-service', () => ({
    findEcoPuntos: jest.fn(),
    findZones: jest.fn(),
    findMapEvents: jest.fn(),
    findPowerOutages: jest.fn(),
}));

import {findEcoPuntos, findZones, findMapEvents, findPowerOutages} from '@/services/data-service';
const mockFindEcoPuntos = findEcoPuntos as jest.Mock;
const mockFindZones = findZones as jest.Mock;
const mockFindMapEvents = findMapEvents as jest.Mock;
const mockFindPowerOutages = findPowerOutages as jest.Mock;

// appwrite-client is mocked so the real SDK is not initialized on import
// (map-service imports it transitively through data-service).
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
        limit: () => 'limit',
        offset: () => 'offset',
        select: () => 'select',
        orderDesc: () => 'orderDesc',
        orderAsc: () => 'orderAsc',
        equal: () => 'equal',
        greaterThan: () => 'greaterThan',
        isNotNull: () => 'isNotNull',
        contains: () => 'contains',
        startsWith: () => 'startsWith',
        and: () => 'and',
    },
    ExecutionMethod: {POST: 'POST'},
    OAuthProvider: {Google: 'google'},
}));

const SANTA_FE_CENTER: LatLng = {latitude: -31.6, longitude: -60.7};

function makeEcoPunto(overrides: Partial<EcoPunto> = {}): EcoPunto {
    return {
        $id: 'eco-1',
        $createdAt: '',
        $updatedAt: '',
        name: 'EcoPunto 1',
        address: 'Calle 1',
        city: City.SANTA_FE,
        location: [-60.7, -31.6],
        startTime: {hours: 8, minutes: 0, seconds: 0},
        endTime: {hours: 12, minutes: 0, seconds: 0},
        garbageType: [],
        isAutomatic: false,
        isLibrary: false,
        schedule: [WeekDay.MONDAY],
        isEcoCarga: false,
        ...overrides,
    };
}

function makeZone(overrides: Partial<Zone> = {}): Zone {
    // Simple square around the center
    const poly: number[][] = [
        [-60.71, -31.61],
        [-60.69, -31.61],
        [-60.69, -31.59],
        [-60.71, -31.59],
        [-60.71, -31.61],
    ];
    return {
        $id: 'zone-1',
        $createdAt: '',
        $updatedAt: '',
        name: 'Zona 1',
        city: City.SANTA_FE,
        polygon: [poly],
        center: [-60.7, -31.6],
        scheduleType: ZoneScheduleType.MORNING,
        schedule: [WeekDay.MONDAY],
        pickups: [],
        startTime: {hours: 8, minutes: 0, seconds: 0},
        endTime: {hours: 12, minutes: 0, seconds: 0},
        ...overrides,
    };
}

function makePowerOutage(overrides: Partial<PowerOutage> = {}): PowerOutage {
    const poly: number[][] = [
        [-60.71, -31.61],
        [-60.69, -31.61],
        [-60.69, -31.59],
        [-60.71, -31.59],
        [-60.71, -31.61],
    ];
    return {
        $id: 'outage-1',
        $createdAt: '',
        $updatedAt: '',
        polygon: [poly],
        center: [-60.7, -31.6],
        name: 'Corte 1',
        source: null,
        addresses: [],
        rawAddresses: [],
        city: City.SANTA_FE,
        reason: 'Trabajos',
        zoneType: null,
        geometryMethod: null,
        startDate: 0,
        endDate: 0,
        ...overrides,
    };
}

function makeEvent(overrides: Partial<CityNewEvent> = {}): CityNewEvent {
    return {
        $id: 'event-1',
        $createdAt: '',
        $updatedAt: '',
        locations: [JSON.stringify([-60.7, -31.6])],
        addresses: [],
        summary: '',
        notification: null,
        title: 'Evento 1',
        emoji: null,
        startDate: null,
        endDate: null,
        cityNew: {
            $id: 'new-1',
            $createdAt: '',
            $updatedAt: '',
            date: 0,
            title: 'Noticia 1',
            normalizedTitle: 'noticia 1',
            summary: '',
            picture: null,
            link: '',
            city: City.SANTA_FE,
            categories: [],
            eventCount: 1,
            events: null,
        },
        ...overrides,
    };
}

beforeEach(() => {
    jest.resetAllMocks();
});

describe('convertUserLocation', () => {
    it('extrae latitude y longitude de coords', () => {
        const loc = {coords: {latitude: -31.5, longitude: -60.8}} as any;
        expect(convertUserLocation(loc)).toEqual({latitude: -31.5, longitude: -60.8});
    });
});

describe('getMapaDataType', () => {
    it('reconoce un EcoPunto por la propiedad location', () => {
        expect(getMapaDataType(makeEcoPunto() as any)).toBe(MapDataType.ECOPUNTOS);
    });
    it('reconoce una Zona por polygon + schedule', () => {
        expect(getMapaDataType(makeZone() as any)).toBe(MapDataType.TRUCK_ZONES);
    });
    it('reconoce un corte por polygon + reason', () => {
        expect(getMapaDataType(makePowerOutage() as any)).toBe(MapDataType.POWER_OUTAGE_ZONES);
    });
    it('reconoce un evento por cityNew', () => {
        expect(getMapaDataType(makeEvent() as any)).toBe(MapDataType.CITY_EVENTS);
    });
    it('lanza error para un tipo desconocido', () => {
        expect(() => getMapaDataType({$id: 'x'} as any)).toThrow('Unknown map data type');
    });
});

describe('getItemDistance', () => {
    it('devuelve undefined si no hay home', () => {
        expect(getItemDistance(makeEcoPunto() as any)).toBeUndefined();
    });
    it('para EcoPunto devuelve la distancia al punto', () => {
        const eco = makeEcoPunto({location: [-60.7, -31.6]});
        const d = getItemDistance(eco as any, SANTA_FE_CENTER);
        expect(d).toBeCloseTo(0, 5);
    });
    it('para Zona devuelve 0 si home está dentro del polígono', () => {
        const zone = makeZone();
        expect(getItemDistance(zone as any, SANTA_FE_CENTER)).toBe(0);
    });
    it('para Zona devuelve undefined si home está fuera del polígono', () => {
        const zone = makeZone();
        expect(getItemDistance(zone as any, {latitude: -31.0, longitude: -60.0})).toBeUndefined();
    });
    it('para Corte con polígono devuelve distancia al borde (0 si dentro)', () => {
        const outage = makePowerOutage();
        expect(getItemDistance(outage as any, SANTA_FE_CENTER)).toBe(0);
    });
    it('para Corte sin polígono devuelve undefined', () => {
        const outage = makePowerOutage({polygon: null});
        expect(getItemDistance(outage as any, SANTA_FE_CENTER)).toBeUndefined();
    });
    it('para Evento devuelve la distancia a la ubicación más cercana', () => {
        const event = makeEvent({locations: [JSON.stringify([-60.7, -31.6])]});
        expect(getItemDistance(event as any, SANTA_FE_CENTER)).toBeCloseTo(0, 5);
    });
});

describe('getClosestEventLocation', () => {
    it('devuelve undefined si no hay home', () => {
        expect(getClosestEventLocation(makeEvent(), undefined)).toBeUndefined();
    });
    it('devuelve undefined si el evento no tiene ubicaciones', () => {
        const event = makeEvent({locations: []});
        expect(getClosestEventLocation(event, SANTA_FE_CENTER)).toBeUndefined();
    });
    it('devuelve la ubicación más cercana entre varias', () => {
        const event = makeEvent({
            locations: [
                JSON.stringify([-60.0, -31.0]), // farther
                JSON.stringify([-60.7, -31.6]), // nearer
                JSON.stringify([-61.0, -32.0]), // farther
            ],
        });
        const result = getClosestEventLocation(event, SANTA_FE_CENTER);
        expect(result).toBeDefined();
        expect(result!.distance).toBeCloseTo(0, 5);
        expect(result!.location).toEqual({latitude: -31.6, longitude: -60.7});
    });
});

describe('getColorForZone', () => {
    it('NIGHT → slate', () => {
        expect(getColorForZone(makeZone({scheduleType: ZoneScheduleType.NIGHT})))
            .toEqual({color: customColors.slate, onColor: customColors.onSlate});
    });
    it('MORNING → blue', () => {
        expect(getColorForZone(makeZone({scheduleType: ZoneScheduleType.MORNING})))
            .toEqual({color: customColors.blue, onColor: customColors.onBlue});
    });
    it('AFTERNOON → yellow', () => {
        expect(getColorForZone(makeZone({scheduleType: ZoneScheduleType.AFTERNOON})))
            .toEqual({color: customColors.yellow, onColor: customColors.onYellow});
    });
});

describe('getNearestSheetState', () => {
    const hidden = 100;
    const list = 300;
    it('HIDDEN cuando offset < hiddenHeight * 2.56', () => {
        expect(getNearestSheetState(hidden, list, 50)).toBe(SheetState.HIDDEN);
    });
    it('LIST cuando offset está entre hidden y list * 1.6', () => {
        expect(getNearestSheetState(hidden, list, 300)).toBe(SheetState.LIST);
    });
    it('DETAILS cuando offset >= list * 1.6', () => {
        expect(getNearestSheetState(hidden, list, 500)).toBe(SheetState.DETAILS);
    });
});

describe('getDistanceBetweenPoints', () => {
    it('devuelve 0 para el mismo punto', () => {
        expect(getDistanceBetweenPoints(SANTA_FE_CENTER, SANTA_FE_CENTER)).toBeCloseTo(0, 5);
    });
    it('devuelve una distancia positiva para puntos distintos', () => {
        const d = getDistanceBetweenPoints(SANTA_FE_CENTER, {latitude: -31.0, longitude: -60.0});
        expect(d).toBeGreaterThan(0);
    });
});

describe('pointInsideZone', () => {
    const square: number[][] = [
        [-60.71, -31.61],
        [-60.69, -31.61],
        [-60.69, -31.59],
        [-60.71, -31.59],
        [-60.71, -31.61],
    ];
    it('true para un punto dentro del polígono', () => {
        expect(pointInsideZone(SANTA_FE_CENTER, square)).toBe(true);
    });
    it('false para un punto fuera del polígono', () => {
        expect(pointInsideZone({latitude: -31.0, longitude: -60.0}, square)).toBe(false);
    });
});

describe('getDistanceFromPointToZone', () => {
    const square: number[][] = [
        [-60.71, -31.61],
        [-60.69, -31.61],
        [-60.69, -31.59],
        [-60.71, -31.59],
        [-60.71, -31.61],
    ];
    it('devuelve 0 si el punto está dentro', () => {
        expect(getDistanceFromPointToZone(SANTA_FE_CENTER, square)).toBe(0);
    });
    it('devuelve una distancia positiva si está fuera', () => {
        const d = getDistanceFromPointToZone({latitude: -31.0, longitude: -60.0}, square);
        expect(d).toBeGreaterThan(0);
    });
});

describe('compareInterval', () => {
    // compareInterval uses Date.now(); fix the system time.
    // 2026-08-30T15:00:00Z == 12:00:00 Argentina time (UTC-3).
    const FIXED_NOW = new Date('2026-08-30T15:00:00Z');

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(FIXED_NOW);
    });
    afterEach(() => {
        jest.useRealTimers();
    });

    const {compareInterval} = require('@/services/map-service');

    it('devuelve -1 si ahora es anterior al inicio', () => {
        expect(compareInterval({hours: 13, minutes: 0, seconds: 0}, {hours: 14, minutes: 0, seconds: 0})).toBe(-1);
    });
    it('devuelve 0 si ahora está dentro del intervalo [inicio, fin)', () => {
        expect(compareInterval({hours: 11, minutes: 0, seconds: 0}, {hours: 13, minutes: 0, seconds: 0})).toBe(0);
    });
    it('devuelve 1 si ahora es posterior o igual al fin', () => {
        expect(compareInterval({hours: 10, minutes: 0, seconds: 0}, {hours: 11, minutes: 0, seconds: 0})).toBe(1);
    });
});

describe('getNextOperationalDay', () => {
    const {getNextOperationalDay} = require('@/services/map-service');

    it('devuelve null si el schedule está vacío', () => {
        expect(getNextOperationalDay([], {hours: 8, minutes: 0, seconds: 0}, {hours: 12, minutes: 0, seconds: 0})).toBeNull();
    });
    it('devuelve el único día disponible cuando el schedule tiene un solo día', () => {
        expect(getNextOperationalDay([WeekDay.WEDNESDAY], {hours: 8, minutes: 0, seconds: 0}, {hours: 12, minutes: 0, seconds: 0}))
            .toBe(WeekDay.WEDNESDAY);
    });
    it('devuelve un día que esté dentro del schedule', () => {
        const result = getNextOperationalDay(
            [WeekDay.MONDAY, WeekDay.FRIDAY],
            {hours: 8, minutes: 0, seconds: 0},
            {hours: 12, minutes: 0, seconds: 0},
        );
        expect([WeekDay.MONDAY, WeekDay.FRIDAY]).toContain(result);
    });
});

describe('getMapExportUrl', () => {
    const REAL_PLATFORM_OS = Platform.OS;

    function stubPlatformOS(os: string) {
        Object.defineProperty(Platform, 'OS', {configurable: true, get: () => os});
    }

    afterEach(() => {
        stubPlatformOS(REAL_PLATFORM_OS);
    });

    it('genera URL de búsqueda para un EcoPunto', () => {
        const url = getMapExportUrl(makeEcoPunto({location: [-60.7, -31.6]}) as any);
        expect(url).toBe(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('-31.6,-60.7')}`);
    });
    it('genera URL de búsqueda para un evento con una sola ubicación', () => {
        const url = getMapExportUrl(makeEvent({locations: [JSON.stringify([-60.7, -31.6])]}) as any);
        expect(url).toBe(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('-31.6,-60.7')}`);
    });
    it('devuelve null para un evento con varias ubicaciones', () => {
        expect(getMapExportUrl(makeEvent({
            locations: [
                JSON.stringify([-60.7, -31.6]),
                JSON.stringify([-60.8, -31.7]),
            ],
        }) as any)).toBeNull();
    });
    it('Android devuelve un intent geo con etiqueta para un EcoPunto', () => {
        stubPlatformOS('android');
        expect(getMapExportUrl(makeEcoPunto({location: [-60.7, -31.6]}) as any))
            .toBe(`geo:0,0?q=${encodeURIComponent('-31.6,-60.7(EcoPunto 1)')}`);
    });
    it('Android devuelve un intent geo con etiqueta para un evento con una ubicación', () => {
        stubPlatformOS('android');
        expect(getMapExportUrl(makeEvent({locations: [JSON.stringify([-60.7, -31.6])]}) as any))
            .toBe(`geo:0,0?q=${encodeURIComponent('-31.6,-60.7(Evento 1)')}`);
    });
    it('Android devuelve null para un evento con varias ubicaciones', () => {
        stubPlatformOS('android');
        expect(getMapExportUrl(makeEvent({
            locations: [
                JSON.stringify([-60.7, -31.6]),
                JSON.stringify([-60.8, -31.7]),
            ],
        }) as any)).toBeNull();
    });
    it('la URL universal de respaldo usa búsqueda https incluso en Android', () => {
        stubPlatformOS('android');
        expect(getMapExportUniversalUrl(makeEcoPunto({location: [-60.7, -31.6]}) as any))
            .toBe(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('-31.6,-60.7')}`);
        expect(getMapExportUniversalUrl(makeEvent({locations: [JSON.stringify([-60.7, -31.6])]}) as any))
            .toBe(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('-31.6,-60.7')}`);
    });
    it('devuelve null para un evento sin ubicaciones', () => {
        expect(getMapExportUrl(makeEvent({locations: []}) as any)).toBeNull();
    });
    it('devuelve null para una zona (no exportable)', () => {
        expect(getMapExportUrl(makeZone() as any)).toBeNull();
    });
    it('devuelve null para un corte (no exportable)', () => {
        expect(getMapExportUrl(makePowerOutage() as any)).toBeNull();
    });
});

describe('applyFilter', () => {
    function makeMapData(): MapData {
        return {
            ecopuntos: [],
            truckZones: [],
            newsWithEvents: [],
            powerOutageZones: [],
            list: [],
        };
    }

    it('filtra solo los tipos seleccionados', () => {
        const data = makeMapData();
        // @ts-ignore: index/distance added as getMapData does
        data.ecopuntos = [{...makeEcoPunto(), index: 0} as any];
        data.truckZones = [{...makeZone(), index: 1} as any];

        const result = applyFilter(data, [MapDataType.ECOPUNTOS], SANTA_FE_CENTER);
        expect(result.ecopuntos).toHaveLength(1);
        expect(result.truckZones).toHaveLength(0);
        expect(result.list).toHaveLength(1);
    });

    it('ordena los elementos por distancia ascendente', () => {
        const data = makeMapData();
        const cerca = makeEcoPunto({$id: 'cerca', location: [-60.7001, -31.6001]});
        const lejos = makeEcoPunto({$id: 'lejos', location: [-60.0, -31.0]});
        // @ts-ignore
        data.ecopuntos = [lejos, cerca] as any;

        const result = applyFilter(data, [MapDataType.ECOPUNTOS], SANTA_FE_CENTER);
        expect(result.ecopuntos![0].$id).toBe('cerca');
        expect(result.ecopuntos![1].$id).toBe('lejos');
    });

    it('reindexa la lista combinada en el orden eventos, cortes, zonas, ecopuntos', () => {
        const data = makeMapData();
        // @ts-ignore
        data.ecopuntos = [{...makeEcoPunto(), index: 0} as any];
        // @ts-ignore
        data.truckZones = [{...makeZone(), index: 0} as any];
        // @ts-ignore
        data.newsWithEvents = [{...makeEvent(), index: 0} as any];
        // @ts-ignore
        data.powerOutageZones = [{...makePowerOutage(), index: 0} as any];

        const result = applyFilter(
            data,
            [MapDataType.ECOPUNTOS, MapDataType.TRUCK_ZONES, MapDataType.CITY_EVENTS, MapDataType.POWER_OUTAGE_ZONES],
            undefined,
        );
        // Expected order: events, outages, zones, ecopuntos
        expect(result.list).toHaveLength(4);
        expect(result.list[0].$id).toBe('event-1');
        expect(result.list[1].$id).toBe('outage-1');
        expect(result.list[2].$id).toBe('zone-1');
        expect(result.list[3].$id).toBe('eco-1');
        // Indexes must stay consecutive
        expect(result.list.map(i => i.index)).toEqual([0, 1, 2, 3]);
    });
});

describe('groupMapPoints', () => {
    it('returns an empty array for an empty list', () => {
        expect(groupMapPoints([])).toEqual([]);
    });

    it('groups items sharing the same coordinate into a single group', () => {
        const eco = makeEcoPunto({$id: 'eco-1', location: [-60.7, -31.6]});
        const event = makeEvent({$id: 'event-1', locations: [JSON.stringify([-60.7, -31.6])]});

        const groups = groupMapPoints([eco as any, event as any]);
        expect(groups).toHaveLength(1);
        expect(groups[0].items.map(i => i.$id)).toEqual(['eco-1', 'event-1']);
        expect(groups[0].entries).toHaveLength(2);
        expect(groups[0].point).toEqual([-60.7, -31.6]);
    });

    it('keeps items at different coordinates in separate groups', () => {
        const a = makeEcoPunto({$id: 'eco-a', location: [-60.7, -31.6]});
        const b = makeEcoPunto({$id: 'eco-b', location: [-60.8, -31.7]});

        const groups = groupMapPoints([a as any, b as any]);
        expect(groups).toHaveLength(2);
        expect(groups.every(g => g.items.length === 1)).toBe(true);
    });

    it('produces one group per location for multi-location events', () => {
        const event = makeEvent({
            locations: [JSON.stringify([-60.7, -31.6]), JSON.stringify([-60.8, -31.7])],
        });

        const groups = groupMapPoints([event as any]);
        expect(groups).toHaveLength(2);
        expect(groups[0].entries[0].coordIdx).toBe(0);
        expect(groups[1].entries[0].coordIdx).toBe(1);
    });

    it('deduplicates repeated coordinates within the same item', () => {
        const event = makeEvent({
            locations: [JSON.stringify([-60.7, -31.6]), JSON.stringify([-60.7, -31.6])],
        });

        const groups = groupMapPoints([event as any]);
        expect(groups).toHaveLength(1);
        expect(groups[0].entries).toHaveLength(1);
        expect(groups[0].items).toHaveLength(1);
    });

    it('excludes zones and power outages (they render their own markers)', () => {
        const groups = groupMapPoints([makeZone() as any, makePowerOutage() as any]);
        expect(groups).toEqual([]);
    });

    it('groups points within the given radius in meters', () => {
        const a = makeEcoPunto({$id: 'eco-a', location: [-60.7, -31.6]});
        const b = makeEcoPunto({$id: 'eco-b', location: [-60.7, -31.600001]}); // ~0.1m

        const groups = groupMapPoints([a as any, b as any], 1);
        expect(groups).toHaveLength(1);
        expect(groups[0].items).toHaveLength(2);
    });

    it('groups exact same coordinates even with a 0 radius', () => {
        const a = makeEcoPunto({$id: 'eco-a', location: [-60.7, -31.6]});
        const b = makeEcoPunto({$id: 'eco-b', location: [-60.7, -31.6]});

        const groups = groupMapPoints([a as any, b as any], 0);
        expect(groups).toHaveLength(1);
        expect(groups[0].items).toHaveLength(2);
    });

    it('normalizes negative and non-finite radius to 0', () => {
        const a = makeEcoPunto({$id: 'eco-a', location: [-60.7, -31.6]});
        const b = makeEcoPunto({$id: 'eco-b', location: [-60.7, -31.6]});
        const c = makeEcoPunto({$id: 'eco-c', location: [-60.7, -31.600001]});

        const negative = groupMapPoints([a as any, b as any, c as any], -5);
        const nan = groupMapPoints([a as any, b as any, c as any], Number.NaN);
        expect(negative).toHaveLength(2);
        expect(nan).toHaveLength(2);
        expect(negative[0].items).toHaveLength(2);
        expect(nan[0].items).toHaveLength(2);
    });

    it('groups a 5m separation but not a 20m one with the default radius', () => {
        const a = makeEcoPunto({$id: 'eco-a', location: [-60.7, -31.6]});
        const near = makeEcoPunto({$id: 'eco-near', location: [-60.7, -31.600045]}); // ~5m
        const far = makeEcoPunto({$id: 'eco-far', location: [-60.7, -31.60018]});   // ~20m

        const groups = groupMapPoints([a as any, near as any, far as any]);
        expect(groups).toHaveLength(2);
        expect(groups[0].items.map(i => i.$id).sort()).toEqual(['eco-a', 'eco-near']);
        expect(groups[1].items.map(i => i.$id)).toEqual(['eco-far']);
    });

    it('does not chain-expand beyond the anchor point', () => {
        // a-b are ~9m apart and b-c are ~9m apart, but a-c are ~18m apart
        const a = makeEcoPunto({$id: 'eco-a', location: [-60.7, -31.6]});
        const b = makeEcoPunto({$id: 'eco-b', location: [-60.7, -31.60008]});
        const c = makeEcoPunto({$id: 'eco-c', location: [-60.7, -31.60016]});

        const groups = groupMapPoints([a as any, b as any, c as any], 10);
        expect(groups).toHaveLength(2);
        expect(groups[0].items.map(i => i.$id).sort()).toEqual(['eco-a', 'eco-b']);
        expect(groups[0].point).toEqual([-60.7, -31.6]);
        expect(groups[1].items.map(i => i.$id)).toEqual(['eco-c']);
    });

    it('produces the same groups regardless of input order', () => {
        const a = makeEcoPunto({$id: 'eco-a', location: [-60.7, -31.6]});
        const b = makeEcoPunto({$id: 'eco-b', location: [-60.7, -31.600045]});
        const c = makeEvent({$id: 'event-c', locations: [JSON.stringify([-60.7, -31.6])]});

        const forward = groupMapPoints([a as any, b as any, c as any]);
        const reverse = groupMapPoints([c as any, b as any, a as any]);

        expect(forward.map(g => g.key)).toEqual(reverse.map(g => g.key));
        expect(forward.map(g => g.items.map(i => i.$id)))
            .toEqual(reverse.map(g => g.items.map(i => i.$id)));
    });

    it('keeps an item only once per group even if listed twice', () => {
        const eco = makeEcoPunto({$id: 'eco-1', location: [-60.7, -31.6]});

        const groups = groupMapPoints([eco as any, eco as any]);
        expect(groups).toHaveLength(1);
        expect(groups[0].items).toHaveLength(1);
        expect(groups[0].entries).toHaveLength(1);
    });

    it('skips entries with non-finite or out-of-range coordinates', () => {
        const nan = makeEcoPunto({$id: 'eco-nan', location: [Number.NaN, -31.6]});
        const outOfRange = makeEcoPunto({$id: 'eco-out', location: [200, 95]});
        const good = makeEcoPunto({$id: 'eco-ok', location: [-60.7, -31.6]});

        const groups = groupMapPoints([nan as any, outOfRange as any, good as any]);
        expect(groups).toHaveLength(1);
        expect(groups[0].items.map(i => i.$id)).toEqual(['eco-ok']);
    });
});

describe('isMapPointGroup', () => {
    it('returns true for a group produced by groupMapPoints', () => {
        const group = groupMapPoints([makeEcoPunto() as any])[0];
        expect(isMapPointGroup(group)).toBe(true);
    });
    it('returns false for regular items and other values', () => {
        expect(isMapPointGroup(makeEcoPunto() as any)).toBe(false);
        expect(isMapPointGroup(undefined)).toBe(false);
        expect(isMapPointGroup(null)).toBe(false);
        expect(isMapPointGroup('key')).toBe(false);
    });
});

describe('getMarkerOpacity', () => {
    const now = 1_000_000;

    it('fades only events and outages that ended before now', () => {
        expect(getMarkerOpacity([makeEvent({endDate: now - 1}) as any], false, now)).toBe(0.7);
        expect(getMarkerOpacity([makeEvent({endDate: now}) as any], false, now)).toBe(1);
        expect(getMarkerOpacity([makeEvent({endDate: now + 1}) as any], false, now)).toBe(1);
        expect(getMarkerOpacity([makeEvent({endDate: null}) as any], false, now)).toBe(1);
        expect(getMarkerOpacity([makePowerOutage({endDate: 0}) as any], false, now)).toBe(0.7);
        expect(getMarkerOpacity([makePowerOutage({endDate: now + 1}) as any], false, now)).toBe(1);
    });

    it('keeps full opacity for selected, mixed, non-expiring or empty markers', () => {
        const past = makeEvent({endDate: now - 1}) as any;
        expect(getMarkerOpacity([past], true, now)).toBe(1);
        expect(getMarkerOpacity([past, makePowerOutage({endDate: 0}) as any], false, now)).toBe(0.7);
        expect(getMarkerOpacity([past, makeEvent({$id: 'e2', endDate: null}) as any], false, now)).toBe(1);
        expect(getMarkerOpacity([past, makeEcoPunto() as any], false, now)).toBe(1);
        expect(getMarkerOpacity([past, makeZone() as any], false, now)).toBe(1);
        expect(getMarkerOpacity([makeEcoPunto() as any], false, now)).toBe(1);
        expect(getMarkerOpacity([], false, now)).toBe(1);
    });
});

describe('getItemTitle', () => {
    it('returns the name/title of each item type', () => {
        expect(getItemTitle(makeEcoPunto({name: 'Eco A'}) as any)).toBe('Eco A');
        expect(getItemTitle(makeZone({name: 'Zona A'}) as any)).toBe('Zona A');
        expect(getItemTitle(makePowerOutage({name: 'Corte A'}) as any)).toBe('Corte A');
        expect(getItemTitle(makeEvent({title: 'Evento A'}) as any)).toBe('Evento A');
    });
});

describe('getMapPointGroupLabelKey', () => {
    const groupOf = (...items: any[]) =>
        groupMapPoints(items).find(g => g.items.length === items.length)!;

    it('returns the events key for event-only groups', () => {
        const a = makeEvent({$id: 'e1'});
        const b = makeEvent({$id: 'e2'});
        expect(getMapPointGroupLabelKey(groupOf(a, b))).toBe('map.group.events');
    });
    it('returns the ecopuntos key for ecopunto-only groups', () => {
        const a = makeEcoPunto({$id: 'e1'});
        const b = makeEcoPunto({$id: 'e2'});
        expect(getMapPointGroupLabelKey(groupOf(a, b))).toBe('map.group.ecoPuntos');
    });
    it('returns the mixed key for mixed-type groups', () => {
        const eco = makeEcoPunto({$id: 'eco'});
        const event = makeEvent({$id: 'ev'});
        expect(getMapPointGroupLabelKey(groupOf(eco, event))).toBe('map.group.mixed');
    });
});

describe('getMapData', () => {
    it('combina e indexa todos los tipos de datos en una sola lista', async () => {
        mockFindEcoPuntos.mockResolvedValue([makeEcoPunto({$id: 'eco-1'})]);
        mockFindZones.mockResolvedValue([makeZone({$id: 'zone-1'})]);
        mockFindMapEvents.mockResolvedValue([makeEvent({$id: 'event-1'})]);
        mockFindPowerOutages.mockResolvedValue([makePowerOutage({$id: 'outage-1'})]);

        const data = await getMapData();
        expect(data.ecopuntos).toHaveLength(1);
        expect(data.truckZones).toHaveLength(1);
        expect(data.newsWithEvents).toHaveLength(1);
        expect(data.powerOutageZones).toHaveLength(1);
        // The combined list must index every element
        expect(data.list).toHaveLength(4);
        // Every element must get an index
        data.list.forEach((item, i) => expect(item.index).toBe(i));
    });

    it('maneja resultados null de los servicios (sin romper)', async () => {
        mockFindEcoPuntos.mockResolvedValue(null);
        mockFindZones.mockResolvedValue(null);
        mockFindMapEvents.mockResolvedValue(null);
        mockFindPowerOutages.mockResolvedValue(null);

        const data = await getMapData();
        expect(data.ecopuntos).toHaveLength(0);
        expect(data.truckZones).toHaveLength(0);
        expect(data.newsWithEvents).toHaveLength(0);
        expect(data.powerOutageZones).toHaveLength(0);
        expect(data.list).toHaveLength(0);
    });
});

describe('map tile provider', () => {
    const originalFetch = global.fetch;
    const originalKey = process.env.EXPO_PUBLIC_MAPTILER_KEY;

    // The key is read when the module loads, so each case loads a fresh copy
    function loadWithKey(key: string | undefined) {
        if (key === undefined) {
            delete process.env.EXPO_PUBLIC_MAPTILER_KEY;
        } else {
            process.env.EXPO_PUBLIC_MAPTILER_KEY = key;
        }
        let mod: typeof import('@/services/map-service');
        jest.isolateModules(() => {
            mod = require('@/services/map-service');
        });
        return mod!;
    }

    afterEach(() => {
        global.fetch = originalFetch;
        if (originalKey === undefined) {
            delete process.env.EXPO_PUBLIC_MAPTILER_KEY;
        } else {
            process.env.EXPO_PUBLIC_MAPTILER_KEY = originalKey;
        }
    });

    it('uses OpenStreetMap without a request when no key is configured', async () => {
        global.fetch = jest.fn();
        const mod = loadWithKey(undefined);
        expect(mod.DEFAULT_MAP_TILE_PROVIDER).toBe(mod.MapTileProvider.OPENSTREETMAP);
        await expect(mod.resolveMapTileProvider()).resolves.toBe(mod.MapTileProvider.OPENSTREETMAP);
        expect(global.fetch).not.toHaveBeenCalled();
    });

    it('keeps MapTiler when its key serves a tile', async () => {
        global.fetch = jest.fn().mockResolvedValue({ok: true});
        const mod = loadWithKey('abc');
        expect(mod.DEFAULT_MAP_TILE_PROVIDER).toBe(mod.MapTileProvider.MAPTILER);
        await expect(mod.resolveMapTileProvider()).resolves.toBe(mod.MapTileProvider.MAPTILER);
        expect((global.fetch as jest.Mock).mock.calls[0][0])
            .toBe('https://api.maptiler.com/maps/openstreetmap/0/0/0.png?key=abc');
    });

    it.each([403, 429, 500])('falls back to OpenStreetMap when MapTiler answers %s', async (status) => {
        global.fetch = jest.fn().mockResolvedValue({ok: false, status});
        const mod = loadWithKey('abc');
        await expect(mod.resolveMapTileProvider()).resolves.toBe(mod.MapTileProvider.OPENSTREETMAP);
    });

    it('keeps MapTiler when the check gets no answer', async () => {
        global.fetch = jest.fn().mockRejectedValue(new TypeError('Network request failed'));
        const mod = loadWithKey('abc');
        await expect(mod.resolveMapTileProvider()).resolves.toBe(mod.MapTileProvider.MAPTILER);
    });

    it('builds the style with each provider source', () => {
        const mod = loadWithKey('abc');
        const source = (provider: any) => (mod.getMapStyleObject(provider).sources['raster-tiles'] as any);
        expect(source(mod.MapTileProvider.MAPTILER)).toMatchObject({tileSize: 512});
        expect(source(mod.MapTileProvider.MAPTILER).tiles[0]).toContain('api.maptiler.com');
        expect(source(mod.MapTileProvider.OPENSTREETMAP)).toEqual({type: 'raster', tiles: [mod.OPENSTREETMAP_TILE_URL], tileSize: 256});
    });
});
