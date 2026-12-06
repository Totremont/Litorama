import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import MapCanvas from '@/components/map/MapCanvas.native';
import type {MapData} from '@/services/map-service';
import {City, WeekDay} from '@/utils/types/shared-types';
import type {EcoPunto} from '@/utils/types/database';

jest.mock('@/assets/icons/map-pills-png', () => ({
    MAP_PILLS_HASH: 'abc123',
    MAP_PILLS_PNG_BASE64: 'cG5n',
}));

jest.mock('expo-file-system', () => {
    const registry = (globalThis as any).__mapPillsFsReg ??= {
        cacheUri: 'file:///cache/',
        written: [] as {uri: string, content: string, options?: any}[],
        existing: new Set<string>(),
        writeError: undefined as any,
    };
    class FakeFile {
        uri: string;
        constructor(...uris: any[]) {
            this.uri = uris
                .map((u: any) => (typeof u === 'string' ? u : u.uri).replace(/\/+$/, ''))
                .join('/');
        }
        get exists() {
            return registry.existing.has(this.uri);
        }
        write(content: string, options?: any) {
            if (registry.writeError) {
                throw registry.writeError;
            }
            registry.written.push({uri: this.uri, content, options});
            registry.existing.add(this.uri);
        }
    }
    return {
        __registry: registry,
        File: FakeFile,
        Paths: {cache: {uri: registry.cacheUri}},
    };
});

jest.mock('@maplibre/maplibre-react-native', () => {
    const React = require('react');
    const {View} = jest.requireActual('react-native');
    const registry = (globalThis as any).__mlrnReg ??= {
        queryRenderedFeatures: jest.fn(),
        mapProps: undefined as any,
    };
    return {
        __registry: registry,
        Map: React.forwardRef(function MockMap(props: any, ref: any) {
            registry.mapProps = props;
            React.useImperativeHandle(ref, () => ({
                queryRenderedFeatures: registry.queryRenderedFeatures,
            }), []);
            return React.createElement(View, {testID: 'map'}, props.children);
        }),
        Camera: React.forwardRef(function MockCamera(props: any, ref: any) {
            React.useImperativeHandle(ref, () => ({flyTo: jest.fn()}), []);
            return null;
        }),
        GeoJSONSource: ({children}: any) => children ?? null,
        Images: () => null,
        Layer: () => null,
        TransformRequestManager: {addHeader: jest.fn()},
    };
});

// The tile provider check is mocked so tests never reach the network
jest.mock('@/services/map-service', () => ({
    ...jest.requireActual('@/services/map-service'),
    resolveMapTileProvider: jest.fn(),
}));

jest.mock('@/utils/resources', () => ({
    getIcon: jest.fn(() => 'icon-asset'),
}));

jest.mock('@/i18n', () => ({
    __esModule: true,
    default: {t: (key: string, opts?: any) => (opts?.count != null ? `${key}:${opts.count}` : key)},
}));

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

const registry = (jest.requireMock('@maplibre/maplibre-react-native') as any).__registry;
const fsReg = (jest.requireMock('expo-file-system') as any).__registry;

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

function makeData(list: any[]): MapData {
    return {
        ecopuntos: list,
        truckZones: [],
        newsWithEvents: [],
        powerOutageZones: [],
        list,
    } as MapData;
}

const pointFeature = (properties: any, coordinates = [-60.7, -31.6]) => ({
    type: 'Feature',
    geometry: {type: 'Point', coordinates},
    properties,
});

async function render(props: any) {
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
        renderer = TestRenderer.create(<MapCanvas onMapPress={jest.fn()} {...props}/>);
    });
    return renderer;
}

function freshModule() {
    jest.resetModules();
    return require('@/components/map/MapCanvas.native');
}

async function tap(point = [10, 20]) {
    await act(async () => {
        registry.mapProps.onPress({nativeEvent: {point}});
        await Promise.resolve();
    });
}

const mapService = jest.requireMock('@/services/map-service') as any;
const transformRequests = (jest.requireMock('@maplibre/maplibre-react-native') as any).TransformRequestManager;

beforeEach(() => {
    jest.resetAllMocks();
    mapService.resolveMapTileProvider.mockResolvedValue(mapService.DEFAULT_MAP_TILE_PROVIDER);
    registry.mapProps = undefined;
    registry.queryRenderedFeatures.mockResolvedValue([]);
    fsReg.written.length = 0;
    fsReg.writeError = undefined;
    fsReg.existing.clear();
});

