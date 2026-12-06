import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {View} from 'react-native';
import MapViewer from '@/app/(tabs)/map';
import {MAP_ZOOM} from '@/services/map-service';
import type {MapData} from '@/services/map-service';
import {AppGlobalContext} from '@/utils/react';

jest.mock('@shopify/flash-list', () => {
    const React = require('react');
    const {View} = require('react-native');
    const FlashList = React.forwardRef((props: any, ref: any) => {
        React.useImperativeHandle(ref, () => ({scrollToIndex: jest.fn(), scrollToTop: jest.fn()}), []);
        return React.createElement(View, null,
            (props.data ?? []).map((item: any, index: number) =>
                React.createElement(React.Fragment, {key: index}, props.renderItem?.({item, index}))));
    });
    FlashList.displayName = 'FlashList';
    return {FlashList};
});

jest.mock('react-native-paper', () => {
    const React = require('react');
    const {View} = require('react-native');
    const passthrough = (props: any) => React.createElement(View, props, props.children);
    return {
        useTheme: () => ({colors: new Proxy({}, {get: () => '#000000'})}),
        Button: passthrough,
        IconButton: passthrough,
        Surface: passthrough,
        SegmentedButtons: passthrough,
        Portal: ({children}: any) => children ?? null,
    };
});

jest.mock('react-native-reanimated', () => {
    const React = require('react');
    const {View} = jest.requireActual('react-native');
    return {
        __esModule: true,
        default: {View: (props: any) => React.createElement(View, props)},
        useSharedValue: (init: any) => {
            const [box] = React.useState(() => ({value: init}));
            return box;
        },
        cancelAnimation: jest.fn(),
        useAnimatedStyle: (fn: any) => fn(),
        withSpring: jest.fn((value: any) => value),
    };
});

jest.mock('react-native-worklets', () => ({scheduleOnRN: jest.fn((fn: any, ...args: any[]) => fn(...args))}));

jest.mock('react-native-gesture-handler', () => {
    const React = require('react');
    const {View} = jest.requireActual('react-native');
    const chain: any = new Proxy({}, {get: () => () => chain});
    return {
        __chain: chain,
        Gesture: {Pan: jest.fn(() => chain)},
        GestureDetector: (props: any) => React.createElement('GestureDetector', props, props.children),
        GestureHandlerRootView: (props: any) => React.createElement(View, props),
    };
});

jest.mock('expo-router', () => {
    const registry = {setOptions: jest.fn()};
    return {
        __registry: registry,
        useLocalSearchParams: () => ({}),
        useNavigation: () => ({setOptions: registry.setOptions}),
    };
});

jest.mock('@/components/shared/AppBar', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').View, {testID: 'app-bar'}, props.extras);
    },
}));

jest.mock('@/components/map/MapAttribution', () => {
    const registry = {attribution: undefined as any, credits: undefined as any};
    return {
        __registry: registry,
        MapAttribution: (props: any) => {
            registry.attribution = props;
            return null;
        },
        MapCreditsOverlay: (props: any) => {
            registry.credits = props;
            return null;
        },
    };
});
jest.mock('expo-location', () => ({
    Accuracy: {Balanced: 3},
    getLastKnownPositionAsync: jest.fn(() => Promise.resolve(null)),
    getCurrentPositionAsync: jest.fn(() => Promise.resolve(null)),
}));
jest.mock('@maplibre/maplibre-react-native', () => ({}));

jest.mock('@/i18n', () => ({
    __esModule: true,
    default: {t: (key: string, opts?: any) => (opts?.count != null ? `${key}:${opts.count}` : key)},
}));

jest.mock('@/utils/resources', () => ({
    getIcon: jest.fn(() => 'icon-asset'),
    isEnumValue: (e: any, v: any) => Object.values(e).includes(v),
}));

