import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {Text} from 'react-native';
import CityNewItem from '@/components/home/CityNewItem';
import {MapDataType, NewCategory} from '@/utils/types/shared-types';
import {useRouter} from 'expo-router';

jest.mock('react-native-paper', () => {
    const React = require('react');
    const {Pressable, View} = jest.requireActual('react-native');
    const passthrough = (props: any) => React.createElement(View, props, props.children);
    const Card = (props: any) => React.createElement(View, props, props.children);
    Card.Content = passthrough;
    Card.Actions = passthrough;
    const IconButton = (props: any) =>
        React.createElement(Pressable, {testID: `icon-${props.icon}`, onPress: props.onPress});
    return {
        useTheme: () => ({colors: new Proxy({}, {get: () => '#000000'})}),
        Button: passthrough,
        Card,
        Divider: passthrough,
        Icon: passthrough,
        IconButton,
        Portal: ({children}: any) => children ?? null,
    };
});

jest.mock('expo-image', () => {
    const React = require('react');
    const {View} = jest.requireActual('react-native');
    return {Image: (props: any) => React.createElement(View, {testID: 'expo-image'})};
});

jest.mock('expo-router', () => ({
    useRouter: jest.fn(),
}));

jest.mock('@/utils/react', () => ({
    borderRadius: {NORMAL: 8, BIG: 16, FULL: 999},
    customColors: new Proxy({withOpacity: () => 'rgba(0,0,0,0.5)'} as any, {get: (t: any, k: string | symbol) => t[k] ?? '#000000'}),
    fontFamily: {GREAT_VIBES: 'GreatVibes', KANIT: 'Kanit'},
    iconSize: {SMALL: 16, SMALL_EXTRA: 12, BIG: 24, CUSTOM: (n: number) => n},
    routes: {MAP: '/map'},
    size: {FULL: '100%', CUSTOM: (n: number) => n},
    spacing: {SMALL: 4, SMALL_EXTRA: 2, NORMAL: 8, LONG: 16, CUSTOM: (n: number) => n},
    useExtendedTheme: () => ({colors: new Proxy({}, {get: () => '#000000'})}),
}));

jest.mock('@/utils/times', () => ({formatDateTime: () => 'date-time'}));

jest.mock('@/utils/resources', () => ({getImage: jest.fn(() => 'image-asset')}));

jest.mock('@/i18n', () => ({
    __esModule: true,
    default: {t: (key: string, opts?: any) => (opts?.count != null ? `${key}:${opts.count}` : opts?.city != null ? `${key}:${opts.city}` : key)},
}));

jest.mock('@/components/shared/Carousel', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(
            jest.requireActual('react-native').View,
            {testID: 'carousel', items: props.items, renderItem: props.renderItem},
            props.children,
        );
    },
}));

jest.mock('@/components/shared/BadgeList', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(
            jest.requireActual('react-native').View,
            {testID: 'badge-list', names: props.names},
        );
    },
}));

jest.mock('@/components/shared/Overlay', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').View, {testID: 'overlay'}, props.children);
    },
}));
jest.mock('@/components/shared/RemoteImage', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/EmptyView', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/EmptyResult', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/CustomText', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').Text, null, props.children);
    },
}));
jest.mock('@/components/shared/CustomDivider', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/HorizontalView', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').View, props, props.children);
    },
}));

const POINT = {latitude: -31.6, longitude: -60.7};

const EVENT_A = {
    $id: 'event-a',
    title: 'Event A',
    startDate: Date.now() + 3600000,
    addresses: ['Calle 1'],
    locations: [JSON.stringify(POINT)],
} as any;

const EVENT_B = {
    $id: 'event-b',
    title: 'Event B',
    startDate: Date.now() + 7200000,
    addresses: ['Calle 2'],
    locations: [JSON.stringify(POINT)],
} as any;

function newItem(categories: any[]) {
    return {
        $id: 'news-1',
        title: 'News',
        summary: 'Summary',
        city: 'SANTA FE',
        categories,
        events: [EVENT_A, EVENT_B],
        picture: null,
        link: 'https://x',
    } as any;
}

const mounted: TestRenderer.ReactTestRenderer[] = [];

function render(element: any) {
    let renderer!: TestRenderer.ReactTestRenderer;
    act(() => {
        renderer = TestRenderer.create(element);
    });
    act(() => {
        jest.runOnlyPendingTimers();
    });
    mounted.push(renderer);
    return renderer;
}

function badgeNames(renderer: TestRenderer.ReactTestRenderer) {
    return renderer.root.findByProps({testID: 'badge-list'}).props.names as any[];
}

function carouselProps(renderer: TestRenderer.ReactTestRenderer) {
    return renderer.root.findByProps({testID: 'carousel'}).props as any;
}

const mockUseRouter = useRouter as jest.Mock;

beforeEach(() => {
    jest.useFakeTimers();
    jest.resetAllMocks();
    mockUseRouter.mockReturnValue({push: jest.fn(), navigate: jest.fn(), back: jest.fn()});
});

afterEach(() => {
    for (const renderer of mounted.splice(0)) {
        act(() => renderer.unmount());
    }
    jest.useRealTimers();
});

describe('CityNewItem categories and navigation callbacks', () => {
    it('does not mutate a frozen categories array and displays a sorted copy', () => {
        const categories = Object.freeze([NewCategory.SANTA_FE, NewCategory.EVENTO, NewCategory.CULTURA]);
        const renderer = render(<CityNewItem item={newItem(categories as unknown as NewCategory[])} onClick={jest.fn()}/>);
        expect(badgeNames(renderer)).toEqual([NewCategory.CULTURA, NewCategory.EVENTO, NewCategory.SANTA_FE]);
        expect(categories).toEqual([NewCategory.SANTA_FE, NewCategory.EVENTO, NewCategory.CULTURA]);
        expect(badgeNames(renderer)).not.toBe(categories);
    });

    it('credits the municipality that published the news item', () => {
        const renderer = render(<CityNewItem item={newItem([NewCategory.CULTURA])} onClick={jest.fn()}/>);
        const texts = renderer.root.findAllByType(Text as any).map(node => node.props.children);
        expect(texts).toContain('home.news.source:Santa Fe');
    });

    it('navigates with the current router after a rerender', () => {
        const item = newItem([NewCategory.CULTURA]);
        const renderer = render(<CityNewItem item={item} onClick={jest.fn()}/>);
        const firstRouter = mockUseRouter.mock.results[0].value;
        const secondRouter = {push: jest.fn(), navigate: jest.fn(), back: jest.fn()};
        mockUseRouter.mockReturnValue(secondRouter);
        act(() => {
            renderer.update(<CityNewItem item={{...item}} onClick={jest.fn()}/>);
        });
        const eventView = carouselProps(renderer).renderItem(EVENT_B);
        act(() => {
            eventView.props.onNavigate(EVENT_B);
        });
        expect(secondRouter.push).toHaveBeenCalledWith({
            pathname: '/map',
            params: {itemId: 'event-b', filterTypes: JSON.stringify([MapDataType.CITY_EVENTS])},
        });
        expect(firstRouter.push).not.toHaveBeenCalled();
    });
});