describe('MapCanvas.native marker sprite', () => {
    const prefix = 'file:///cache/map-pills-abc123';
    const pngWrites = () => fsReg.written.filter((w: {uri: string}) => w.uri.endsWith('.png'));
    const jsonWrites = () => fsReg.written.filter((w: {uri: string}) => w.uri.endsWith('.json'));

    it('materializes the four sprite files from the embedded PNG but skips the style once unmounted', async () => {
        let renderer!: TestRenderer.ReactTestRenderer;
        act(() => {
            renderer = TestRenderer.create(<MapCanvas onMapPress={jest.fn()} data={makeData([makeEcoPunto()])}/>);
        });
        act(() => renderer.unmount());
        await act(async () => {
            await Promise.resolve();
        });
        expect(JSON.parse(registry.mapProps.mapStyle).sprite).toBeUndefined();

        expect(pngWrites().map((w: {uri: string}) => w.uri).sort()).toEqual([`${prefix}.png`, `${prefix}@2x.png`]);
        for (const write of pngWrites()) {
            expect(write.content).toBe('cG5n');
            expect(write.options).toEqual({encoding: 'base64'});
        }
        expect(jsonWrites().map((w: {uri: string}) => w.uri).sort()).toEqual([`${prefix}.json`, `${prefix}@2x.json`]);
        const metadata = JSON.parse(jsonWrites()[0].content);
        expect(metadata['label-capsule']).toMatchObject({width: 128, height: 32, pixelRatio: 2, stretchX: [[16, 112]]});
        expect(metadata['count-blue']).toMatchObject({pixelRatio: 2, stretchX: [[16, 32]]});
        expect(metadata['count-green']).toMatchObject({pixelRatio: 2, stretchX: [[16, 32]]});
    });

    it('switches mapStyle to the sprite prefix and reuses the cache on remount', async () => {
        let renderer = await render({data: makeData([makeEcoPunto()]), onMapPress: jest.fn()});
        await act(async () => {
            await Promise.resolve();
        });
        const writes = fsReg.written.length;
        expect(JSON.parse(registry.mapProps.mapStyle).sprite).toBe(prefix);

        act(() => renderer.unmount());
        renderer = await render({data: makeData([makeEcoPunto()]), onMapPress: jest.fn()});
        await act(async () => {
            await Promise.resolve();
        });
        expect(JSON.parse(registry.mapProps.mapStyle).sprite).toBe(prefix);
        expect(fsReg.written).toHaveLength(writes);
    });

    it('rewrites only the metadata when cached images already exist', async () => {
        const mod = freshModule();
        for (const suffix of ['', '@2x']) {
            fsReg.existing.add(`${prefix}${suffix}.png`);
            fsReg.existing.add(`${prefix}${suffix}.json`);
        }
        await expect(mod.prepareMarkerSprite()).resolves.toBe(prefix);
        expect(pngWrites()).toHaveLength(0);
        expect(jsonWrites().map((w: {uri: string}) => w.uri).sort()).toEqual([`${prefix}.json`, `${prefix}@2x.json`]);
    });

    it('warns on write failure and retries on the next request', async () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        const mod = freshModule();
        fsReg.writeError = new Error('disk full');
        await expect(mod.prepareMarkerSprite()).rejects.toThrow('disk full');
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('map-pills'));

        fsReg.writeError = undefined;
        await expect(mod.prepareMarkerSprite()).resolves.toBe(prefix);
        warn.mockRestore();
    });
});