jest.mock('@/components/map/MapCanvas', () => {
    const React = require('react');
    const registry = {props: undefined as any, moveToRegion: jest.fn()};
    const MapCanvas = React.forwardRef(function MockMapCanvas(props: any, ref: any) {
        registry.props = props;
        React.useImperativeHandle(ref, () => ({moveToRegion: registry.moveToRegion}), []);
        return null;
    });
    return {__esModule: true, __registry: registry, default: MapCanvas};
});

jest.mock('@/components/map/MapItemDrawer', () => {
    const registry = {instances: [] as any[]};
    const MapItemDrawer = (props: any) => {
        registry.instances.push(props);
        return null;
    };
    return {__esModule: true, __registry: registry, default: MapItemDrawer};
});

jest.mock('@/components/map/MapItemDetails', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/map/SimpleMessage', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/EmptyView', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/CustomText', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/CustomLoading', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/CustomDivider', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/InformationAlert', () => ({
    InformationAlert: () => null,
    InformationAlertType: {ERROR: 'ERROR', INFO: 'INFO'},
}));
jest.mock('@/components/shared/HorizontalView', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').View, props, props.children);
    },
}));

jest.mock('@/services/map-service', () => {
    const actual = jest.requireActual('@/services/map-service');
    return {...actual, getMapData: jest.fn()};
});

