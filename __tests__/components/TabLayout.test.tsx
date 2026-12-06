import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {Platform, View} from 'react-native';
import TabLayout from '@/app/(tabs)/_layout';
import {AppGlobalContext} from '@/utils/react';
import {closeCurrentSession, createUserData, getLoggedInUser} from '@/services/auth-service';
import {closeAccountSessions} from '@/services/account-removal-service';
import {AccountPendingRemovalError, UserDataCreationError} from '@/utils/exceptions/exceptions';

jest.mock('expo-router', () => {
    const React = require('react');
    const {View} = jest.requireActual('react-native');
    const Tabs = (props: any) => React.createElement(
        View,
        {testID: 'tabs-container', screenListeners: props.screenListeners},
        props.tabBar({
            state: {},
            navigation: {},
            descriptors: {},
            insets: {bottom: 0, top: 0, left: 0, right: 0},
        }),
        props.children,
    );
    Tabs.Screen = () => null;
    return {
        Redirect: () => null,
        Tabs,
    };
});

jest.mock('expo-router/tabs', () => ({
    BottomTabBar: () => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').View, {testID: 'bottom-tab-bar'});
    },
}));

jest.mock('react-native-paper', () => {
    const React = require('react');
    const {View} = jest.requireActual('react-native');
    return {
        useTheme: () => ({colors: new Proxy({}, {get: () => '#000000'})}),
        ActivityIndicator: (props: any) => React.createElement(View, props),
        Icon: () => null,
    };
});

jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({top: 0, bottom: 0, left: 0, right: 0}),
}));

jest.mock('@/i18n', () => ({
    __esModule: true,
    default: {t: (key: string) => key},
}));

jest.mock('@/utils/react', () => {
    const React = require('react');
    return {
        AppGlobalContext: React.createContext({assistantProcessing: false, setAuthenticationState: jest.fn()}),
        borderRadius: {NORMAL: 8},
        customColors: {withOpacity: () => 'rgba(0,0,0,0.2)'},
        fontFamily: {KANIT: 'Kanit'},
        fontSize: {NORMAL: 14},
        iconSize: {SMALL: 16},
        routes: {LOGIN: '/login'},
        size: {CUSTOM: (n: number) => n},
        spacing: {NORMAL: 8, SMALL_EXTRA: 2},
    };
});

jest.mock('@/services/auth-service', () => ({
    closeCurrentSession: jest.fn(),
    getLoggedInUser: jest.fn(),
    createUserData: jest.fn(),
}));

jest.mock('@/services/account-removal-service', () => ({
    closeAccountSessions: jest.fn(),
}));

jest.mock('@/components/shared/AppBar', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/errors/AppErrorView', () => ({__esModule: true, default: () => null}));

const mockGetLoggedInUser = getLoggedInUser as jest.Mock;
const mockCreateUserData = createUserData as jest.Mock;
const mockCloseAccountSessions = closeAccountSessions as jest.Mock;
const mockCloseCurrentSession = closeCurrentSession as jest.Mock;
const mockSetAuthenticationState = jest.fn();
const mockSetLoginNotice = jest.fn();

let tree: TestRenderer.ReactTestRenderer | null = null;

async function renderLayout(assistantProcessing: boolean) {
    await act(async () => {
        tree = TestRenderer.create(
            <AppGlobalContext.Provider
                value={{
                    assistantProcessing,
                    setAssistantProcessing: jest.fn(),
                    setAuthenticationState: mockSetAuthenticationState,
                    setLoginNotice: mockSetLoginNotice,
                } as any}
            >
                <TabLayout/>
            </AppGlobalContext.Provider>,
        );
    });
    await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 10));
    });
    return tree!;
}

function tabBarWrapper(renderer: TestRenderer.ReactTestRenderer) {
    const bar = renderer.root.findByProps({testID: 'bottom-tab-bar'});
    let wrapper = bar.parent;
    while (wrapper && typeof wrapper.type !== 'string') {
        wrapper = wrapper.parent;
    }
    return wrapper!;
}

beforeEach(() => {
    jest.resetAllMocks();
    mockGetLoggedInUser.mockResolvedValue({id: 'user-1'});
    mockCreateUserData.mockResolvedValue(undefined);
    mockCloseAccountSessions.mockResolvedValue(true);
});

afterEach(() => {
    act(() => tree?.unmount());
    tree = null;
});