describe('MapCanvas.native tile provider', () => {
    const tiles = () => JSON.parse(registry.mapProps.mapStyle).sources['raster-tiles'].tiles[0];

    it('falls back to OpenStreetMap when the MapTiler check fails, keeping the sprite', async () => {
        let resolveProvider: (provider: string) => void = () => {};
        mapService.resolveMapTileProvider.mockImplementation(() => new Promise(r => { resolveProvider = r; }));
        await render({data: makeData([makeEcoPunto()]), onMapPress: jest.fn()});
        await act(async () => {
            await Promise.resolve();
        });
        const sprite = JSON.parse(registry.mapProps.mapStyle).sprite;
        expect(sprite).toBeDefined();

        await act(async () => {
            resolveProvider(mapService.MapTileProvider.OPENSTREETMAP);
        });
        expect(tiles()).toBe(mapService.OPENSTREETMAP_TILE_URL);
        expect(JSON.parse(registry.mapProps.mapStyle).sprite).toBe(sprite);
    });

    it('reports the default provider first and then the resolved one', async () => {
        const onTileProviderChange = jest.fn();
        mapService.resolveMapTileProvider.mockResolvedValue(mapService.MapTileProvider.OPENSTREETMAP);
        await render({data: makeData([makeEcoPunto()]), onMapPress: jest.fn(), onTileProviderChange});
        await act(async () => {
            await Promise.resolve();
        });
        expect(onTileProviderChange).toHaveBeenNthCalledWith(1, mapService.DEFAULT_MAP_TILE_PROVIDER);
        expect(onTileProviderChange).toHaveBeenLastCalledWith(mapService.MapTileProvider.OPENSTREETMAP);
    });

    it('keeps MapTiler when the check succeeds', async () => {
        mapService.resolveMapTileProvider.mockResolvedValue(mapService.MapTileProvider.MAPTILER);
        await render({data: makeData([makeEcoPunto()]), onMapPress: jest.fn()});
        await act(async () => {
            await Promise.resolve();
        });
        expect(tiles()).toContain('api.maptiler.com');
    });

    it('identifies the app with its own User-Agent on OpenStreetMap requests only', async () => {
        await render({data: makeData([makeEcoPunto()]), onMapPress: jest.fn()});
        expect(transformRequests.addHeader).toHaveBeenCalledWith(expect.objectContaining({
            id: 'openstreetmap-user-agent',
            name: 'User-Agent',
            value: 'Litorama (+https://litorama.com.ar)',
        }));
        const {match} = transformRequests.addHeader.mock.calls[0][0];
        expect(match.test('https://tile.openstreetmap.org/1/2/3.png')).toBe(true);
        expect(match.test('https://api.maptiler.com/maps/openstreetmap/1/2/3.png?key=k')).toBe(false);
    });
});

describe('MapCanvas.native press handling', () => {
    it('queries only the selectable icon layers at the exact tapped point', async () => {
        const onMapPress = jest.fn();
        const data = makeData([makeEcoPunto({$id: 'eco-1'}), makeEcoPunto({$id: 'eco-2', location: [-60.5, -31.4]})]);
        await render({data, onMapPress});
        await tap([33, 44]);

        expect(registry.queryRenderedFeatures).toHaveBeenCalledTimes(1);
        const [point, options] = registry.queryRenderedFeatures.mock.calls[0];
        expect(point).toEqual([33, 44]);
        expect(options.layers).toEqual(['eco-1-p0-icon', 'eco-2-p0-icon']);
    });

    it('forwards the first returned feature with its marker coordinate', async () => {
        const onMapPress = jest.fn();
        const eco = makeEcoPunto({$id: 'eco-1'});
        await render({data: makeData([eco]), onMapPress});
        registry.queryRenderedFeatures.mockResolvedValue([
            pointFeature({itemId: 'eco-1'}),
            pointFeature({itemId: 'other'}),
        ]);
        await tap();

        expect(onMapPress).toHaveBeenCalledTimes(1);
        expect(onMapPress).toHaveBeenCalledWith(eco, {latitude: -31.6, longitude: -60.7});
    });

    it('forwards the group when a group marker feature is tapped', async () => {
        const onMapPress = jest.fn();
        const a = makeEcoPunto({$id: 'eco-a'});
        const b = makeEcoPunto({$id: 'eco-b'});
        await render({data: makeData([a, b]), onMapPress});
        registry.queryRenderedFeatures.mockResolvedValue([pointFeature({groupKey: '-60.7,-31.6'})]);
        await tap();

        expect(onMapPress).toHaveBeenCalledTimes(1);
        const [target, coordinate] = onMapPress.mock.calls[0];
        expect(target.items.map((i: any) => i.$id).sort()).toEqual(['eco-a', 'eco-b']);
        expect(coordinate).toEqual({latitude: -31.6, longitude: -60.7});
    });

    it('reports a background press when nothing selectable was hit', async () => {
        const onMapPress = jest.fn();
        await render({data: makeData([makeEcoPunto()]), onMapPress});
        registry.queryRenderedFeatures.mockResolvedValue([]);
        await tap();
        expect(onMapPress).toHaveBeenCalledWith();

        onMapPress.mockClear();
        registry.queryRenderedFeatures.mockResolvedValue([pointFeature({itemId: 'gone'})]);
        await tap();
        expect(onMapPress).toHaveBeenCalledWith();
    });

    it('reports a background press when the query rejects', async () => {
        const onMapPress = jest.fn();
        await render({data: makeData([makeEcoPunto()]), onMapPress});
        registry.queryRenderedFeatures.mockRejectedValue(new Error('query failed'));
        await tap();
        expect(onMapPress).toHaveBeenCalledWith();
    });

    it('skips the query entirely when there are no selectable layers', async () => {
        const onMapPress = jest.fn();
        await render({data: makeData([]), onMapPress});
        await tap();
        expect(registry.queryRenderedFeatures).not.toHaveBeenCalled();
        expect(onMapPress).toHaveBeenCalledWith();
    });
});
