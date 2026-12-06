import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {NotificationBanner} from '@/app/(tabs)/home';
import {AppGlobalContext} from '@/utils/react';

jest.mock('react-native-paper', () => {
    const React = require('react');
    const {View} = jest.requireActual('react-native');
    const passthrough = (props: any) => React.createElement(View, props, props.children);
    return {
        useTheme: () => ({colors: new Proxy({}, {get: () => '#000000'})}),
        Button: passthrough,
        Divider: passthrough,
        Icon: passthrough,
        IconButton: passthrough,
        Portal: passthrough,
        Surface: passthrough,
        Text: passthrough,
    };
});

jest.mock('@/utils/react', () => ({
    AppGlobalContext: require('react').createContext({}),
    appWidth: {mobile_inside: 380},
    borderRadius: {NORMAL: 4, SMALL: 2, FULL: 999},
    components: {textWrap: {}, withAPI: (_api: any, view: any) => view},
    customColors: {withOpacity: () => '#000000'},
    fontFamily: {KANIT: 'Kanit', GREAT_VIBES: 'GreatVibes'},
    fontSize: {CUSTOM: (n: number) => n},
    fontWeight: {BOLD: '700', BOLDER: '900'},
    iconSize: {SMALL: 16, SMALL_EXTRA: 12, CUSTOM: (n: number) => n},
    routes: {LOGIN: '/login', MAP: '/map', ASSISTANT: '/assistant'},
    size: {FULL: '100%', CUSTOM: (n: number) => n},
    spacing: {SMALL: 4, SMALL_EXTRA: 6, NORMAL: 8, LONG: 16},
    useExtendedTheme: () => ({colors: new Proxy({}, {get: () => '#000000'})}),
}));

jest.mock('expo-router', () => ({
    useRouter: () => ({push: jest.fn(), replace: jest.fn()}),
    useFocusEffect: jest.fn(),
    usePathname: () => '/home',
}));

jest.mock('expo-linking', () => ({openURL: jest.fn()}));

jest.mock('expo-image', () => {
    const React = require('react');
    return {Image: (props: any) => React.createElement(jest.requireActual('react-native').View, props)};
});

jest.mock('@/i18n', () => ({
    __esModule: true,
    default: {t: (key: string) => key},
}));

jest.mock('@/utils/legal', () => ({openLegalPage: jest.fn(), getLegalPageUrl: jest.fn(() => 'https://site/x.html')}));

jest.mock('@/services/home-service', () => ({getUserZoneByLocation: jest.fn()}));
jest.mock('@/services/map-service', () => ({getNextOperationalDay: jest.fn()}));
jest.mock('@/services/auth-service', () => ({getLoggedInUser: jest.fn()}));
jest.mock('@/services/data-service', () => ({}));
jest.mock('@/components/home/CityNewViewer', () => () => null);
jest.mock('@/components/assistant/PhotoViewer', () => () => null);
jest.mock('@/components/home/AnnouncementViewer', () => () => null);
jest.mock('@/components/shared/GlobalWrapper', () => (props: any) => props.children);

function renderBanner(context: {pushGranted: boolean, pushChecked: boolean, togglePermissionVisibility: jest.Mock}) {
    let renderer!: TestRenderer.ReactTestRenderer;
    act(() => {
        renderer = TestRenderer.create(
            <AppGlobalContext.Provider value={context as any}>
                <NotificationBanner/>
            </AppGlobalContext.Provider>
        );
    });
    return renderer;
}

describe('NotificationBanner', () => {
    it('is hidden while the permission check is still running', () => {
        const renderer = renderBanner({pushGranted: false, pushChecked: false, togglePermissionVisibility: jest.fn()});
        expect(renderer.toJSON()).toBeNull();
        act(() => renderer.unmount());
    });

    it('is hidden when notifications are granted', () => {
        const renderer = renderBanner({pushGranted: true, pushChecked: true, togglePermissionVisibility: jest.fn()});
        expect(renderer.toJSON()).toBeNull();
        act(() => renderer.unmount());
    });

    it('shows the disabled message and enable button when not granted', () => {
        const renderer = renderBanner({pushGranted: false, pushChecked: true, togglePermissionVisibility: jest.fn()});
        expect(renderer.toJSON()).not.toBeNull();
        expect(renderer.root.findAllByProps({mode: 'text'}).length).toBeGreaterThan(0);
        act(() => renderer.unmount());
    });

    it('opens the permission dialog on enable press', () => {
        const toggle = jest.fn();
        const renderer = renderBanner({pushGranted: false, pushChecked: true, togglePermissionVisibility: toggle});
        const button = renderer.root.findByProps({mode: 'text'});
        act(() => button.props.onPress());
        expect(toggle).toHaveBeenCalledTimes(1);
        act(() => renderer.unmount());
    });
});
