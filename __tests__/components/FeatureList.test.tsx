import TestRenderer, {act} from 'react-test-renderer';
import {FeatureList} from '@/app/(tabs)/map';
import {SegmentedButtons} from 'react-native-paper';
import {FlashList} from '@shopify/flash-list';
import {MapDataType} from '@/utils/types/shared-types';
import type {MapData, MapPointGroup} from '@/services/map-service';

const mockFlashListApi = {scrollToIndex: jest.fn(), scrollToTop: jest.fn()};

jest.mock('@shopify/flash-list', () => {
    const React = require('react');
    const {View} = require('react-native');
    const FlashList = React.forwardRef((props: any, ref: any) => {
        React.useImperativeHandle(ref, () => mockFlashListApi, []);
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
    const passthrough = (props: any) => React.createElement(View, props);
    return {
        useTheme: () => ({colors: {onSurface: '#000', tertiary: '#333', onTertiary: '#fff', secondaryContainer: '#eee', onSecondaryContainer: '#111', onSurfaceVariant: '#888', inverseSurface: '#000', elevation: {level1: '#fff'}}}),
        Button: passthrough,
        IconButton: passthrough,
        Surface: passthrough,
        SegmentedButtons: passthrough,
        Portal: ({children}: any) => children ?? null,
    };
});

jest.mock('react-native-reanimated', () => {
    const React = require('react');
    const {View} = require('react-native');
    return {
        __esModule: true,
        default: {View: (props: any) => React.createElement(View, props)},
        useSharedValue: (value: any) => ({value}),
        useAnimatedStyle: (fn: any) => fn(),
        withSpring: (value: any) => value,
    };
});

jest.mock('react-native-worklets', () => ({scheduleOnRN: jest.fn()}));

jest.mock('react-native-gesture-handler', () => {
    const React = require('react');
    const {View} = require('react-native');
    const chain: any = new Proxy({}, {get: () => () => chain});
    return {
        Gesture: {Pan: () => chain},
        GestureDetector: ({children}: any) => children ?? null,
        GestureHandlerRootView: (props: any) => React.createElement(View, props),
    };
});

jest.mock('expo-router', () => ({useLocalSearchParams: () => ({})}));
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

jest.mock('@/components/map/MapCanvas', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/map/MapItemDrawer', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/map/MapItemDetails', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/map/SimpleMessage', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/EmptyView', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/HorizontalView', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/CustomText', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/CustomLoading', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/CustomDivider', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/InformationAlert', () => ({
    InformationAlert: () => null,
    InformationAlertType: {ERROR: 'ERROR', INFO: 'INFO'},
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

const POINT = [-60.7, -31.6];
const ecoA = {$id: 'eco-a', name: 'Eco A', location: POINT};
const ecoB = {$id: 'eco-b', name: 'Eco B', location: POINT};
const event = {$id: 'event-1', title: 'Evento 1', cityNew: {}, locations: [JSON.stringify(POINT)]};
const outage = {$id: 'outage-1', name: 'Corte 1', polygon: [[POINT]], reason: 'x'};
const zone = {$id: 'zone-1', name: 'Zona 1', polygon: [[POINT]], schedule: []};

const data = {
    ecopuntos: [ecoA, ecoB],
    truckZones: [zone],
    newsWithEvents: [event],
    powerOutageZones: [outage],
    list: [event, outage, zone, ecoA, ecoB],
} as unknown as MapData;

const group = {
    key: '-60.7,-31.6',
    point: POINT,
    entries: [
        {item: ecoA, point: POINT, coordIdx: 0},
        {item: ecoB, point: POINT, coordIdx: 0},
    ],
    items: [ecoA, ecoB],
} as unknown as MapPointGroup;

function listIds(renderer: TestRenderer.ReactTestRenderer) {
    return (renderer.root.findByType(FlashList as any).props.data ?? []).map((i: any) => i.$id);
}

function drain() {
    act(() => {
        jest.runOnlyPendingTimers();
    });
}

describe('FeatureList', () => {
    beforeEach(() => {
        jest.useFakeTimers();
        mockFlashListApi.scrollToIndex.mockClear();
        mockFlashListApi.scrollToTop.mockClear();
    });
    afterEach(() => {
        jest.useRealTimers();
    });

    it('shows all categories plus the selected group segment and member items', () => {
        let renderer!: TestRenderer.ReactTestRenderer;
        act(() => {
            renderer = TestRenderer.create(
                <FeatureList data={data} group={group}
                    onItemSelected={jest.fn()} onExitGroup={jest.fn()}/>);
        });
        drain();

        const segmented = renderer.root.findByType(SegmentedButtons as any);
        expect(segmented.props.value).toBe('__group__');
        expect(segmented.props.buttons.map((b: any) => b.value)).toEqual([
            '__group__', MapDataType.CITY_EVENTS, MapDataType.POWER_OUTAGE_ZONES,
            MapDataType.TRUCK_ZONES, MapDataType.ECOPUNTOS,
        ]);
        expect(listIds(renderer)).toEqual(['eco-a', 'eco-b']);
        // Entering a group with no selection starts the list at its first item
        expect(mockFlashListApi.scrollToTop).toHaveBeenCalled();
    });

    it('keeps the chosen category after a group exit instead of resetting it', () => {
        jest.useFakeTimers();
        const onExitGroup = jest.fn();
        let renderer!: TestRenderer.ReactTestRenderer;
        act(() => {
            renderer = TestRenderer.create(
                <FeatureList data={data} group={group}
                    onItemSelected={jest.fn()} onExitGroup={onExitGroup}/>);
        });
        drain();

        const segmented = renderer.root.findByType(SegmentedButtons as any);
        act(() => {
            segmented.props.onValueChange(MapDataType.POWER_OUTAGE_ZONES);
        });
        expect(onExitGroup).toHaveBeenCalledTimes(1);

        // Parent clears the group and restores the full list
        act(() => {
            renderer.update(
                <FeatureList data={data}
                    onItemSelected={jest.fn()} onExitGroup={onExitGroup}/>);
        });
        drain();
        drain();

        const updated = renderer.root.findByType(SegmentedButtons as any);
        expect(updated.props.value).toBe(MapDataType.POWER_OUTAGE_ZONES);
        expect(updated.props.buttons.map((b: any) => b.value)).not.toContain('__group__');
        expect(listIds(renderer)).toEqual(['event-1', 'outage-1', 'zone-1', 'eco-a', 'eco-b']);
        // Scrolled to the first outage (index 1), not back to the first item
        expect(mockFlashListApi.scrollToIndex)
            .toHaveBeenCalledWith(expect.objectContaining({index: 1}));
    });

    it('scrolls to the selected member inside a group', () => {
        let renderer!: TestRenderer.ReactTestRenderer;
        act(() => {
            renderer = TestRenderer.create(
                <FeatureList data={data} group={group} selectedItem={ecoB as any}
                    onItemSelected={jest.fn()} onExitGroup={jest.fn()}/>);
        });
        drain();

        expect(mockFlashListApi.scrollToIndex)
            .toHaveBeenCalledWith(expect.objectContaining({index: 1}));
        expect(renderer.root.findByType(SegmentedButtons as any).props.value).toBe('__group__');
    });
});
