import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import RootLayout from '@/app/_layout';
import {AppTheme, PermissionType} from '@/utils/types/shared-types';
import asyncStorage from '@react-native-async-storage/async-storage';
import {useFonts} from 'expo-font';
import {SplashScreen} from 'expo-router';

const mockOs = {value: 'android' as string};
const mockColorScheme = {value: 'dark' as string | null};

jest.mock('react-native', () => {
    const actual = jest.requireActual('react-native');
    const Platform = Object.create(actual.Platform);
    Object.defineProperty(Platform, 'OS', {get: () => mockOs.value});
    const mocked = Object.create(actual);
    Object.defineProperty(mocked, 'Platform', {value: Platform, configurable: true});
    Object.defineProperty(mocked, 'useColorScheme', {
        value: () => mockColorScheme.value,
        configurable: true,
    });
    return mocked;
});

jest.mock('expo-router', () => {
    const React = require('react');
    const {View} = jest.requireActual('react-native');
    const Stack = (props: any) => React.createElement(View, {testID: 'stack'}, props.children);
    Stack.Screen = function StackScreen(props: any) {
        return React.createElement(View, {testID: `screen-${props.name}`});
    };
    Stack.Protected = function StackProtected(props: any) {
        return props.guard ? React.createElement(React.Fragment, null, props.children) : null;
    };
    return {
        Stack,
        ThemeProvider: (props: any) => React.createElement(View, {testID: 'navigation-theme', value: props.value}, props.children),
        DefaultTheme: {dark: false, colors: {background: 'nav-light', card: 'nav-light-card'}},
        DarkTheme: {dark: true, colors: {background: 'nav-dark', card: 'nav-dark-card'}},
        SplashScreen: {
            preventAutoHideAsync: jest.fn(),
            hideAsync: jest.fn().mockResolvedValue(undefined),
        },
        useRouter: () => ({replace: jest.fn(), dismissTo: jest.fn(), push: jest.fn()}),
        usePathname: () => '/login',
    };
});

jest.mock('expo-router/head', () => {
    const React = require('react');
    const {View} = jest.requireActual('react-native');
    return {
        __esModule: true,
        default: (props: any) => React.createElement(View, {testID: 'head'}, props.children),
    };
});

jest.mock('expo-font', () => ({
    useFonts: jest.fn(() => [true, null]),
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn().mockResolvedValue('0'),
        setItem: jest.fn().mockResolvedValue(undefined),
    },
}));

jest.mock('react-native-paper', () => {
    const React = require('react');
    const {View} = jest.requireActual('react-native');
    const registry = {paperThemes: [] as any[]};
    return {
        __registry: registry,
        MD3LightTheme: {colors: {}},
        useTheme: () => ({colors: {}}),
        PaperProvider: (props: any) => {
            registry.paperThemes.push(props.theme);
            return React.createElement(View, {testID: 'paper-provider'}, props.children);
        },
    };
});

jest.mock('expo-status-bar', () => {
    const registry = {statusBarProps: [] as any[]};
    return {
        __esModule: true,
        __registry: registry,
        StatusBar: (props: any) => {
            registry.statusBarProps.push(props);
            return null;
        },
    };
});

jest.mock('expo-navigation-bar', () => {
    const registry = {navigationBarProps: [] as any[]};
    return {
        __esModule: true,
        __registry: registry,
        NavigationBar: (props: any) => {
            registry.navigationBarProps.push(props);
            return null;
        },
    };
});

jest.mock('@/appwrite-client', () => ({
    account: {get: jest.fn(), deleteSession: jest.fn()},
}));

jest.mock('@/i18n', () => ({
    __esModule: true,
    default: {t: (key: string) => key},
}));

jest.mock('@/components/errors/AppErrorView', () => ({__esModule: true, default: () => null}));

jest.mock('@/components/shared/NotificationHandler', () => {
    const React = require('react');
    const {AppGlobalContext} = jest.requireActual('@/utils/react');
    const registry = {context: undefined as any, props: undefined as any};
    return {
        __esModule: true,
        __registry: registry,
        default: function MockNotificationHandler(props: any) {
            registry.context = React.useContext(AppGlobalContext);
            registry.props = props;
            return null;
        },
    };
});

