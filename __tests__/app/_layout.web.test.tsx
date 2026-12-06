/**
 * @jest-environment jsdom
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import RootLayout from '@/app/_layout';
import {AppTheme} from '@/utils/types/shared-types';
import asyncStorage from '@react-native-async-storage/async-storage';
import {useFonts} from 'expo-font';
import {SplashScreen} from 'expo-router';

const mockOs = {value: 'web' as string};
const mockColorScheme = {value: 'dark' as string | null};
const mockPathname = {value: '/login' as string};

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
    Stack.Screen = function StackScreen() {
        return null;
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
        usePathname: () => mockPathname.value,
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

jest.mock('expo-status-bar', () => ({
    __esModule: true,
    StatusBar: () => null,
}));

jest.mock('expo-navigation-bar', () => ({
    __esModule: true,
    NavigationBar: () => null,
}));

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
    const registry = {context: undefined as any};
    return {
        __esModule: true,
        __registry: registry,
        default: function MockNotificationHandler() {
            registry.context = React.useContext(AppGlobalContext);
            return null;
        },
    };
});

jest.mock('@/components/shared/PermissionHandler', () => {
    const React = require('react');
    return {
        __esModule: true,
        default: React.forwardRef(function MockPermissionHandler() {
            return null;
        }),
    };
});

const paperReg = (jest.requireMock('react-native-paper') as any).__registry;
const notifRegistry = (jest.requireMock('@/components/shared/NotificationHandler') as any).__registry;
const mockGetItem = asyncStorage.getItem as jest.Mock;
const mockUseFonts = useFonts as jest.Mock;
const mockHideAsync = SplashScreen.hideAsync as jest.Mock;

const LIGHT_APPBAR = 'rgb(227, 234, 231)';
const DARK_APPBAR = 'rgb(43, 50, 48)';

function seedOsMetas() {
    document.head.innerHTML =
        '<meta name="theme-color" media="(prefers-color-scheme: light)" content="#e3eae7">' +
        '<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#2b3230">';
}

function themeColorMetas() {
    return Array.from(document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'));
}

async function renderLayout() {
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
        renderer = TestRenderer.create(<RootLayout/>);
    });
    return renderer;
}

beforeEach(() => {
    jest.clearAllMocks();
    paperReg.paperThemes.length = 0;
    notifRegistry.context = undefined;
    mockOs.value = 'web';
    mockColorScheme.value = 'dark';
    mockPathname.value = '/login';
    mockGetItem.mockResolvedValue('0');
    mockUseFonts.mockReturnValue([true, null]);
    document.head.innerHTML = '';
    document.documentElement.removeAttribute('style');
    document.body.removeAttribute('style');
});

describe('app/_layout web theme-color metas', () => {
    it('collapses the OS-media metas to one active app-theme meta', async () => {
        seedOsMetas();
        const renderer = await renderLayout();

        const metas = themeColorMetas();
        expect(metas).toHaveLength(2);
        expect(metas[0].content).toBe(LIGHT_APPBAR);
        expect(metas[0].getAttribute('media')).toBeNull();
        expect(metas[1].content).toBe(LIGHT_APPBAR);
        expect(metas[1].getAttribute('media')).toBe('not all');
        expect(document.documentElement.style.colorScheme).toBe('light');
        act(() => renderer.unmount());
    });

    it('updates the active meta and colorScheme when the app theme becomes dark', async () => {
        seedOsMetas();
        const renderer = await renderLayout();

        act(() => {
            notifRegistry.context.setTheme(AppTheme.DARK);
        });

        const metas = themeColorMetas();
        expect(metas[0].content).toBe(DARK_APPBAR);
        expect(metas[0].getAttribute('media')).toBeNull();
        expect(metas[1].content).toBe(DARK_APPBAR);
        expect(metas[1].getAttribute('media')).toBe('not all');
        expect(document.documentElement.style.colorScheme).toBe('dark');
        act(() => renderer.unmount());
    });

    it('creates a single unqualified meta when none exist', async () => {
        const renderer = await renderLayout();

        const metas = themeColorMetas();
        expect(metas).toHaveLength(1);
        expect(metas[0].content).toBe(LIGHT_APPBAR);
        expect(metas[0].getAttribute('media')).toBeNull();
        act(() => renderer.unmount());
    });
});

describe('app/_layout web document title', () => {
    function renderedTitle(renderer: TestRenderer.ReactTestRenderer) {
        const head = renderer.root.findByProps({testID: 'head'});
        const title = head.findByType('title' as any);
        return title.children.join('');
    }

    it.each([
        ['/', 'app.pageTitles.login'],
        ['/login', 'app.pageTitles.login'],
        ['/home', 'app.pageTitles.home'],
        ['/map', 'app.pageTitles.map'],
        ['/assistant', 'app.pageTitles.assistant'],
        ['/_sitemap', 'app.pageTitles.sitemap'],
        ['/unknown-route', 'app.pageTitles.notFound'],
    ])('emits "%s - shared.appName" for %s', async (path, key) => {
        mockPathname.value = path;
        const renderer = await renderLayout();
        expect(renderedTitle(renderer)).toBe(`${key} - shared.appName`);
        act(() => renderer.unmount());
    });

    it('updates the title when the pathname changes', async () => {
        mockPathname.value = '/home';
        const renderer = await renderLayout();
        expect(renderedTitle(renderer)).toBe('app.pageTitles.home - shared.appName');
        mockPathname.value = '/map';
        await act(async () => {
            renderer.update(<RootLayout/>);
        });
        expect(renderedTitle(renderer)).toBe('app.pageTitles.map - shared.appName');
        act(() => renderer.unmount());
    });

    it('still emits the title while fonts are loading', async () => {
        mockPathname.value = '/assistant';
        mockUseFonts.mockReturnValue([false, null]);
        let renderer!: TestRenderer.ReactTestRenderer;
        await act(async () => {
            renderer = TestRenderer.create(<RootLayout/>);
        });
        expect(renderedTitle(renderer)).toBe('app.pageTitles.assistant - shared.appName');
        act(() => renderer.unmount());
    });
});

describe('app/_layout fonts', () => {
    it('registers the material-community icon font with the bundled fonts on web', async () => {
        const renderer = await renderLayout();
        const fontMap = mockUseFonts.mock.calls[0][0];
        expect(Object.keys(fontMap)).toEqual(expect.arrayContaining([
            'Great-Vibes', 'AlexBrush-Regular', 'Kanit-Regular', 'material-community',
        ]));
        expect(fontMap['material-community']).toBeTruthy();
        act(() => renderer.unmount());
    });

    it('renders only the head title and keeps the splash until fonts finish loading', async () => {
        mockUseFonts.mockReturnValue([false, null]);
        let renderer!: TestRenderer.ReactTestRenderer;
        await act(async () => {
            renderer = TestRenderer.create(<RootLayout/>);
        });
        expect(renderer.root.findAllByProps({testID: 'paper-provider'})).toHaveLength(0);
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
