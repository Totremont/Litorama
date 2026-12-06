/**
 * @jest-environment jsdom
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import MapCanvas, {
    createMarkerElement,
    getGroupMarkerConfig,
    getOutagePolygonConfig,
    getPointMarkerConfig,
} from '@/components/map/MapCanvas.web';
import type {MapData, MapPointGroup} from '@/services/map-service';
import {getIcon} from '@/utils/resources';
import {customColors} from '@/utils/react';
import {City, NewCategory, WeekDay, ZoneScheduleType} from '@/utils/types/shared-types';
import type {CityNew, CityNewEvent, EcoPunto, PowerOutage, Zone} from '@/utils/types/database';

jest.mock('@/i18n', () => ({
    __esModule: true,
    default: {t: (key: string, opts?: any) => (opts?.count != null ? `${key}:${opts.count}` : key)},
}));

jest.mock('@/utils/resources', () => ({
    getIcon: jest.fn((name: string) => ({uri: `/test-icons/${name}.png`})),
}));

// data-service / appwrite-client are mocked so map-service can be imported
jest.mock('@/services/data-service', () => ({
    findEcoPuntos: jest.fn(),
    findZones: jest.fn(),
    findCityNewEvents: jest.fn(),
    findPowerOutages: jest.fn(),
}));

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
    Query: {},
    ExecutionMethod: {POST: 'POST'},
    OAuthProvider: {Google: 'google'},
}));

jest.mock('maplibre-gl/dist/maplibre-gl.css', () => ({}));

// The tile provider check is mocked so tests never reach the network
jest.mock('@/services/map-service', () => ({
    ...jest.requireActual('@/services/map-service'),
    resolveMapTileProvider: jest.fn(),
}));

jest.mock('maplibre-gl/dist/maplibre-gl.mjs', () => {
    const state = {
        mapInstances: [] as any[],
        markerInstances: [] as any[],
    };

    class FakeSource {
        data: any;
        setData = jest.fn((data: any) => {
            this.data = data;
        });
        constructor(data: any) {
            this.data = data;
        }
    }

    class FakeMap {
        loaded = false;
        removed = false;
        sources = new Map<string, FakeSource>();
        layers = new Map<string, any>();
        handlers = new Map<string, Function[]>();
        onceHandlers = new Map<string, Function[]>();

        options: any;

        constructor(options: any) {
            this.options = options;
            state.mapInstances.push(this);
        }

        layeredHandlers: [string, string][] = [];

        on(event: string, layerOrCb: any, maybeCb?: any) {
            const cb = maybeCb ?? layerOrCb;
            if (maybeCb) {
                this.layeredHandlers.push([event, layerOrCb]);
            }
            const list = this.handlers.get(event) ?? [];
            list.push(cb);
            this.handlers.set(event, list);
            return this;
        }

        once(event: string, cb: any) {
            const list = this.onceHandlers.get(event) ?? [];
            list.push(cb);
            this.onceHandlers.set(event, list);
            return this;
        }

        off(event: string, cb: any) {
            for (const registry of [this.handlers, this.onceHandlers]) {
                const list = registry.get(event);
                if (list) {
                    registry.set(event, list.filter(handler => handler !== cb));
                }
            }
            return this;
        }

        isStyleLoaded() {
            return this.loaded;
        }

        fireLoad() {
            this.loaded = true;
            const pending = [...(this.onceHandlers.get('load') ?? []), ...(this.handlers.get('load') ?? [])];
            this.onceHandlers.set('load', []);
            pending.forEach(cb => cb());
        }

        addControl() {
            return this;
        }

        addSource(id: string, source: any) {
            this.sources.set(id, new FakeSource(source.data));
        }

        getSource(id: string) {
            return this.sources.get(id);
        }

        addLayer(layer: any) {
            this.layers.set(layer.id, layer);
        }

        getLayer(id: string) {
            return this.layers.get(id);
        }

        setPaintProperty() {}

        removeLayer(id: string) {
            this.layers.delete(id);
        }

        removeSource(id: string) {
            this.sources.delete(id);
        }

        queryRenderedFeatures() {
            return [];
        }

        resize() {}

        remove() {
            this.removed = true;
        }

        flyTo() {}
    }

    class FakeMarker {
        element: HTMLElement;
        lngLat: any;
        removed = false;

        constructor(options: any) {
            this.element = options.element;
            state.markerInstances.push(this);
        }

        setLngLat(lngLat: any) {
            this.lngLat = lngLat;
            return this;
        }

        addTo() {
            return this;
        }

        getLngLat() {
            return this.lngLat;
        }

        remove() {
            this.removed = true;
        }
    }

    class FakeNavigationControl {
        options: any;

        constructor(options: any) {
            this.options = options;
        }
    }

    return {
        __esModule: true,
        __state: state,
        Map: FakeMap,
        Marker: FakeMarker,
        NavigationControl: FakeNavigationControl,
        setWorkerUrl: jest.fn(),
    };
});

const mockGetIcon = getIcon as jest.Mock;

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

function makeCityNew(categories: NewCategory[]): CityNew {
    return {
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
        categories,
        eventCount: 1,
        events: null,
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
        cityNew: makeCityNew([]),
        ...overrides,
    };
}

function makeGroup(items: any[]): MapPointGroup {
    return {
        key: 'g-1',
        point: [-60.7, -31.6],
        entries: items.map((item, coordIdx) => ({item, point: [-60.7, -31.6], coordIdx})),
        items,
    };
}

const mockResolveMapTileProvider = (jest.requireMock('@/services/map-service') as any).resolveMapTileProvider as jest.Mock;

beforeEach(() => {
    jest.resetAllMocks();
    mockResolveMapTileProvider.mockResolvedValue('maptiler');
    mockGetIcon.mockImplementation((name: string) => ({uri: `/test-icons/${name}.png`}));
});

afterEach(() => {
    jest.useRealTimers();
});

describe('MapCanvas.web - createMarkerElement', () => {
    it('positions every marker button absolutely at 0,0 (no normal-flow stacking)', () => {
        const markers = [
            createMarkerElement('♻', '#00aa00', false, 'EcoPunto'),
            createMarkerElement('E', '#0000aa', false, 'Event'),
            createMarkerElement('!', '#aa0000', true, 'Outage'),
        ];
        for (const {element} of markers) {
            expect(element.style.position).toBe('absolute');
            expect(element.style.top).toMatch(/^0(px)?$/);
            expect(element.style.left).toMatch(/^0(px)?$/);
        }
    });

    it('keeps the fixed 35x35 button and full aria-label', () => {
        const {element} = createMarkerElement('♻', '#00aa00', false, 'Punto de reciclaje');
        expect(element.style.width).toBe('35px');
        expect(element.style.height).toBe('35px');
        expect(element.getAttribute('aria-label')).toBe('Punto de reciclaje');
    });

    it('keeps pin and title absolutely positioned inside the marker', () => {
        const {pinEl, titleEl} = createMarkerElement('♻', '#00aa00', true, 'Punto');
        expect(pinEl.style.position).toBe('absolute');
        expect(pinEl.style.display).toBe('block');
        expect(titleEl.style.position).toBe('absolute');
    });

    it('renders a decorative icon image inside a transparent circle', () => {
        const {element, circle, pinEl, titleEl} = createMarkerElement('♻', '#00aa00', true, 'Punto', 'recycle-filled');
        const image = circle.querySelector('img');
        expect(image).not.toBeNull();
        expect(image!.getAttribute('src')).toBe('/test-icons/recycle-filled.png');
        expect(image!.alt).toBe('');
        expect(image!.draggable).toBe(false);
        expect(image!.style.pointerEvents).toBe('none');
        expect(image!.style.objectFit).toBe('contain');
        expect(circle.style.background).toBe('transparent');
        expect(circle.textContent).toBe('');
        expect(element.style.width).toBe('35px');
        expect(pinEl.style.display).toBe('block');
        expect(titleEl.style.position).toBe('absolute');
        expect(element.querySelector('.map-pt-count')).toBeNull();
    });

    it('resolves a plain string icon source', () => {
        mockGetIcon.mockReturnValueOnce('/plain-icon.png');
        const {circle} = createMarkerElement('E', '#0000aa', false, 'Event', 'event');
        const image = circle.querySelector('img');
        expect(image!.getAttribute('src')).toBe('/plain-icon.png');
    });

    it('renders the count badge only for icon-backed multi groups', () => {
        const {element, circle} = createMarkerElement('+3', '#00aa00', false, 'Grupo', 'marker', 3);
        const badge = element.querySelector<HTMLElement>('.map-pt-count');
        expect(badge).not.toBeNull();
        expect(badge!.textContent).toBe('+3');
        expect(badge!.style.position).toBe('absolute');
        expect(badge!.style.pointerEvents).toBe('none');
        expect(circle.querySelector('img')).not.toBeNull();

        const withoutIcon = createMarkerElement('+3', '#00aa00', false, 'Grupo', undefined, 3);
        expect(withoutIcon.element.querySelector('.map-pt-count')).toBeNull();
        expect(withoutIcon.circle.textContent).toBe('+3');

        const single = createMarkerElement('♻', '#00aa00', false, 'Punto', 'recycle-filled', 1);
        expect(single.element.querySelector('.map-pt-count')).toBeNull();
    });

    it('falls back to label and color when the icon image fails', () => {
        const {element, circle} = createMarkerElement('+2', '#aa0000', false, 'Grupo', 'marker', 2);
        const image = circle.querySelector('img')!;
        image.dispatchEvent(new Event('error'));
        expect(circle.querySelector('img')).toBeNull();
        expect(circle.style.background).toBe('rgb(170, 0, 0)');
        expect(circle.textContent).toBe('+2');
        expect(element.querySelector('.map-pt-count')).toBeNull();
    });
});

describe('MapCanvas.web - marker configs', () => {
    it('maps ecopunto variants to their PNG icons', () => {
        expect(getPointMarkerConfig(makeEcoPunto() as any)!.icon).toBe('recycle-filled');
        expect(getPointMarkerConfig(makeEcoPunto({isEcoCarga: true}) as any)!.icon).toBe('recycle-carga-filled');
    });

    it('maps city events to their category icons', () => {
        const education = makeEvent({cityNew: makeCityNew([NewCategory.EDUCACION])});
        expect(getPointMarkerConfig(education as any)!.icon).toBe('graduate');
        const training = makeEvent({cityNew: makeCityNew([NewCategory.CAPACITACIONES])});
        expect(getPointMarkerConfig(training as any)!.icon).toBe('book');
        const fallback = makeEvent({cityNew: makeCityNew([])});
        expect(getPointMarkerConfig(fallback as any)!.icon).toBe('newspaper-cat');
    });

    it('maps truck zones to the truck icon', () => {
        expect(getPointMarkerConfig(makeZone() as any)!.icon).toBe('truck-filled');
    });

    it('marks outages urgent only within the next 12 hours', () => {
        const now = Date.UTC(2024, 5, 10, 12, 0, 0);
        jest.useFakeTimers();
        jest.setSystemTime(now);

        const expiringNow = makePowerOutage({endDate: now});
        const expiringIn12h = makePowerOutage({endDate: now + 12 * 60 * 60 * 1000});
        const expired = makePowerOutage({endDate: now - 1});
        const expiringLater = makePowerOutage({endDate: now + 13 * 60 * 60 * 1000});

        const urgentNow = getPointMarkerConfig(expiringNow as any)!;
        expect(urgentNow.icon).toBe('bolt-urgent');
        expect(urgentNow.color).toBe(customColors.cherry);

        const urgent12h = getPointMarkerConfig(expiringIn12h as any)!;
        expect(urgent12h.icon).toBe('bolt-urgent');
        expect(urgent12h.color).toBe(customColors.cherry);

        const expiredCfg = getPointMarkerConfig(expired as any)!;
        expect(expiredCfg.icon).toBe('bolt-inverted');
        expect(expiredCfg.color).toBe(customColors.amber);

        const laterCfg = getPointMarkerConfig(expiringLater as any)!;
        expect(laterCfg.icon).toBe('bolt-inverted');
        expect(laterCfg.color).toBe(customColors.amber);
    });

    it('colors outage polygons by urgency', () => {
        const now = Date.UTC(2024, 5, 10, 12, 0, 0);
        jest.useFakeTimers();
        jest.setSystemTime(now);

        const urgent = getOutagePolygonConfig(makePowerOutage({endDate: now + 6 * 60 * 60 * 1000}));
        expect(urgent.fill).toBe(customColors.withOpacity(0.35, customColors.cherry));
        expect(urgent.line).toBe(customColors.withOpacity(0.7, customColors.onCherry));

        const normal = getOutagePolygonConfig(makePowerOutage({endDate: now + 48 * 60 * 60 * 1000}));
        expect(normal.fill).toBe(customColors.withOpacity(0.35, customColors.amber));
        expect(normal.line).toBe(customColors.withOpacity(0.7, customColors.onAmber));
    });

    it('propagates the item icon for single-entry groups', () => {
        const group = makeGroup([makeEcoPunto()]);
        const cfg = getGroupMarkerConfig(group)!;
        expect(cfg.icon).toBe('recycle-filled');
        expect(cfg.title).toBe('EcoPunto 1');
    });

    it('uses the first event category icon and keeps the +N label for event groups', () => {
        const group = makeGroup([
            makeEvent({$id: 'e1', cityNew: makeCityNew([NewCategory.EDUCACION])}),
            makeEvent({$id: 'e2', cityNew: makeCityNew([NewCategory.SALUD])}),
        ]);
        const cfg = getGroupMarkerConfig(group)!;
        expect(cfg.icon).toBe('graduate');
        expect(cfg.label).toBe('+2');
        expect(cfg.title).toBe('map.group.events:2');
        expect(cfg.color).toBe(customColors.blue);
    });

    it('uses the recycle icon for ecopunto groups and marker for mixed groups', () => {
        const ecoGroup = makeGroup([makeEcoPunto({$id: 'e1'}), makeEcoPunto({$id: 'e2'})]);
        expect(getGroupMarkerConfig(ecoGroup)!.icon).toBe('recycle-filled');
        expect(getGroupMarkerConfig(ecoGroup)!.color).toBe(customColors.green);

        const mixed = makeGroup([makeEcoPunto({$id: 'e1'}), makeEvent({$id: 'e2'})]);
        const cfg = getGroupMarkerConfig(mixed)!;
        expect(cfg.icon).toBe('marker');
        expect(cfg.label).toBe('+2');
        expect(cfg.title).toBe('map.group.mixed:2');
        expect(cfg.color).toBe(customColors.slate);
    });
});

describe('MapCanvas.web - deferred map init uses latest data', () => {
    const maplibre = require('maplibre-gl/dist/maplibre-gl.mjs') as any;
    const mapState = maplibre.__state as {mapInstances: any[], markerInstances: any[]};
    const mounted: TestRenderer.ReactTestRenderer[] = [];

    const createNodeMock = () => document.createElement('div');

    function render(props: any) {
        let renderer!: TestRenderer.ReactTestRenderer;
        act(() => {
            renderer = TestRenderer.create(
                <MapCanvas onMapPress={jest.fn()} {...props}/>,
                {createNodeMock},
            );
        });
        mounted.push(renderer);
        return renderer;
    }

    async function flushAsyncImport() {
        await act(async () => {
            for (let i = 0; i < 5; i++) {
                await Promise.resolve();
            }
        });
    }

    function markerLabels() {
        return mapState.markerInstances
            .filter(marker => !marker.removed)
            .map(marker => marker.element.getAttribute('aria-label'));
    }

    beforeEach(() => {
        mapState.mapInstances.length = 0;
        mapState.markerInstances.length = 0;
    });

    afterEach(() => {
        for (const renderer of mounted.splice(0)) {
            act(() => renderer.unmount());
        }
    });

    it('creates the map with the provider resolved by the MapTiler check', async () => {
        const {MapTileProvider, OPENSTREETMAP_TILE_URL} = jest.requireActual('@/services/map-service');
        mockResolveMapTileProvider.mockResolvedValue(MapTileProvider.OPENSTREETMAP);
        render({data: undefined});
        await flushAsyncImport();
        expect(mapState.mapInstances).toHaveLength(1);
        expect(mapState.mapInstances[0].options.style.sources['raster-tiles'].tiles).toEqual([OPENSTREETMAP_TILE_URL]);
    });

    it('reports the resolved provider so its credits can be shown', async () => {
        const {MapTileProvider} = jest.requireActual('@/services/map-service');
        mockResolveMapTileProvider.mockResolvedValue(MapTileProvider.OPENSTREETMAP);
        const onTileProviderChange = jest.fn();
        render({data: undefined, onTileProviderChange});
        await flushAsyncImport();
        expect(onTileProviderChange).toHaveBeenCalledWith(MapTileProvider.OPENSTREETMAP);
    });

    it('renders data updated before the maplibre import resolves on load', async () => {
        const eco1 = makeEcoPunto({$id: 'eco-1', name: 'EcoPunto 1', location: [-60.7, -31.6]}) as any;
        const zone = makeZone() as any;
        const outage = makePowerOutage() as any;
        const data: MapData = {list: [eco1], truckZones: [zone], powerOutageZones: [outage], ecopuntos: null, newsWithEvents: null};

        const renderer = render({data: undefined});
        act(() => {
            renderer.update(<MapCanvas data={data} onMapPress={jest.fn()}/>);
        });
        expect(mapState.mapInstances).toHaveLength(0);

        await flushAsyncImport();
        expect(mapState.mapInstances).toHaveLength(1);
        const map = mapState.mapInstances[0];
        act(() => {
            map.fireLoad();
        });

        expect(markerLabels()).toEqual(['EcoPunto 1']);
        expect(map.getSource('zones-source').data.features).toEqual([
            expect.objectContaining({properties: expect.objectContaining({itemId: 'zone-1'})}),
        ]);
        expect(map.getSource('outages-source').data.features).toEqual([
            expect.objectContaining({properties: expect.objectContaining({itemId: 'outage-1'})}),
        ]);
    });

    it('renders data updated before and after map creation on load without further updates', async () => {
        const eco1 = makeEcoPunto({$id: 'eco-1', name: 'EcoPunto 1', location: [-60.7, -31.6]}) as any;
        const eco2 = makeEcoPunto({$id: 'eco-2', name: 'EcoPunto 2', location: [-60.5, -31.4]}) as any;
        const zone = makeZone() as any;
        const outage = makePowerOutage() as any;
        const data1: MapData = {list: [eco1], truckZones: [zone], powerOutageZones: [outage], ecopuntos: null, newsWithEvents: null};
        const data2: MapData = {...data1, list: [eco1, eco2]};

        const renderer = render({data: undefined});
        act(() => {
            renderer.update(<MapCanvas data={data1} onMapPress={jest.fn()}/>);
        });
        await flushAsyncImport();
        expect(mapState.mapInstances).toHaveLength(1);
        const map = mapState.mapInstances[0];
        expect(map.isStyleLoaded()).toBe(false);

        act(() => {
            renderer.update(<MapCanvas data={data2} onMapPress={jest.fn()}/>);
        });
        act(() => {
            map.fireLoad();
        });
        await act(async () => {
            await Promise.resolve();
        });

        expect(mapState.mapInstances).toHaveLength(1);
        expect(mapState.markerInstances).toHaveLength(2);
        expect(markerLabels()).toEqual(expect.arrayContaining(['EcoPunto 1', 'EcoPunto 2']));
        const zonesSource = map.getSource('zones-source');
        expect(zonesSource.data.features).toEqual([
            expect.objectContaining({properties: expect.objectContaining({itemId: 'zone-1'})}),
        ]);
        const outagesSource = map.getSource('outages-source');
        expect(outagesSource.data.features).toEqual([
            expect.objectContaining({properties: expect.objectContaining({itemId: 'outage-1'})}),
        ]);
    });

    it('updates markers and sources after load without constructing another map', async () => {
        const eco1 = makeEcoPunto({$id: 'eco-1', name: 'EcoPunto 1', location: [-60.7, -31.6]}) as any;
        const eco2 = makeEcoPunto({$id: 'eco-2', name: 'EcoPunto 2', location: [-60.5, -31.4]}) as any;
        const data1: MapData = {list: [eco1, eco2], truckZones: [makeZone() as any], powerOutageZones: [], ecopuntos: null, newsWithEvents: null};
        const data2: MapData = {...data1, list: [eco1]};

        const renderer = render({data: data1});
        await flushAsyncImport();
        const map = mapState.mapInstances[0];
        act(() => {
            map.fireLoad();
        });
        expect(mapState.markerInstances).toHaveLength(2);

        const eco2Marker = mapState.markerInstances.find(
            marker => marker.element.getAttribute('aria-label') === 'EcoPunto 2')!;
        const zonesSource = map.getSource('zones-source');
        zonesSource.setData.mockClear();

        act(() => {
            renderer.update(<MapCanvas data={data2} onMapPress={jest.fn()}/>);
        });
        await act(async () => {
            await Promise.resolve();
        });
        expect(mapState.mapInstances).toHaveLength(1);
        expect(eco2Marker.removed).toBe(true);
        expect(zonesSource.setData).toHaveBeenCalled();
        expect(markerLabels()).toEqual(['EcoPunto 1']);
    });

    it('applies the latest selection ref to markers created on load', async () => {
        const eco1 = makeEcoPunto({$id: 'eco-1', name: 'EcoPunto 1'}) as any;
        const eco2 = makeEcoPunto({$id: 'eco-2', name: 'EcoPunto 2', location: [-60.5, -31.4]}) as any;
        const data: MapData = {list: [eco1, eco2], truckZones: [], powerOutageZones: [], ecopuntos: null, newsWithEvents: null};

        const renderer = render({data: undefined, selectedItem: eco1});
        act(() => {
            renderer.update(<MapCanvas data={data} selectedItem={eco1} onMapPress={jest.fn()}/>);
        });
        await flushAsyncImport();
        const map = mapState.mapInstances[0];
        act(() => {
            map.fireLoad();
        });

        const selected = mapState.markerInstances.find(marker =>
            marker.element.classList.contains('map-pt-selected'));
        expect(selected?.element.getAttribute('aria-label')).toBe('EcoPunto 1');
    });

    it('renders the home marker with the home icon, pink background and location aria-label', async () => {
        const data: MapData = {
            list: [], truckZones: [], powerOutageZones: [], ecopuntos: null, newsWithEvents: null,
            home: {latitude: -31.6, longitude: -60.7},
        };

        render({data});
        await flushAsyncImport();
        const map = mapState.mapInstances[0];
        act(() => {
            map.fireLoad();
        });

        const home = mapState.markerInstances.find(
            marker => marker.element.getAttribute('aria-label') === 'map.item.yourLocation')!;
        expect(home).toBeDefined();
        expect(home.lngLat).toEqual([-60.7, -31.6]);
        expect(home.element.style.width).toBe('35px');
        expect(home.element.style.height).toBe('35px');

        const img = home.element.querySelector('img')!;
        expect(img.getAttribute('src')).toBe('/test-icons/home.png');
        expect(img.style.width).toBe('70%');
        expect(img.style.height).toBe('70%');
        expect(img.parentElement!.style.background).toBe('rgb(240, 98, 146)');
    });

    it('does not render a home marker when data has no home', async () => {
        const data: MapData = {list: [], truckZones: [], powerOutageZones: [], ecopuntos: null, newsWithEvents: null};

        render({data});
        await flushAsyncImport();
        const map = mapState.mapInstances[0];
        act(() => {
            map.fireLoad();
        });

        expect(mapState.markerInstances.find(
            marker => marker.element.getAttribute('aria-label') === 'map.item.yourLocation')).toBeUndefined();
    });

    it('never subscribes click handlers to polygon layers; a background click reports no item', async () => {
        const onMapPress = jest.fn();
        const zone = makeZone() as any;
        const outage = makePowerOutage() as any;
        const data: MapData = {list: [], truckZones: [zone], powerOutageZones: [outage], ecopuntos: null, newsWithEvents: null};

        render({data, onMapPress});
        await flushAsyncImport();
        const map = mapState.mapInstances[0];
        act(() => {
            map.fireLoad();
        });

        expect(map.layeredHandlers.filter(([event]: [string, string]) => event === 'click')).toEqual([]);
        expect(map.handlers.get('click')!.length).toBe(1);

        await act(async () => {
            map.handlers.get('click')!.forEach((cb: Function) => cb({point: [1, 2]}));
        });
        expect(onMapPress).toHaveBeenCalledWith();
        expect(onMapPress).toHaveBeenCalledTimes(1);
    });

    it('forwards the item and marker coordinate on a point marker click without bubbling', async () => {
        const onMapPress = jest.fn();
        const eco = makeEcoPunto({$id: 'eco-1', location: [-60.7, -31.6]}) as any;
        const data: MapData = {list: [eco], truckZones: [], powerOutageZones: [], ecopuntos: null, newsWithEvents: null};

        render({data, onMapPress});
        await flushAsyncImport();
        const map = mapState.mapInstances[0];
        act(() => {
            map.fireLoad();
        });

        const marker = mapState.markerInstances.find(m => m.element.getAttribute('aria-label') === 'EcoPunto 1')!;
        const ancestor = document.createElement('div');
        const onAncestorClick = jest.fn();
        ancestor.addEventListener('click', onAncestorClick);
        ancestor.appendChild(marker.element);
        await act(async () => {
            marker.element.dispatchEvent(new MouseEvent('click', {bubbles: true}));
        });
        expect(onMapPress).toHaveBeenCalledTimes(1);
        expect(onMapPress).toHaveBeenCalledWith(eco, {latitude: -31.6, longitude: -60.7});
        expect(onAncestorClick).not.toHaveBeenCalled();
    });

    it('forwards the group and its anchor coordinate on a group marker click', async () => {
        const onMapPress = jest.fn();
        const a = makeEcoPunto({$id: 'eco-a'}) as any;
        const b = makeEcoPunto({$id: 'eco-b'}) as any;
        const data: MapData = {list: [a, b], truckZones: [], powerOutageZones: [], ecopuntos: null, newsWithEvents: null};

        render({data, onMapPress});
        await flushAsyncImport();
        const map = mapState.mapInstances[0];
        act(() => {
            map.fireLoad();
        });

        const marker = mapState.markerInstances.find(m =>
            m.element.getAttribute('aria-label') === 'map.group.ecoPuntos:2')!;
        await act(async () => {
            marker.element.dispatchEvent(new MouseEvent('click', {bubbles: true}));
        });
        expect(onMapPress).toHaveBeenCalledTimes(1);
        const [target, coordinate] = onMapPress.mock.calls[0];
        expect(target.items.map((i: any) => i.$id).sort()).toEqual(['eco-a', 'eco-b']);
        expect(coordinate).toEqual({latitude: -31.6, longitude: -60.7});
    });

    const circleOf = (marker: any): HTMLElement =>
        marker.element.querySelector('img')!.parentElement as HTMLElement;

    it('fades an expired event marker while its title stays full', async () => {
        const event = makeEvent({endDate: Date.now() - 1000}) as any;
        const data: MapData = {list: [event], truckZones: [], powerOutageZones: [], ecopuntos: null, newsWithEvents: null};

        render({data});
        await flushAsyncImport();
        const map = mapState.mapInstances[0];
        act(() => {
            map.fireLoad();
        });

        const marker = mapState.markerInstances.find(m => m.element.getAttribute('aria-label') === 'Evento 1')!;
        expect(circleOf(marker).style.opacity).toBe('0.7');
        expect((marker.element.querySelector('.map-pt-title') as HTMLElement).style.opacity).toBe('');
    });

    it('restores full opacity while selected and fades again when deselected', async () => {
        const event = makeEvent({endDate: Date.now() - 1000}) as any;
        const data: MapData = {list: [event], truckZones: [], powerOutageZones: [], ecopuntos: null, newsWithEvents: null};

        const renderer = render({data});
        await flushAsyncImport();
        const map = mapState.mapInstances[0];
        act(() => {
            map.fireLoad();
        });
        const marker = mapState.markerInstances.find(m => m.element.getAttribute('aria-label') === 'Evento 1')!;
        expect(circleOf(marker).style.opacity).toBe('0.7');

        act(() => {
            renderer.update(<MapCanvas data={data} selectedItem={event} onMapPress={jest.fn()}/>);
        });
        expect(circleOf(marker).style.opacity).toBe('1');

        act(() => {
            renderer.update(<MapCanvas data={data} onMapPress={jest.fn()}/>);
        });
        expect(circleOf(marker).style.opacity).toBe('0.7');
    });

    it('fades a group marker only when every member expired', async () => {
        const pastA = makeEvent({$id: 'ev-a', endDate: Date.now() - 1000}) as any;
        const pastB = makeEvent({$id: 'ev-b', endDate: Date.now() - 2000}) as any;
        render({data: {list: [pastA, pastB], truckZones: [], powerOutageZones: [], ecopuntos: null, newsWithEvents: null}});
        render({data: {list: [pastA, makeEcoPunto({$id: 'eco-m'}) as any], truckZones: [], powerOutageZones: [], ecopuntos: null, newsWithEvents: null}});
        await flushAsyncImport();
        for (const map of mapState.mapInstances) {
            act(() => {
                map.fireLoad();
            });
        }

        const expiredGroup = mapState.markerInstances.find(m => m.element.getAttribute('aria-label') === 'map.group.events:2')!;
        expect(circleOf(expiredGroup).style.opacity).toBe('0.7');
        const mixedGroup = mapState.markerInstances.find(m => m.element.getAttribute('aria-label') === 'map.group.mixed:2')!;
        expect(circleOf(mixedGroup).style.opacity).toBe('1');
    });

    it('updates opacity in place when a content-stable refresh changes endDate', async () => {
        const event = makeEvent({endDate: Date.now() + 60_000}) as any;
        const data: MapData = {list: [event], truckZones: [], powerOutageZones: [], ecopuntos: null, newsWithEvents: null};

        const renderer = render({data});
        await flushAsyncImport();
        const map = mapState.mapInstances[0];
        act(() => {
            map.fireLoad();
        });
        const marker = mapState.markerInstances.find(m => m.element.getAttribute('aria-label') === 'Evento 1')!;
        const markerCount = mapState.markerInstances.length;
        expect(circleOf(marker).style.opacity).toBe('1');

        const refreshed = {...event, endDate: Date.now() - 1000};
        act(() => {
            renderer.update(<MapCanvas data={{...data, list: [refreshed]}} onMapPress={jest.fn()}/>);
        });
        await act(async () => {
            await Promise.resolve();
        });
        expect(mapState.markerInstances).toHaveLength(markerCount);
        expect(marker.removed).toBe(false);
        expect(circleOf(marker).style.opacity).toBe('0.7');
    });

    it('fades an expired outage marker but leaves its polygon paints unchanged', async () => {
        const outage = makePowerOutage({endDate: Date.now() - 1000}) as any;
        const data: MapData = {list: [outage], truckZones: [], powerOutageZones: [outage], ecopuntos: null, newsWithEvents: null};

        render({data});
        await flushAsyncImport();
        const map = mapState.mapInstances[0];
        act(() => {
            map.fireLoad();
        });

        const marker = mapState.markerInstances.find(m => m.element.getAttribute('aria-label') === 'Corte 1')!;
        expect(circleOf(marker).style.opacity).toBe('0.7');
        const feature = map.getSource('outages-source').data.features[0];
        expect(feature.properties.fill).toBe(customColors.withOpacity(0.35, customColors.amber));
        expect(feature.properties.line).toBe(customColors.withOpacity(0.7, customColors.onAmber));
    });

    it('keeps the loaded timestamp until a manual refresh updates the existing marker', async () => {
        const t0 = 1_700_000_000_000;
        jest.useFakeTimers();
        jest.setSystemTime(t0);
        const event = makeEvent({endDate: t0 + 30_000}) as any;
        const outage = makePowerOutage({endDate: t0 + 2 * 60 * 60 * 1000}) as any;
        const data: MapData = {list: [event, outage], truckZones: [], powerOutageZones: [outage], ecopuntos: null, newsWithEvents: null};

        const renderer = render({data});
        await flushAsyncImport();
        const map = mapState.mapInstances[0];
        act(() => {
            map.fireLoad();
        });
        const marker = mapState.markerInstances.find(m => m.element.getAttribute('aria-label') === 'Evento 1')!;
        expect(circleOf(marker).style.opacity).toBe('1');

        const outageSource = map.getSource('outages-source');
        outageSource.setData.mockClear();
        const markerCount = mapState.markerInstances.length;
        act(() => {
            jest.advanceTimersByTime(61_000);
        });

        expect(circleOf(marker).style.opacity).toBe('1');
        expect(outageSource.setData).not.toHaveBeenCalled();

        act(() => {
            renderer.update(<MapCanvas data={{...data}} onMapPress={jest.fn()}/>);
        });
        await act(async () => {
            await Promise.resolve();
        });
        expect(circleOf(marker).style.opacity).toBe('0.7');
        expect(mapState.markerInstances).toHaveLength(markerCount);
        expect(marker.removed).toBe(false);
        expect(outageSource.data.features[0].properties.fill).toBe(customColors.withOpacity(0.35, customColors.cherry));
    });

    it('removes the map on unmount', async () => {
        render({data: {list: [], truckZones: [], powerOutageZones: []}});
        await flushAsyncImport();
        const map = mapState.mapInstances[0];
        act(() => {
            map.fireLoad();
        });
        const renderer = mounted[0];
        act(() => {
            renderer.unmount();
        });
        mounted.length = 0;
        expect(map.removed).toBe(true);
    });
});