jest.mock('@/components/shared/PermissionHandler', () => {
    const React = require('react');
    const registry = {props: undefined as any};
    return {
        __esModule: true,
        __registry: registry,
        default: React.forwardRef(function MockPermissionHandler(props: any, ref: any) {
            registry.props = props;
            React.useImperativeHandle(ref, () => ({
                requestPermission: jest.fn().mockResolvedValue(false),
            }), []);
            return null;
        }),
    };
});

const statusRegistry = (jest.requireMock('expo-status-bar') as any).__registry;
const navRegistry = (jest.requireMock('expo-navigation-bar') as any).__registry;
const paperReg = (jest.requireMock('react-native-paper') as any).__registry;
const notifRegistry = (jest.requireMock('@/components/shared/NotificationHandler') as any).__registry;
const permissionReg = (jest.requireMock('@/components/shared/PermissionHandler') as any).__registry;
const mockGetItem = asyncStorage.getItem as jest.Mock;
const mockUseFonts = useFonts as jest.Mock;
const mockHideAsync = SplashScreen.hideAsync as jest.Mock;

async function renderLayout() {
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
        renderer = TestRenderer.create(<RootLayout/>);
    });
    return renderer;
}

beforeEach(() => {
    jest.clearAllMocks();
    statusRegistry.statusBarProps.length = 0;
    navRegistry.navigationBarProps.length = 0;
    paperReg.paperThemes.length = 0;
    notifRegistry.context = undefined;
    mockOs.value = 'android';
    mockColorScheme.value = 'dark';
    mockGetItem.mockResolvedValue('0');
    mockUseFonts.mockReturnValue([true, null]);
});