jest.mock('@/services/location-service', () => ({
    getUserPosition: jest.fn(() => Promise.resolve(null)),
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

const {getMapData} = jest.requireMock('@/services/map-service');
const gestureMock = jest.requireMock('react-native-gesture-handler');
const mockGetUserPosition = (jest.requireMock('@/services/location-service') as any).getUserPosition;
const canvasReg = (jest.requireMock('@/components/map/MapCanvas') as any).__registry;
const drawerReg = (jest.requireMock('@/components/map/MapItemDrawer') as any).__registry;
const routerReg = (jest.requireMock('expo-router') as any).__registry;
const attributionReg = (jest.requireMock('@/components/map/MapAttribution') as any).__registry;

const home = {latitude: 20, longitude: 20};
const near = {latitude: 10.001, longitude: 10.001};
const far = {latitude: 10.01, longitude: 10.01};

function makeEvent(id: string, points: [number, number][], title = id) {
    return {
        $id: id,
        $createdAt: '',
        $updatedAt: '',
        locations: points.map(p => JSON.stringify(p)),
        addresses: [],
        summary: '',
        notification: null,
        title,
        emoji: null,
        startDate: null,
        endDate: null,
        cityNew: {
            $id: 'new-1',
            $createdAt: '',
            $updatedAt: '',
            date: 0,
            title: 'Noticia',
            normalizedTitle: 'noticia',
            summary: '',
            picture: null,
            link: '',
            city: 'santa-fe',
            categories: [],
            eventCount: points.length,
            events: null,
        },
    } as any;
}

const item1 = makeEvent('ev-1', [[near.longitude, near.latitude], [far.longitude, far.latitude]]);
const item2 = makeEvent('ev-2', [[far.longitude, far.latitude]]);

function dataWith(list: any[]): MapData {
    return {
        list,
        ecopuntos: [],
        truckZones: [],
        newsWithEvents: list,
        powerOutageZones: [],
    } as unknown as MapData;
}

const mounted: TestRenderer.ReactTestRenderer[] = [];

async function render() {
    const context = {
        authenticationState: 'unauthenticated',
        requestPermission: jest.fn().mockResolvedValue(true),
    } as any;
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
        renderer = TestRenderer.create(
            <AppGlobalContext.Provider value={context}>
                <MapViewer/>
            </AppGlobalContext.Provider>
        );
    });
    mounted.push(renderer);
    return renderer;
}

async function flushData(data: MapData) {
    getMapData.mockResolvedValue(data);
    await act(async () => {
        jest.advanceTimersByTime(0);
        await Promise.resolve();
        await Promise.resolve();
    });
}

beforeEach(() => {
    jest.useFakeTimers();
    jest.resetAllMocks();
    canvasReg.props = undefined;
    drawerReg.instances.length = 0;
    gestureMock.Gesture.Pan.mockImplementation(() => gestureMock.__chain);
    mockGetUserPosition.mockResolvedValue({coords: {latitude: home.latitude, longitude: home.longitude}});
});

afterEach(() => {
    for (const renderer of mounted.splice(0)) {
        act(() => renderer.unmount());
    }
    jest.useRealTimers();
});

function drawerFor(id: string) {
    return drawerReg.instances.filter((p: any) => p.item.$id === id).at(-1);
}

function measureHeader(renderer: TestRenderer.ReactTestRenderer, height = 40) {
    const detector = renderer.root.findAll(node => (node.type as any) === 'GestureDetector')[0];
    const handle = detector.findAllByType(View as any)[0];
    act(() => {
        handle.props.onLayout({nativeEvent: {layout: {height}}});
    });
}

describe('MapViewer marker anchor', () => {
    it('centers the tapped non-nearest location instead of the default nearest', async () => {
        await render();
        await flushData(dataWith([item1, item2]));
        await act(async () => {
            canvasReg.props.onMapPress(item1, near);
        });
        expect(canvasReg.moveToRegion).toHaveBeenLastCalledWith(near, MAP_ZOOM.CLOSE);
    });

    it('list selection keeps the nearest-location behavior', async () => {
        const renderer = await render();
        await flushData(dataWith([item1, item2]));
        measureHeader(renderer);
        await act(async () => {
            canvasReg.props.onMapPress(item1, near);
        });
        expect(canvasReg.moveToRegion).toHaveBeenLastCalledWith(near, MAP_ZOOM.CLOSE);
        await act(async () => {
            drawerFor('ev-1').onClick(item1);
        });
        expect(canvasReg.moveToRegion).toHaveBeenLastCalledWith(far, MAP_ZOOM.CLOSE);
    });

    it('re-tapping another location of the same item moves the camera again', async () => {
        await render();
        await flushData(dataWith([item1, item2]));
        await act(async () => {
            canvasReg.props.onMapPress(item1, near);
        });
        expect(canvasReg.moveToRegion).toHaveBeenLastCalledWith(near, MAP_ZOOM.CLOSE);
        await act(async () => {
            canvasReg.props.onMapPress(item1, far);
        });
        expect(canvasReg.moveToRegion).toHaveBeenLastCalledWith(far, MAP_ZOOM.CLOSE);
    });

    it('keeps the tapped anchor when the home fix arrives later', async () => {
        let resolvePosition: (v: any) => void = () => {};
        mockGetUserPosition.mockImplementation(() => new Promise(r => { resolvePosition = r; }));
        await render();
        await flushData(dataWith([item1, item2]));
        await act(async () => {
            canvasReg.props.onMapPress(item1, near);
        });
        expect(canvasReg.moveToRegion).toHaveBeenLastCalledWith(near, MAP_ZOOM.CLOSE);

        await act(async () => {
            resolvePosition({coords: {latitude: home.latitude, longitude: home.longitude}});
            await Promise.resolve();
        });
        const closeMoves = canvasReg.moveToRegion.mock.calls
            .filter(([, zoom]: [any, number]) => zoom === MAP_ZOOM.CLOSE);
        expect(closeMoves.at(-1)?.[0]).toEqual(near);
        expect(closeMoves.some(([region]: [any]) => region === far || (region?.latitude === far.latitude && region?.longitude === far.longitude))).toBe(false);
    });

    it('group member selection still centers on the group point', async () => {
        const a = makeEvent('ev-a', [[far.longitude, far.latitude]]);
        const b = makeEvent('ev-b', [[far.longitude, far.latitude]]);
        const renderer = await render();
        await flushData(dataWith([a, b]));
        measureHeader(renderer);
        await act(async () => {
            canvasReg.props.onMapPress({
                key: `${far.longitude},${far.latitude}`,
                point: [far.longitude, far.latitude],
                entries: [],
                items: [a, b],
            }, {latitude: far.latitude, longitude: far.longitude});
        });
        await act(async () => {
            drawerFor('ev-b').onClick(b);
        });
        expect(canvasReg.moveToRegion).toHaveBeenLastCalledWith(far, MAP_ZOOM.CLOSE);
    });

    it('background press does not move the camera', async () => {
        await render();
        await flushData(dataWith([item1, item2]));
        canvasReg.moveToRegion.mockClear();
        await act(async () => {
            canvasReg.props.onMapPress();
        });
        expect(canvasReg.moveToRegion).not.toHaveBeenCalled();
    });
});

describe('MapViewer details reopening', () => {
    // The sheet shows its Back button only while the details are visible
    const backButton = (renderer: TestRenderer.ReactTestRenderer) => renderer.root
        .findAll(node => node.props.children === 'map.viewer.back' && typeof node.props.onPress === 'function')[0];

    async function selectFromList(id: string, item: any) {
        await act(async () => {
            drawerFor(id).onClick(item);
        });
        // Details open after a delay that lets the sheet measure them
        await act(async () => {
            jest.advanceTimersByTime(250);
        });
    }

    async function pressBack(renderer: TestRenderer.ReactTestRenderer) {
        await act(async () => {
            backButton(renderer).props.onPress();
        });
    }

    it('reopens the details when the same list item is selected again after Back', async () => {
        const renderer = await render();
        await flushData(dataWith([item1, item2]));
        measureHeader(renderer);
        await selectFromList('ev-1', item1);
        expect(backButton(renderer)).toBeDefined();
        await pressBack(renderer);
        expect(backButton(renderer)).toBeUndefined();

        await selectFromList('ev-1', item1);
        expect(backButton(renderer)).toBeDefined();
    });

    it('reopens the details of the same group member after Back', async () => {
        const a = makeEvent('ev-a', [[far.longitude, far.latitude]]);
        const b = makeEvent('ev-b', [[far.longitude, far.latitude]]);
        const renderer = await render();
        await flushData(dataWith([a, b]));
        measureHeader(renderer);
        await act(async () => {
            canvasReg.props.onMapPress({
                key: `${far.longitude},${far.latitude}`,
                point: [far.longitude, far.latitude],
                entries: [],
                items: [a, b],
            }, {latitude: far.latitude, longitude: far.longitude});
        });
        await selectFromList('ev-b', b);
        expect(backButton(renderer)).toBeDefined();
        await pressBack(renderer);
        expect(backButton(renderer)).toBeUndefined();

        await selectFromList('ev-b', b);
        expect(backButton(renderer)).toBeDefined();
    });
});

describe('MapViewer map credits', () => {
    it('passes the tile provider reported by the map to the credits', async () => {
        await render();
        expect(attributionReg.attribution.provider).toBeUndefined();
        await act(async () => {
            canvasReg.props.onTileProviderChange('openstreetmap');
        });
        expect(attributionReg.attribution.provider).toBe('openstreetmap');
        expect(attributionReg.credits.provider).toBe('openstreetmap');
    });

    it('opens the credits from the app bar button and from the attribution line', async () => {
        await render();
        expect(attributionReg.credits.visible).toBe(false);

        // The screen replaces its header with an AppBar holding the credits button
        const header = routerReg.setOptions.mock.calls.at(-1)[0].header;
        let bar!: TestRenderer.ReactTestRenderer;
        act(() => {
            bar = TestRenderer.create(header());
        });
        const button = bar.root.findAll(node => node.props.icon === 'information')[0];
        await act(async () => {
            button.props.onPress();
        });
        expect(attributionReg.credits.visible).toBe(true);

        await act(async () => {
            attributionReg.credits.setVisible(false);
        });
        expect(attributionReg.credits.visible).toBe(false);
        await act(async () => {
            attributionReg.attribution.onPress();
        });
        expect(attributionReg.credits.visible).toBe(true);
        act(() => bar.unmount());
    });
});
