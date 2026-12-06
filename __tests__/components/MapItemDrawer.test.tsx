import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {Text} from 'react-native';
import MapItemDrawer from '@/components/map/MapItemDrawer';
import {City} from '@/utils/types/shared-types';
import {formatDistance} from '@/utils/distance';
import {getDistanceFromPointToZone, getItemDistance} from '@/services/map-service';
import HighText from '@/components/shared/HighText';

jest.mock('react-native-paper', () => {
    const React = require('react');
    const {Pressable, View} = jest.requireActual('react-native');
    const TouchableRipple = (props: any) =>
        React.createElement(Pressable, {onPress: props.onPress}, props.children);
    TouchableRipple.displayName = 'TouchableRipple';
    return {
        useTheme: () => ({colors: new Proxy({}, {get: () => '#000000'})}),
        Divider: (props: any) => React.createElement(View, {testID: 'divider'}),
        Icon: (props: any) => React.createElement(View, {testID: 'icon', source: props.source}),
        TouchableRipple,
    };
});

jest.mock('expo-image', () => {
    const React = require('react');
    const {View} = jest.requireActual('react-native');
    return {Image: (props: any) => React.createElement(View, {testID: 'expo-image'})};
});

jest.mock('@/utils/react', () => ({
    borderRadius: {SMALL: 4, NORMAL: 8, BIG: 16, FULL: 999},
    customColors: new Proxy({withOpacity: () => 'rgba(0,0,0,0.5)'} as any, {get: (t: any, k: string | symbol) => t[k] ?? '#000000'}),
    iconSize: {SMALL: 16, BIG: 40, CUSTOM: (n: number) => n},
    size: {FULL: '100%', CUSTOM: (n: number) => n},
    spacing: {SMALL: 4, SMALL_EXTRA: 2, NORMAL: 8, LONG: 16, CUSTOM: (n: number) => n},
}));

jest.mock('@/utils/resources', () => ({getIcon: jest.fn(() => 'icon-asset')}));

jest.mock('@/utils/distance', () => ({formatDistance: jest.fn((d: number) => `dist:${d}`)}));

jest.mock('@/utils/times', () => ({formatDateTime: () => 'date-time'}));

jest.mock('@/components/shared/HighText', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').Text, null, props.text ?? props.children);
    },
}));

jest.mock('@/components/shared/CustomText', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').Text, null, props.children);
    },
}));

jest.mock('@/components/shared/HorizontalView', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').View, props, props.children);
    },
}));

jest.mock('@/components/map/MarkerDrawer', () => ({getCityNewIcon: () => 'icon-asset'}));

jest.mock('@/services/map-service', () => {
    const {MapDataType} = jest.requireActual('@/utils/types/shared-types');
    return {
        getDistanceFromPointToZone: jest.fn(() => null),
        getItemDistance: jest.fn(() => undefined),
        getMapaDataType: (item: any) => {
            if ('location' in item) return MapDataType.ECOPUNTOS;
            if ('cityNew' in item) return MapDataType.CITY_EVENTS;
            if ('reason' in item) return MapDataType.POWER_OUTAGE_ZONES;
            return MapDataType.TRUCK_ZONES;
        },
    };
});

jest.mock('@/i18n', () => ({
    __esModule: true,
    default: {t: (key: string, opts?: any) => (opts?.count != null ? `${key}:${opts.count}` : key)},
}));

const POINT = {latitude: -31.6, longitude: -60.7};

const ECO = {
    $id: 'eco-1',
    name: 'Eco A',
    location: POINT,
    city: City.SANTA_FE,
    isEcoCarga: false,
    isLibrary: false,
    isAutomatic: false,
    address: 'Calle 1',
} as any;

const EVENT = {
    $id: 'event-1',
    title: 'Event A',
    startDate: Date.now() + 3600000,
    cityNew: {title: 'News', city: City.SANTA_FE},
    locations: [JSON.stringify(POINT)],
} as any;

const ZONE = {
    $id: 'zone-1',
    name: 'Zone A',
    city: City.SANTA_FE,
    polygon: [[{latitude: -31.6, longitude: -60.7}]],
} as any;

const OUTAGE = {
    $id: 'outage-1',
    reason: 'maintenance',
    startDate: Date.now(),
    endDate: Date.now() + 3600000,
    city: City.SANTA_FE,
    polygon: [[{latitude: -31.6, longitude: -60.7}]],
} as any;