describe('app/_layout system bars', () => {
    it('applies dark bar content for the stored light theme over a dark OS', async () => {
        const renderer = await renderLayout();
        expect(mockGetItem).toHaveBeenCalledWith('huella_eco_theme');
        expect(paperReg.paperThemes.at(-1).dark).toBe(false);
        expect(statusRegistry.statusBarProps.at(-1).style).toBe('dark');
        expect(navRegistry.navigationBarProps.at(-1).style).toBe('dark');
        act(() => renderer.unmount());
    });

    it('switches both bars to light content when the app theme becomes dark', async () => {
        const renderer = await renderLayout();
        expect(statusRegistry.statusBarProps.at(-1).style).toBe('dark');
        act(() => {
            notifRegistry.context.setTheme(AppTheme.DARK);
        });
        expect(paperReg.paperThemes.at(-1).dark).toBe(true);
        expect(statusRegistry.statusBarProps.at(-1).style).toBe('light');
        expect(navRegistry.navigationBarProps.at(-1).style).toBe('light');
        act(() => renderer.unmount());
    });

    it('gives the navigators the app background in both themes', async () => {
        const {LIGHT, DARK} = jest.requireActual('@/utils/theming/themes');
        const renderer = await renderLayout();
        const navigationTheme = () => renderer.root.findByProps({testID: 'navigation-theme'}).props.value;
        expect(navigationTheme().dark).toBe(false);
        expect(navigationTheme().colors).toEqual({background: LIGHT.colors.background, card: 'nav-light-card'});
        act(() => {
            notifRegistry.context.setTheme(AppTheme.DARK);
        });
        expect(navigationTheme().dark).toBe(true);
        expect(navigationTheme().colors).toEqual({background: DARK.colors.background, card: 'nav-dark-card'});
        act(() => renderer.unmount());
    });

    it.each(['ios', 'web'])('renders StatusBar but no NavigationBar on %s', async (os) => {
        mockOs.value = os;
        const renderer = await renderLayout();
        expect(statusRegistry.statusBarProps.length).toBeGreaterThanOrEqual(1);
        expect(statusRegistry.statusBarProps.at(-1).style).toBe('dark');
        expect(navRegistry.navigationBarProps).toHaveLength(0);
        act(() => renderer.unmount());
    });

    it('renders no Head on native platforms', async () => {
        const renderer = await renderLayout();
        expect(renderer.root.findAllByProps({testID: 'head'})).toHaveLength(0);
        act(() => renderer.unmount());
    });

    it('shares the location permission reported by the handler', async () => {
        const renderer = await renderLayout();
        expect(notifRegistry.context.locationGranted).toBe(false);
        await act(async () => {
            permissionReg.props.onLocationPermissionChanged(true);
        });
        expect(notifRegistry.context.locationGranted).toBe(true);
        act(() => renderer.unmount());
    });

    it('keeps the granted flag when a notifications request reports busy', async () => {
        const renderer = await renderLayout();
        await act(async () => {
            permissionReg.props.onPushPermissionChanged(true);
        });
        expect(notifRegistry.props.pushGranted).toBe(true);

        let result: boolean | undefined;
        await act(async () => {
            result = await notifRegistry.context.requestPermission(PermissionType.NOTIFICATIONS);
        });
        expect(result).toBe(false);
        expect(notifRegistry.props.pushGranted).toBe(true);
        act(() => renderer.unmount());
    });

    it('marks push unchecked on a pending report while keeping the granted flag', async () => {
        const renderer = await renderLayout();
        await act(async () => {
            permissionReg.props.onPushPermissionChanged(true);
        });
        expect(notifRegistry.context.pushChecked).toBe(true);

        await act(async () => {
            permissionReg.props.onPushPermissionChanged(null);
        });
        expect(notifRegistry.context.pushChecked).toBe(false);
        expect(notifRegistry.props.pushGranted).toBe(true);
        act(() => renderer.unmount());
    });

    it('removes authentication screens from the stack after login', async () => {
        const renderer = await renderLayout();
        expect(renderer.root.findAllByProps({testID: 'screen-index'}).length).toBeGreaterThan(0);
        expect(renderer.root.findAllByProps({testID: 'screen-login'}).length).toBeGreaterThan(0);
        expect(renderer.root.findAllByProps({testID: 'screen-(tabs)'}).length).toBeGreaterThan(0);
        expect(renderer.root.findAllByProps({testID: 'screen-+not-found'}).length).toBeGreaterThan(0);
        act(() => {
            notifRegistry.context.setAuthenticationState('authenticated');
        });
        expect(renderer.root.findAllByProps({testID: 'screen-+not-found'}).length).toBeGreaterThan(0);
        expect(renderer.root.findAllByProps({testID: 'screen-index'})).toHaveLength(0);
        expect(renderer.root.findAllByProps({testID: 'screen-login'})).toHaveLength(0);
        expect(renderer.root.findAllByProps({testID: 'screen-(tabs)'}).length).toBeGreaterThan(0);
        act(() => renderer.unmount());
    });
});

describe('app/_layout fonts', () => {
    it('registers the material-community icon font with the bundled fonts', async () => {
        const renderer = await renderLayout();
        const fontMap = mockUseFonts.mock.calls[0][0];
        expect(Object.keys(fontMap)).toEqual(expect.arrayContaining([
            'Great-Vibes', 'AlexBrush-Regular', 'Kanit-Regular', 'material-community',
        ]));
        expect(fontMap['material-community']).toBeTruthy();
        act(() => renderer.unmount());
    });

    it('renders nothing and keeps the splash until fonts finish loading', async () => {
        mockUseFonts.mockReturnValue([false, null]);
        let renderer!: TestRenderer.ReactTestRenderer;
        await act(async () => {
            renderer = TestRenderer.create(<RootLayout/>);
        });
        expect(renderer.toJSON()).toBeNull();
        expect(mockHideAsync).not.toHaveBeenCalled();

        mockUseFonts.mockReturnValue([true, null]);
        await act(async () => {
            renderer.update(<RootLayout/>);
        });
        expect(renderer.root.findAllByProps({testID: 'paper-provider'}).length).toBeGreaterThan(0);
        expect(mockHideAsync).toHaveBeenCalled();
        act(() => renderer.unmount());
    });
});
