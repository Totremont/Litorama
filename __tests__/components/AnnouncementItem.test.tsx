import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {Text} from 'react-native';
import AnnouncementItem from '@/components/home/AnnouncementItem';
import {City} from '@/utils/types/shared-types';
import {getDistanceFromPointToZone} from '@/services/map-service';
import {formatDistance} from '@/utils/distance';

jest.mock('@/app/(tabs)/map', () => ({}));

jest.mock('react-native-paper', () => {
    const React = require('react');
    const {Pressable, View} = jest.requireActual('react-native');
    const passthrough = (props: any) => React.createElement(View, props, props.children);
    const IconButton = (props: any) =>
        React.createElement(Pressable, {testID: `icon-${props.icon}`, onPress: props.onPress});
    return {
        useTheme: () => ({colors: new Proxy({}, {get: () => '#000000'})}),
        Icon: passthrough,
        IconButton,
    };
});

jest.mock('expo-router', () => ({useRouter: () => ({push: jest.fn()})}));

jest.mock('@/utils/react', () => ({
    borderRadius: {NORMAL: 8, FULL: 999},
    customColors: new Proxy({withOpacity: () => 'rgba(0,0,0,0.5)'} as any, {get: (t: any, k: string | symbol) => t[k] ?? '#000000'}),
    fontFamily: {KANIT: 'Kanit'},
    iconSize: {SMALL: 16, SMALL_EXTRA: 12},
    routes: {MAP: '/map'},
    size: {FULL: '100%', CUSTOM: (n: number) => n},
    spacing: {SMALL: 4, SMALL_EXTRA: 2, NORMAL: 8, LONG: 16, CUSTOM: (n: number) => n},
}));

jest.mock('@/utils/times', () => ({
    formatDateTime: () => 'date-time',
    getHoursDiffFrom: () => 0,
}));

jest.mock('@/utils/distance', () => ({formatDistance: jest.fn((d: number) => `dist:${d}`)}));

jest.mock('@/services/map-service', () => ({
    getClosestEventLocation: jest.fn(() => undefined),
    getDistanceFromPointToZone: jest.fn(() => null),
    pointInsideZone: jest.fn(() => false),
}));

jest.mock('@/services/home-service', () => ({getAnnouncementStatus: () => null}));

jest.mock('@/i18n', () => ({
    __esModule: true,
    default: {t: (key: string, opts?: any) => (opts?.count != null ? `${key}:${opts.count}` : key)},
}));

jest.mock('@/components/shared/HorizontalView', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').View, props, props.children);
    },
}));

jest.mock('@/components/shared/CustomText', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').Text, null, props.children);
    },
}));

jest.mock('@/components/shared/HighText', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').Text, null, props.text);
    },
}));

jest.mock('@/components/shared/EmptyView', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/CustomDivider', () => ({__esModule: true, default: () => null}));

const POINT = {latitude: -31.6, longitude: -60.7};
const HOME = {latitude: -31.5, longitude: -60.6};

const OUTAGE = {
    $id: 'outage-1',
    name: 'Outage A',
    city: City.SANTA_FE,
    reason: 'Mantenimiento',
    polygon: [[POINT, POINT, POINT]],
    addresses: ['Calle 1', 'Calle 2'],
    startDate: Date.now() - 3600000,
    endDate: Date.now() + 86400000,
} as any;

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
    jest.resetAllMocks();
    (formatDistance as jest.Mock).mockImplementation((d: number) => `dist:${d}`);
});

afterEach(() => {
    for (const renderer of mounted.splice(0)) {
        act(() => renderer.unmount());
    }
});

describe('AnnouncementItem outage distance section', () => {
    it('updates the displayed distance when home and the measured zone distance change', () => {
        (getDistanceFromPointToZone as jest.Mock).mockReturnValue(2);
        const renderer = render(<AnnouncementItem item={OUTAGE} home={HOME}/>);
        expect(textContents(renderer)).toContain('dist:2');
        (getDistanceFromPointToZone as jest.Mock).mockReturnValue(4);
        act(() => {
            renderer.update(<AnnouncementItem item={OUTAGE} home={{latitude: -31.4, longitude: -60.5}}/>);
        });
        expect(textContents(renderer)).toContain('dist:4');
        expect(textContents(renderer)).not.toContain('dist:2');
    });

    it('shows your-location when the home point is inside the zone', () => {
        (getDistanceFromPointToZone as jest.Mock).mockReturnValue(0);
        const renderer = render(<AnnouncementItem item={OUTAGE} home={HOME}/>);
        expect(textContents(renderer)).toContain('home.announcements.affectsYourLocation');
    });

    it('shows the missing-location label when a zone exists but home is removed', () => {
        (getDistanceFromPointToZone as jest.Mock).mockReturnValue(2);
        const renderer = render(<AnnouncementItem item={OUTAGE} home={HOME}/>);
        expect(textContents(renderer)).toContain('dist:2');
        act(() => {
            renderer.update(<AnnouncementItem item={OUTAGE} home={undefined}/>);
        });
        expect(textContents(renderer)).toContain('home.announcements.locationUnavailable');
        expect(textContents(renderer)).not.toContain('home.announcements.undeterminedZone');
        expect(textContents(renderer)).not.toContain('dist:2');
    });

    it('shows the undetermined zone label when the outage has no zone', () => {
        const renderer = render(<AnnouncementItem item={{...OUTAGE, polygon: null}} home={HOME}/>);
        expect(textContents(renderer)).toContain('home.announcements.undeterminedZone');
        expect(textContents(renderer)).not.toContain('home.announcements.locationUnavailable');
    });
});

describe('AnnouncementItem source', () => {
    it('credits the energy company on power outages', () => {
        const renderer = render(<AnnouncementItem item={OUTAGE} home={HOME}/>);
        expect(textContents(renderer)).toContain('home.announcements.outageSource');
    });

    it('does not show the outage source on city events', () => {
        const event = {
            $id: 'event-1',
            title: 'Event A',
            summary: 'Summary',
            addresses: [],
            locations: [],
            cityNew: {city: City.SANTA_FE, link: 'https://x'},
        } as any;
        const renderer = render(<AnnouncementItem item={event} home={HOME}/>);
        expect(textContents(renderer)).not.toContain('home.announcements.outageSource');
    });
});