const HOME = {latitude: -31.5, longitude: -60.6};

const mounted: TestRenderer.ReactTestRenderer[] = [];

function render(element: any) {
    let renderer!: TestRenderer.ReactTestRenderer;
    act(() => {
        renderer = TestRenderer.create(element);
    });
    mounted.push(renderer);
    return renderer;
}

function textContents(renderer: TestRenderer.ReactTestRenderer) {
    return renderer.root.findAllByType(Text as any).map(t => t.props.children);
}

beforeEach(() => {
    jest.useFakeTimers();
    jest.resetAllMocks();
    (formatDistance as jest.Mock).mockImplementation((d: number) => `dist:${d}`);
    (getItemDistance as jest.Mock).mockReturnValue(undefined);
});

afterEach(() => {
    for (const renderer of mounted.splice(0)) {
        act(() => renderer.unmount());
    }
    jest.useRealTimers();
});

describe('MapItemDrawer stale distance/city labels', () => {
    it.each([
        ['EcoPunto', ECO],
        ['CityNewEvent', EVENT],
    ])('%s shows the latest city on rerender when home is undefined', (_name, item) => {
        const renderer = render(<MapItemDrawer item={item} home={undefined} onClick={jest.fn()}/>);
        expect(textContents(renderer)).toContain('Santa Fe');
        act(() => {
            jest.advanceTimersByTime(10);
            renderer.update(
                <MapItemDrawer item={{...item, city: City.SANTO_TOME, ...(item === EVENT ? {cityNew: {...EVENT.cityNew, city: City.SANTO_TOME}} : {})}} home={undefined} onClick={jest.fn()}/>,
            );
        });
        expect(textContents(renderer)).toContain('Santo Tomé');
        expect(textContents(renderer)).not.toContain('Santa Fe');
    });

    it.each([
        ['EcoPunto', ECO],
        ['CityNewEvent', EVENT],
    ])('%s drops the stale distance and shows the city when home is removed', (_name, item) => {
        (getItemDistance as jest.Mock).mockReturnValue(2.5);
        const renderer = render(<MapItemDrawer item={item} home={HOME} onClick={jest.fn()}/>);
        expect(textContents(renderer)).toContain('dist:2.5');
        act(() => {
            jest.advanceTimersByTime(10);
            renderer.update(<MapItemDrawer item={item} home={undefined} onClick={jest.fn()}/>);
        });
        expect(textContents(renderer)).toContain('Santa Fe');
        expect(textContents(renderer)).not.toContain('dist:2.5');
    });

    it.each([
        ['EcoPunto', ECO],
        ['CityNewEvent', EVENT],
    ])('%s updates the distance label when the measured distance changes', (_name, item) => {
        (getItemDistance as jest.Mock).mockReturnValue(2.5);
        const renderer = render(<MapItemDrawer item={item} home={HOME} onClick={jest.fn()}/>);
        expect(textContents(renderer)).toContain('dist:2.5');
        (getItemDistance as jest.Mock).mockReturnValue(4);
        act(() => {
            renderer.update(<MapItemDrawer item={{...item}} home={HOME} onClick={jest.fn()}/>);
        });
        expect(textContents(renderer)).toContain('dist:4');
    });

    it.each([
        ['TruckZone', ZONE],
        ['PowerOutageZone', OUTAGE],
    ])('%s keeps the your-zone marker at zero distance and formats nonzero distances', (_name, item) => {
        (getDistanceFromPointToZone as jest.Mock).mockReturnValue(0);
        const renderer = render(<MapItemDrawer item={item} home={HOME} onClick={jest.fn()}/>);
        expect(textContents(renderer)).toContain('map.item.yourZone');
        const markers = renderer.root.findAllByType(HighText as any);
        expect(markers.some(marker => marker.props.contrast === true)).toBe(true);
        (getDistanceFromPointToZone as jest.Mock).mockReturnValue(3.2);
        act(() => {
            renderer.update(<MapItemDrawer item={{...item, polygon: [[{latitude: -31.61, longitude: -60.71}]]}} home={HOME} onClick={jest.fn()}/>);
        });
        expect(textContents(renderer)).toContain('dist:3.2');
        expect(textContents(renderer)).not.toContain('map.item.yourZone');
        expect(renderer.root.findAllByType(HighText as any).every(marker => marker.props.contrast !== true)).toBe(true);
    });
});