describe('TabLayout - assistant processing lock', () => {
    it('disables pointer and accessibility interaction on the tab bar while processing', async () => {
        const renderer = await renderLayout(true);
        const wrapper = tabBarWrapper(renderer);
        expect(wrapper.props.pointerEvents).toBe('none');
        expect(wrapper.props.accessibilityElementsHidden).toBe(true);
        expect(wrapper.props.importantForAccessibility).toBe('no-hide-descendants');
        const container = renderer.root.findByProps({testID: 'tabs-container'});
        expect(container.props.pointerEvents).toBeUndefined();
    });

    it('keeps the tab bar interactive when not processing', async () => {
        const renderer = await renderLayout(false);
        const wrapper = tabBarWrapper(renderer);
        expect(wrapper.props.pointerEvents).toBe('auto');
        expect(wrapper.props.accessibilityElementsHidden).toBe(false);
        expect(wrapper.props.importantForAccessibility).toBe('auto');
    });

    it('prevents tab press navigation while processing and allows it when idle', async () => {
        let renderer = await renderLayout(true);
        let listeners = renderer.root.findByProps({testID: 'tabs-container'}).props.screenListeners;
        const busyEvent = {preventDefault: jest.fn()};
        act(() => {
            listeners.tabPress(busyEvent);
        });
        expect(busyEvent.preventDefault).toHaveBeenCalledTimes(1);
        act(() => tree!.unmount());
        tree = null;

        renderer = await renderLayout(false);
        listeners = renderer.root.findByProps({testID: 'tabs-container'}).props.screenListeners;
        const idleEvent = {preventDefault: jest.fn()};
        act(() => {
            listeners.tabPress(idleEvent);
        });
        expect(idleEvent.preventDefault).not.toHaveBeenCalled();
    });

    it('verifies user data before rendering tabs', async () => {
        const renderer = await renderLayout(false);
        expect(mockCreateUserData).toHaveBeenCalledWith({id: 'user-1'});
        expect(renderer.root.findByProps({testID: 'tabs-container'})).toBeDefined();
    });

    it('redirects to login with a pending notice and closes sessions when the account is marked', async () => {
        mockCreateUserData.mockRejectedValue(new AccountPendingRemovalError());
        const renderer = await renderLayout(false);
        expect(mockSetLoginNotice).toHaveBeenCalledWith('removalPending');
        expect(mockCloseAccountSessions).toHaveBeenCalled();
        expect(mockSetAuthenticationState).toHaveBeenCalledWith('unauthenticated');
        expect(renderer.root.findAllByProps({testID: 'tabs-container'}).length).toBe(0);
    });

    it('releases a known anonymous pending account silently without the pending notice', async () => {
        mockGetLoggedInUser.mockResolvedValue({id: 'anon-1', isAnonymous: true});
        mockCreateUserData.mockRejectedValue(new AccountPendingRemovalError());
        const renderer = await renderLayout(false);
        expect(mockSetLoginNotice).toHaveBeenCalledWith(null);
        expect(mockSetLoginNotice).not.toHaveBeenCalledWith('removalPending');
        expect(mockCloseAccountSessions).toHaveBeenCalled();
        expect(mockSetAuthenticationState).toHaveBeenCalledWith('unauthenticated');
        expect(renderer.root.findAllByProps({testID: 'tabs-container'}).length).toBe(0);
    });

    it('closes the session and redirects to login with a notice when user data cannot be created', async () => {
        mockCreateUserData.mockRejectedValue(new UserDataCreationError());
        const renderer = await renderLayout(false);
        expect(mockCloseCurrentSession).toHaveBeenCalled();
        expect(mockSetLoginNotice).toHaveBeenCalledWith('userDataError');
        expect(mockSetAuthenticationState).toHaveBeenCalledWith('unauthenticated');
        expect(renderer.root.findAllByProps({testID: 'tabs-container'}).length).toBe(0);
    });

    it('still redirects with the notice when closing the session fails', async () => {
        mockCreateUserData.mockRejectedValue(new UserDataCreationError());
        mockCloseCurrentSession.mockRejectedValue(new Error('logout failed'));
        const renderer = await renderLayout(false);
        expect(mockSetLoginNotice).toHaveBeenCalledWith('userDataError');
        expect(mockSetAuthenticationState).toHaveBeenCalledWith('unauthenticated');
        expect(renderer.root.findAllByProps({testID: 'tabs-container'}).length).toBe(0);
    });

    it('keeps the generic error retry for non-removal failures', async () => {
        mockGetLoggedInUser.mockRejectedValue(new Error('network down'));
        const renderer = await renderLayout(false);
        expect(mockSetLoginNotice).not.toHaveBeenCalled();
        expect(renderer.root.findAllByProps({testID: 'tabs-container'}).length).toBe(0);
    });

    it('passes a boolean inert attribute on web instead of an empty string', async () => {
        const platform = jest.replaceProperty(Platform, 'OS', 'web');
        try {
            let renderer = await renderLayout(true);
            expect(tabBarWrapper(renderer).props.inert).toBe(true);
            act(() => tree!.unmount());
            tree = null;

            renderer = await renderLayout(false);
            expect(tabBarWrapper(renderer).props.inert).toBe(false);
        } finally {
            platform.restore();
        }
    });
});
