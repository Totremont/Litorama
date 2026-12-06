import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import AnnouncementViewer from '@/components/home/AnnouncementViewer';
import AnnouncementItem from '@/components/home/AnnouncementItem';
import {findCityNewEvents, findPowerOutages} from '@/services/data-service';
import {getUserPosition} from '@/services/location-service';

jest.mock('react-native-appwrite', () => ({
    Query: new Proxy({}, {get: (_target, method) => (...args: unknown[]) => `${String(method)}:${args.join(',')}`}),
}));

jest.mock('react-native-paper', () => ({
    useTheme: () => ({colors: new Proxy({}, {get: () => '#000000'})}),
    Portal: () => null,
}));

jest.mock('@/utils/react', () => ({
    borderRadius: {NORMAL: 8},
    fontFamily: {KANIT: 'Kanit'},
    iconSize: {SMALL: 16},
    size: {CUSTOM: (n: number) => n},
    spacing: {SMALL: 4, NORMAL: 8},
}));

jest.mock('@/services/data-service', () => ({
    findCityNewEvents: jest.fn(),
    findPowerOutages: jest.fn(),
}));

jest.mock('@/services/location-service', () => ({getUserPosition: jest.fn()}));

jest.mock('@/services/map-service', () => ({
    convertUserLocation: (position: any) => ({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
    }),
}));

jest.mock('@/utils/announcements', () => ({
    sortCityEvents: (items: unknown[]) => items,
    sortPowerOutages: (items: unknown[]) => items,
}));

jest.mock('@/i18n', () => ({__esModule: true, default: {t: (key: string) => key}}));

jest.mock('@/components/shared/CustomChip', () => ({ColorMode: {TERTIARY: 0}, CustomChip: () => null}));
jest.mock('@/components/shared/RichHeader', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/CustomProgressBar', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/HorizontalView', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/EmptyResult', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/InformationAlert', () => ({InformationAlert: () => null}));
jest.mock('@/components/home/AnnouncementItem', () => ({__esModule: true, default: jest.fn(() => null)}));
jest.mock('@/components/shared/Carousel', () => {
    const React = require('react');
    return {
        __esModule: true,
        default: (props: any) => props.items.map((item: any) =>
            React.createElement(React.Fragment, {key: item.$id}, props.renderItem(item))),
    };
});

const OUTAGE = {$id: 'outage-1', polygon: [[[0, 0]]]};
const POSITION = {coords: {latitude: -31.6, longitude: -60.7}};
const HOME = {latitude: -31.6, longitude: -60.7};

const mockPosition = getUserPosition as jest.Mock;
const mockOutages = findPowerOutages as jest.Mock;
const mockEvents = findCityNewEvents as jest.Mock;
const mockItem = AnnouncementItem as unknown as jest.Mock;

type ViewerElement = Parameters<typeof TestRenderer.create>[0];

function noop() {}

function viewer(locationGranted: boolean, refreshToggle = false, onFinishRefreshing: () => void = noop) {
    return (
        <AnnouncementViewer
            locationGranted={locationGranted}
            refreshToggle={refreshToggle}
            onFinishRefreshing={onFinishRefreshing}
        />
    );
}

async function flush() {
    await act(async () => {
        await jest.runOnlyPendingTimersAsync();
    });
}

async function mount(element: ViewerElement) {
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
        renderer = TestRenderer.create(element);
    });
    await flush();
    return renderer;
}

async function update(renderer: TestRenderer.ReactTestRenderer, element: ViewerElement) {
    await act(async () => {
        renderer.update(element);
    });
    await flush();
}

function lastHome() {
    return mockItem.mock.calls[mockItem.mock.calls.length - 1][0].home;
}

describe('AnnouncementViewer user location', () => {
    beforeEach(() => {
        jest.resetAllMocks();
        jest.useFakeTimers();
        jest.spyOn(console, 'log').mockImplementation(noop);
        mockItem.mockReturnValue(null);
        mockOutages.mockResolvedValue([OUTAGE]);
        mockEvents.mockResolvedValue([]);
        mockPosition.mockResolvedValue(POSITION);
    });

    afterEach(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
    });

    it('provides the distance origin once the pending permission is granted', async () => {
        const renderer = await mount(viewer(false));
        expect(mockPosition).not.toHaveBeenCalled();
        expect(lastHome()).toBeUndefined();

        await update(renderer, viewer(true));

        expect(lastHome()).toEqual(HOME);
        act(() => renderer.unmount());
    });

    it('drops the distance origin when the permission is revoked', async () => {
        const renderer = await mount(viewer(true));
        expect(lastHome()).toEqual(HOME);

        await update(renderer, viewer(false));

        expect(lastHome()).toBeUndefined();
        act(() => renderer.unmount());
    });

    it('does not reload announcements when the permission changes', async () => {
        const renderer = await mount(viewer(false));
        const loads = mockOutages.mock.calls.length;

        await update(renderer, viewer(true));

        expect(mockOutages).toHaveBeenCalledTimes(loads);
        act(() => renderer.unmount());
    });

    it('asks for the position again when the home is refreshed', async () => {
        const renderer = await mount(viewer(true));
        expect(mockPosition).toHaveBeenCalledTimes(1);

        await update(renderer, viewer(true, true));

        expect(mockPosition).toHaveBeenCalledTimes(2);
        act(() => renderer.unmount());
    });

    it('loads announcements without waiting for the position', async () => {
        mockPosition.mockReturnValue(new Promise(noop));
        const onFinishRefreshing = jest.fn();
        const renderer = await mount(viewer(true, false, onFinishRefreshing));

        expect(mockItem).toHaveBeenCalled();
        expect(lastHome()).toBeUndefined();
        expect(onFinishRefreshing).toHaveBeenCalledTimes(1);
        act(() => renderer.unmount());
    });

    it('keeps announcements visible when the position is unavailable', async () => {
        mockPosition.mockRejectedValue(new Error('unavailable'));
        const renderer = await mount(viewer(true));

        expect(mockItem).toHaveBeenCalled();
        expect(lastHome()).toBeUndefined();
        act(() => renderer.unmount());
    });

    it('ignores a position resolved by a superseded request', async () => {
        let resolveStale!: (position: unknown) => void;
        mockPosition.mockReturnValueOnce(new Promise(resolve => {
            resolveStale = resolve;
        }));
        const renderer = await mount(viewer(true));
        mockPosition.mockResolvedValue({coords: {latitude: 1, longitude: 2}});

        await update(renderer, viewer(true, true));
        await act(async () => {
            resolveStale(POSITION);
        });
        await flush();

        expect(lastHome()).toEqual({latitude: 1, longitude: 2});
        act(() => renderer.unmount());
    });
});
