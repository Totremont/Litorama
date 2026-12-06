import TestRenderer, {act} from 'react-test-renderer';
import MarkerDrawer, {getSelectableIconLayerIds, resolveMarkerFeature} from '@/components/map/MarkerDrawer';
import {Layer} from '@maplibre/maplibre-react-native';
import {isMapPointGroup, type MapData} from '@/services/map-service';
import {customColors} from '@/utils/react';
import {City, WeekDay, ZoneScheduleType} from '@/utils/types/shared-types';
import type {CityNewEvent, EcoPunto, PowerOutage, Zone} from '@/utils/types/database';

// The native maplibre module is replaced by stubs so layer props can be
// inspected directly from the rendered tree.
jest.mock('@maplibre/maplibre-react-native', () => {
    const React = require('react');
    const {View} = jest.requireActual('react-native');
    return {
        GeoJSONSource: ({children}: any) => children ?? null,
        Images: (props: any) => React.createElement(View, {testID: 'maplibre-images', images: props.images}),
        Layer: () => null,
    };
});

jest.mock('@/utils/resources', () => ({
    getIcon: jest.fn(() => 'icon-asset'),
}));

jest.mock('@/i18n', () => ({
    __esModule: true,
    default: {t: (key: string, opts?: any) => (opts?.count != null ? `${key}:${opts.count}` : key)},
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
        cityNew: {categories: []} as any,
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

function makeData(list: any[], overrides: Partial<MapData> = {}): MapData {
    return {
        ecopuntos: list,
        truckZones: [],
        newsWithEvents: [],
        powerOutageZones: [],
        list,
        ...overrides,
    } as MapData;
}

const mounted: TestRenderer.ReactTestRenderer[] = [];

async function render(props: Parameters<typeof MarkerDrawer>[0]) {
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
        renderer = TestRenderer.create(<MarkerDrawer {...props}/>);
    });
    mounted.push(renderer);
    return renderer;
}

afterEach(() => {
    for (const renderer of mounted.splice(0)) {
        act(() => renderer.unmount());
    }
    jest.useRealTimers();
});

function symbolLayers(renderer: TestRenderer.ReactTestRenderer): any[] {
    return renderer.root.findAllByType(Layer as any).map(l => l.props as any);
}

describe('MarkerDrawer', () => {
    it('renders shadow, outline, icon, label and pin layers for a single point', async () => {
        const renderer = await render({
            data: makeData([makeEcoPunto()]),
        });

        const layers = symbolLayers(renderer);
        const icon = layers.find(l => l.layout?.['icon-image'] === 'recycle');
        const label = layers.find(l => l.layout?.['text-field'] === 'EcoPunto 1');
        const pin = layers.find(l => l.layout?.['icon-image'] === 'marker');
        const shadow = layers.find(l => l.id === 'eco-1-p0-shadow');
        const outline = layers.find(l => l.id === 'eco-1-p0-outline');
        expect(icon).toBeDefined();
        expect(label).toBeDefined();
        expect(pin).toBeDefined();
        expect(shadow?.type).toBe('circle');
        expect(shadow.paint['circle-blur']).toBeGreaterThan(0);
        expect(outline?.type).toBe('circle');
        expect(outline.paint['circle-stroke-width']).toBe(2);

        // Icons always render despite collisions
        expect(icon.layout).toMatchObject({
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
        });
        // Labels are allowed to hide on collision
        expect(label.layout).toMatchObject({
            'text-allow-overlap': false,
            'text-ignore-placement': false,
        });
        // The selection pin floats above the base icon
        expect(pin.layout).toMatchObject({
            'icon-anchor': 'bottom',
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
            'visibility': 'none',
        });
    });

    it('shows the pin and a black ring while keeping the base icon when selected', async () => {
        const item = makeEcoPunto();
        const renderer = await render({
            data: makeData([item]),
            selectedItem: item as any,
        });

        const layers = symbolLayers(renderer);
        const icon = layers.find(l => l.layout?.['icon-image'] === 'recycle');
        const pin = layers.find(l => l.layout?.['icon-image'] === 'marker');
        const outline = layers.find(l => l.id === 'eco-1-p0-outline');
        expect(icon).toBeDefined();
        expect(pin.layout.visibility).toBe('visible');
        expect(outline.paint).toMatchObject({
            'circle-stroke-color': '#000000',
            'circle-stroke-width': 3,
        });
    });

    it('renders a group marker with an always-visible count layer', async () => {
        const a = makeEcoPunto({$id: 'eco-a', name: 'A'});
        const b = makeEcoPunto({$id: 'eco-b', name: 'B'});
        const renderer = await render({
            data: makeData([a, b]),
        });

        const layers = symbolLayers(renderer);
        const count = layers.find(l => l.layout?.['text-field'] === '2');
        expect(count).toBeDefined();
        expect(count.layout).toMatchObject({
            'text-allow-overlap': true,
            'text-ignore-placement': true,
        });
    });

    it('highlights the group pin when selectedGroupKey matches', async () => {
        const a = makeEcoPunto({$id: 'eco-a', name: 'A'});
        const b = makeEcoPunto({$id: 'eco-b', name: 'B'});
        const renderer = await render({
            data: makeData([a, b]),
            selectedGroupKey: '-60.7,-31.6',
        });

        const layers = symbolLayers(renderer);
        const pin = layers.find(l => l.layout?.['icon-image'] === 'marker');
        expect(pin.layout.visibility).toBe('visible');
        // The count layer stays visible alongside the pin
        expect(layers.some(l => l.layout?.['text-field'] === '2')).toBe(true);
    });

    it('labels use the label-capsule sprite, not a stretched registration image', async () => {
        const renderer = await render({
            data: makeData([makeEcoPunto()]),
        });

        const images = renderer.root.findByProps({testID: 'maplibre-images'}).props.images;
        expect(images['label-pill']).toBeUndefined();
        const label = symbolLayers(renderer).find(l => l.layout?.['text-field'] === 'EcoPunto 1')!;
        expect(label.layout['icon-image']).toBe('label-capsule');
    });

    it('draws single and group labels as one bold line inside a solid pill', async () => {
        const single = await render({
            data: makeData([makeEcoPunto()]),
        });
        const singleLabel = symbolLayers(single).find(l => l.layout?.['text-field'] === 'EcoPunto 1')!;
        expect(singleLabel.layout).toMatchObject({
            'icon-image': 'label-capsule',
            'icon-text-fit': 'both',
            'icon-text-fit-padding': [2, 6, 2, 6],
            'icon-allow-overlap': false,
            'text-anchor': 'top',
            'text-size': 10,
            'text-font': ['Noto Sans Bold'],
            'text-allow-overlap': false,
            'text-ignore-placement': false,
        });
        expect(singleLabel.layout['text-max-width']).toBeGreaterThanOrEqual(50);
        expect(singleLabel.layout['text-offset'][0]).toBe(0);
        expect(singleLabel.layout['text-offset'][1]).toBeCloseTo(2.1, 1);
        expect(singleLabel.paint['text-color']).toBe(customColors.black);
        expect(singleLabel.paint['text-halo-width']).toBeUndefined();

        const a = makeEcoPunto({$id: 'eco-a', name: 'A'});
        const b = makeEcoPunto({$id: 'eco-b', name: 'B'});
        const grouped = await render({
            data: makeData([a, b]),
        });
        const groupLabel = symbolLayers(grouped).find(l => l.layout?.['text-field']?.includes('group'))!;
        expect(groupLabel.layout).toMatchObject({
            'icon-image': 'label-capsule',
            'icon-text-fit': 'both',
        });
        expect(groupLabel.paint['text-halo-width']).toBeUndefined();
    });

    it('draws the group count badge as a single translated text-fit symbol', async () => {
        const a = makeEcoPunto({$id: 'eco-a', name: 'A'});
        const b = makeEcoPunto({$id: 'eco-b', name: 'B'});
        const renderer = await render({
            data: makeData([a, b]),
        });

        const layers = symbolLayers(renderer);
        expect(layers.some(l => l.id.endsWith('-count-background'))).toBe(false);

        const count = layers.find(l => l.id.endsWith('-count') && l.type === 'symbol')!;
        expect(count).toBeDefined();
        expect(count.layout).toMatchObject({
            'icon-image': 'count-green',
            'icon-text-fit': 'both',
            'icon-text-fit-padding': [2, 8, 2, 8],
            'icon-anchor': 'center',
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
            'text-field': '2',
            'text-size': 9,
            'text-font': ['Noto Sans Bold'],
            'text-anchor': 'center',
            'text-offset': [0, 0],
            'text-allow-overlap': true,
            'text-ignore-placement': true,
        });
        expect(count.paint).toMatchObject({
            'text-color': '#ffffff',
            'icon-translate': [12, -12],
            'icon-translate-anchor': 'viewport',
            'text-translate': [12, -12],
            'text-translate-anchor': 'viewport',
        });
    });

    it('uses the blue count sprite for non-ecopunto groups and supports multi-digit counts', async () => {
        const ecoGroup = Array.from({length: 14}, (_, i) => makeEcoPunto({$id: `eco-${i}`}));
        const ecoRenderer = await render({data: makeData(ecoGroup)});
        const ecoCount = symbolLayers(ecoRenderer).find(l => l.id.endsWith('-count'))!;
        expect(ecoCount.layout['icon-image']).toBe('count-green');
        expect(ecoCount.layout['text-field']).toBe('14');

        const bigEcoGroup = Array.from({length: 123}, (_, i) => makeEcoPunto({$id: `eco-big-${i}`}));
        const bigRenderer = await render({data: makeData(bigEcoGroup)});
        const bigCount = symbolLayers(bigRenderer).find(l => l.id.endsWith('-count'))!;
        expect(bigCount.layout['text-field']).toBe('123');

        const event = {
            $id: 'ev-m', $createdAt: '', $updatedAt: '',
            locations: [JSON.stringify([-60.7, -31.6])],
            title: 'Evento', cityNew: {categories: []},
        };
        const mixed = await render({
            data: makeData([makeEcoPunto({$id: 'm1'}), event]),
        });
        const mixedLayers = symbolLayers(mixed);
        const mixedCount = mixedLayers.find(l => l.id.endsWith('-count') && l.type === 'symbol')!;
        expect(mixedCount.layout['icon-image']).toBe('count-blue');
    });

    it('keeps the count badge when a group member is selected', async () => {
        const a = makeEcoPunto({$id: 'eco-a', name: 'A'});
        const b = makeEcoPunto({$id: 'eco-b', name: 'B'});
        const renderer = await render({
            data: makeData([a, b]),
            selectedItem: a as any,
        });

        const layers = symbolLayers(renderer);
        expect(layers.some(l => l.layout?.['text-field'] === 'A')).toBe(true);
        const badge = layers.find(l => l.id.endsWith('-count') && l.type === 'symbol')!;
        expect(badge.layout['text-field']).toBe('2');
        expect(badge.layout['icon-image']).toBe('count-green');
        expect(layers.find(l => l.layout?.['icon-image'] === 'marker')!.layout.visibility).toBe('visible');
    });

    it('truncates long labels into a single ellipsized line of 28 codepoints', async () => {
        const item = makeEcoPunto({
            $id: 'eco-long',
            name: 'Estacion de reciclaje municipal numero doce en el centro',
        });
        const renderer = await render({data: makeData([item])});

        const label = symbolLayers(renderer).find(l => l.layout?.['text-field']?.includes('Estacion'))!;
        const text = label.layout['text-field'] as string;
        expect(text.includes('\n')).toBe(false);
        expect(text.endsWith('…')).toBe(true);
        expect(Array.from(text).length).toBe(28);
    });

    it('hard-truncates a long word without spaces', async () => {
        const item = makeEcoPunto({
            $id: 'eco-word',
            name: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789abcdefghi',
        });
        const renderer = await render({data: makeData([item])});

        const label = symbolLayers(renderer).find(l => l.layout?.['text-field']?.includes('ABCDEF'))!;
        const text = label.layout['text-field'] as string;
        expect(text).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ0…');
        expect(Array.from(text)).toHaveLength(28);
    });

    it('collapses pre-existing newlines into one line', async () => {
        const item = makeEcoPunto({$id: 'eco-nl', name: 'Linea uno\nLinea dos'});
        const renderer = await render({data: makeData([item])});

        const label = symbolLayers(renderer).find(l => l.layout?.['text-field']?.includes('Linea'))!;
        expect(label.layout['text-field']).toBe('Linea uno Linea dos');
    });

    it('keeps a short label unchanged', async () => {
        const renderer = await render({
            data: makeData([makeEcoPunto()]),
        });
        const label = symbolLayers(renderer).find(l => l.layout?.['text-field'] === 'EcoPunto 1')!;
        expect(label.layout['text-field'].split('\n')).toHaveLength(1);
    });

    it('formats the selected group member title with the same line limit', async () => {
        const a = makeEcoPunto({$id: 'eco-a', name: 'Punto limpio del barrio sur numero tres'});
        const b = makeEcoPunto({$id: 'eco-b', name: 'B'});
        const renderer = await render({
            data: makeData([a, b]),
            selectedItem: a as any,
        });

        const label = symbolLayers(renderer).find(l => l.layout?.['text-field']?.includes('Punto limpio'))!;
        const text = label.layout['text-field'] as string;
        expect(text.includes('\n')).toBe(false);
        expect(text.endsWith('…')).toBe(true);
        expect(Array.from(text).length).toBe(28);
    });
});

describe('MarkerDrawer hit testing', () => {
    it('exposes only the base icon layer ids, never labels, pins or decorations', async () => {
        const eco = makeEcoPunto({$id: 'eco-1'});
        const groupedA = makeEcoPunto({$id: 'eco-a', location: [-60.5, -31.4]});
        const groupedB = makeEcoPunto({$id: 'eco-b', location: [-60.5, -31.4]});
        const zone = makeZone();
        const data = makeData([eco, groupedA, groupedB, zone] as any, {truckZones: [zone] as any});

        const ids = getSelectableIconLayerIds(data);
        expect(ids).toEqual(expect.arrayContaining([
            'eco-1-p0-icon',
            '-60.5,-31.4-icon',
            'zone-1-icon',
        ]));
        expect(ids).toHaveLength(3);
        expect(ids.some(id => /label|pin|shadow|outline|count|fill|line|home/.test(id))).toBe(false);
    });

    it('resolves a single point feature to the current item and coordinate', async () => {
        const eco = makeEcoPunto({$id: 'eco-1'});
        const data = makeData([eco]);
        const resolved = resolveMarkerFeature({
            type: 'Feature',
            geometry: {type: 'Point', coordinates: [-60.7, -31.6]},
            properties: {itemId: 'eco-1'},
        } as any, data);
        expect(resolved?.target).toBe(eco);
        expect(resolved?.coordinate).toEqual({latitude: -31.6, longitude: -60.7});
    });

    it('resolves a group feature to the live group', async () => {
        const a = makeEcoPunto({$id: 'eco-a'});
        const b = makeEcoPunto({$id: 'eco-b'});
        const data = makeData([a, b]);
        const resolved = resolveMarkerFeature({
            type: 'Feature',
            geometry: {type: 'Point', coordinates: [-60.7, -31.6]},
            properties: {groupKey: '-60.7,-31.6'},
        } as any, data);
        expect(resolved).toBeDefined();
        expect(isMapPointGroup(resolved!.target)).toBe(true);
        expect((resolved!.target as any).items.map((i: any) => i.$id).sort()).toEqual(['eco-a', 'eco-b']);
        expect(resolved!.coordinate).toEqual({latitude: -31.6, longitude: -60.7});
    });

    it('returns undefined for stale ids or features without a point', async () => {
        const data = makeData([makeEcoPunto({$id: 'eco-1'})]);
        expect(resolveMarkerFeature({
            type: 'Feature',
            geometry: {type: 'Point', coordinates: [-60.7, -31.6]},
            properties: {itemId: 'gone'},
        } as any, data)).toBeUndefined();
        expect(resolveMarkerFeature({
            type: 'Feature',
            geometry: {type: 'Polygon', coordinates: []},
            properties: {itemId: 'eco-1'},
        } as any, data)).toBeUndefined();
        expect(resolveMarkerFeature({
            type: 'Feature',
            geometry: {type: 'Polygon', coordinates: [[[-60.7, -31.6], [-60.69, -31.6], [-60.7, -31.59]]]},
            properties: {itemId: 'eco-1'},
        } as any, data)).toBeUndefined();
        expect(resolveMarkerFeature({
            type: 'Feature',
            geometry: {type: 'Point', coordinates: []},
            properties: {itemId: 'eco-1'},
        } as any, data)).toBeUndefined();
    });
});

describe('MarkerDrawer expired opacity', () => {
    it('fades the icon, shadow and outline of a past event while the label stays full', async () => {
        const event = makeEvent({endDate: Date.now() - 1000});
        const renderer = await render({data: makeData([event])});

        const layers = symbolLayers(renderer);
        const icon = layers.find(l => l.id === 'event-1-p0-icon')!;
        const shadow = layers.find(l => l.id === 'event-1-p0-shadow')!;
        const outline = layers.find(l => l.id === 'event-1-p0-outline')!;
        const label = layers.find(l => l.id === 'event-1-p0-label')!;
        const pin = layers.find(l => l.id === 'event-1-p0-pin')!;
        expect(icon.paint['icon-opacity']).toBe(0.7);
        expect(shadow.paint['circle-opacity']).toBe(0.7);
        expect(outline.paint['circle-stroke-opacity']).toBe(0.7);
        expect(label.paint['icon-opacity']).toBeUndefined();
        expect(label.paint['text-color']).toBe(customColors.black);
        expect(pin.paint?.['icon-opacity']).toBeUndefined();
    });

    it('keeps full opacity for future, undated, selected and non-expiring markers', async () => {
        const future = await render({data: makeData([makeEvent({$id: 'ev-f', endDate: Date.now() + 60_000})])});
        expect(symbolLayers(future).find(l => l.id === 'ev-f-p0-icon')!.paint['icon-opacity']).toBe(1);

        const undated = await render({data: makeData([makeEvent({$id: 'ev-n'})])});
        expect(symbolLayers(undated).find(l => l.id === 'ev-n-p0-icon')!.paint['icon-opacity']).toBe(1);

        const past = makeEvent({$id: 'ev-s', endDate: Date.now() - 1000});
        const selected = await render({data: makeData([past]), selectedItem: past as any});
        expect(symbolLayers(selected).find(l => l.id === 'ev-s-p0-icon')!.paint['icon-opacity']).toBe(1);

        const eco = await render({data: makeData([makeEcoPunto()])});
        expect(symbolLayers(eco).find(l => l.id === 'eco-1-p0-icon')!.paint['icon-opacity']).toBe(1);
    });

    it('fades a group only when every member expired', async () => {
        const pastA = makeEvent({$id: 'ev-a', endDate: Date.now() - 1000});
        const pastB = makeEvent({$id: 'ev-b', endDate: Date.now() - 2000});
        const faded = await render({data: makeData([pastA, pastB])});
        expect(symbolLayers(faded).find(l => l.id === '-60.7,-31.6-icon')!.paint['icon-opacity']).toBe(0.7);

        const mixed = await render({data: makeData([pastA, makeEcoPunto({$id: 'eco-m'})])});
        expect(symbolLayers(mixed).find(l => l.id === '-60.7,-31.6-icon')!.paint['icon-opacity']).toBe(1);
    });

    it('fades an expired outage marker without touching its polygon and restores it when selected', async () => {
        const outage = makePowerOutage({endDate: Date.now() - 1000});
        const renderer = await render({data: makeData([outage], {powerOutageZones: [outage] as any})});

        const layers = symbolLayers(renderer);
        expect(layers.find(l => l.id === 'outage-1-icon')!.paint['icon-opacity']).toBe(0.7);
        expect(layers.find(l => l.id === 'outage-1-shadow')!.paint['circle-opacity']).toBe(0.7);
        expect(layers.find(l => l.id === 'outage-1-fill')!.paint.fillColor)
            .toBe(customColors.withOpacity(0.35, customColors.amber));
        expect(layers.find(l => l.id === 'outage-1-line')!.paint.lineColor)
            .toBe(customColors.withOpacity(0.7, customColors.onAmber));
        expect(layers.find(l => l.id === 'outage-1-fill')!.paint['fill-opacity']).toBeUndefined();

        const selected = await render({data: makeData([outage], {powerOutageZones: [outage] as any}), selectedItem: outage as any});
        expect(symbolLayers(selected).find(l => l.id === 'outage-1-icon')!.paint['icon-opacity']).toBe(1);
    });

    it('keeps opacity at the loaded timestamp until new data refreshes it', async () => {
        const t0 = 1_700_000_000_000;
        jest.useFakeTimers();
        jest.setSystemTime(t0);
        const event = makeEvent({endDate: t0 + 30_000});
        const renderer = await render({data: makeData([event])});
        await act(async () => {
            await Promise.resolve();
        });
        expect(symbolLayers(renderer).find(l => l.id === 'event-1-p0-icon')!.paint['icon-opacity']).toBe(1);

        act(() => {
            jest.advanceTimersByTime(61_000);
        });
        expect(symbolLayers(renderer).find(l => l.id === 'event-1-p0-icon')!.paint['icon-opacity']).toBe(1);

        act(() => {
            renderer.update(<MarkerDrawer data={makeData([event])}/>);
        });
        await act(async () => {
            await Promise.resolve();
        });
        expect(symbolLayers(renderer).find(l => l.id === 'event-1-p0-icon')!.paint['icon-opacity']).toBe(0.7);
    });
});
