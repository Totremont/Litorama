/**
 * @jest-environment jsdom
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import PermissionHandler, {PermissionAPI} from '@/components/shared/PermissionHandler.web';
import {getCurrentUserPosition} from '@/services/location-service';
import {getLoggedInUser} from '@/services/auth-service';
import {findUserData, updateUserLocation} from '@/services/data-service';
import {getPushAvailability, requestWebPushToken, registerWebPushTarget} from '@/services/push-service.web';
import {AppGlobalContext} from '@/utils/react';
import {PermissionType} from '@/utils/types/shared-types';
import * as Location from 'expo-location';

jest.mock('expo-location', () => ({
    getForegroundPermissionsAsync: jest.fn(),
}));

jest.mock('@/services/location-service', () => ({
    getCurrentUserPosition: jest.fn(),
}));

jest.mock('@/services/auth-service', () => ({
    getLoggedInUser: jest.fn(),
}));

jest.mock('@/services/data-service', () => ({
    findUserData: jest.fn(),
    updateUserLocation: jest.fn(),
}));

jest.mock('@/services/push-service.web', () => ({
    getPushAvailability: jest.fn(() => 'supported'),
    getExistingWebPushToken: jest.fn(() => Promise.resolve(null)),
    requestWebPushToken: jest.fn(),
    registerWebPushTarget: jest.fn(() => Promise.resolve(true)),
}));

jest.mock('react-native-paper', () => {
    const React = require('react');
    const {View} = jest.requireActual('react-native');
    const registry = {iconButtonProps: [] as any[]};
    return {
        __esModule: true,
        __registry: registry,
        useTheme: () => ({colors: {primary: '#000', onBackground: '#000', onSurfaceVariant: '#000'}}),
        Button: function MockButton(props: any) {
            return React.createElement(View, {testID: 'paper-button', onPress: props.onPress}, props.children);
        },
        Divider: function MockDivider() {
            return React.createElement(View, {testID: 'paper-divider'});
        },
        IconButton: function MockIconButton(props: any) {
            registry.iconButtonProps.push(props);
            return React.createElement(View, {testID: 'paper-icon-button'});
        },
        Portal: function MockPortal(props: any) {
            return React.createElement(React.Fragment, null, props.children);
        },
    };
});

jest.mock('@/components/shared/Overlay', () => {
    const React = require('react');
    const {View} = jest.requireActual('react-native');
    return {
        __esModule: true,
        default: function MockOverlay(props: any) {
            return React.createElement(View, {testID: 'overlay'}, props.children);
        },
    };
});

jest.mock('@/components/shared/RichHeader', () => ({
    __esModule: true,
    default: function MockRichHeader(props: any) {
        const React = require('react');
        const {View} = jest.requireActual('react-native');
        return React.createElement(View, {testID: 'rich-header'}, props.children);
    },
}));

jest.mock('@/components/shared/Settings', () => ({
    __esModule: true,
    default: function MockSettings(props: any) {
        const React = require('react');
        const {View} = jest.requireActual('react-native');
        return React.createElement(View, {testID: 'settings', visible: props.visible});
    },
}));

jest.mock('@/components/shared/CustomText', () => ({
    __esModule: true,
    default: function MockCustomText() {
        return null;
    },
}));

jest.mock('@/components/shared/InformationAlert', () => {
    const registry = {alertProps: undefined as any};
    return {
        __esModule: true,
        __registry: registry,
        InformationAlertType: {WARNING: 'warning', INFO: 'info', ERROR: 'error'},
        InformationAlert: function MockInformationAlert(props: any) {
            registry.alertProps = props;
            return null;
        },
    };
});

jest.mock('@/i18n', () => ({
    __esModule: true,
    default: {t: (key: string) => key},
}));

const mockGetForegroundPermissions = Location.getForegroundPermissionsAsync as jest.Mock;
const mockRequestWebPushToken = requestWebPushToken as jest.Mock;
const mockGetCurrentUserPosition = getCurrentUserPosition as jest.Mock;
const mockGetLoggedInUser = getLoggedInUser as jest.Mock;
const mockFindUserData = findUserData as jest.Mock;
const mockUpdateUserLocation = updateUserLocation as jest.Mock;
const alertReg = (jest.requireMock('@/components/shared/InformationAlert') as any).__registry;
const paperReg = (jest.requireMock('react-native-paper') as any).__registry;

const originalNotification = (window as any).Notification;

function wrapAuth(element: React.ReactElement, auth?: string) {
    return auth
        ? <AppGlobalContext.Provider value={{authenticationState: auth} as any}>{element}</AppGlobalContext.Provider>
        : element;
}

async function mountHandler(auth?: string, visible?: boolean) {
    const ref = React.createRef<PermissionAPI>();
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
        renderer = TestRenderer.create(wrapAuth(<PermissionHandler ref={ref} visible={visible}/>, auth));
    });
    return {renderer, api: ref.current!};
}

const positionAt = (latitude: number, longitude: number) => ({coords: {latitude, longitude}}) as any;
const authedUser = {id: 'u1', isAnonymous: false};
const authedData = {pendingRemoval: false};

function arrangeAuthedSync(position: any = positionAt(-31.6, -60.7)) {
    mockGetLoggedInUser.mockResolvedValue(authedUser);
    mockFindUserData.mockResolvedValue(authedData);
    mockGetCurrentUserPosition.mockResolvedValue(position);
    mockUpdateUserLocation.mockResolvedValue(true);
}

beforeEach(() => {
    jest.clearAllMocks();
    alertReg.alertProps = undefined;
    paperReg.iconButtonProps.length = 0;
    mockGetForegroundPermissions.mockResolvedValue({granted: false, canAskAgain: true});
    mockGetLoggedInUser.mockResolvedValue(authedUser);
    mockFindUserData.mockResolvedValue(authedData);
    mockUpdateUserLocation.mockResolvedValue(true);
    (window as any).Notification = class MockNotification {
        static permission = 'default';
    };
});

afterEach(() => {
    jest.restoreAllMocks();
});

afterAll(() => {
    if (originalNotification) (window as any).Notification = originalNotification;
    else delete (window as any).Notification;
});

describe('PermissionHandler.web location permission changes', () => {
    async function mountWithListener() {
        const onLocationPermissionChanged = jest.fn();
        const ref = React.createRef<PermissionAPI>();
        await act(async () => {
            TestRenderer.create(
                <PermissionHandler ref={ref} onLocationPermissionChanged={onLocationPermissionChanged}/>
            );
        });
        return {api: ref.current!, onLocationPermissionChanged};
    }

    it('reports a permission that was already granted', async () => {
        mockGetForegroundPermissions.mockResolvedValue({granted: true, canAskAgain: true});
        const {onLocationPermissionChanged} = await mountWithListener();
        expect(onLocationPermissionChanged).toHaveBeenLastCalledWith(true);
    });

    it('reports the permission once the browser prompt is accepted', async () => {
        mockGetCurrentUserPosition.mockResolvedValue(positionAt(-31.6, -60.7));
        const {api, onLocationPermissionChanged} = await mountWithListener();
        expect(onLocationPermissionChanged).toHaveBeenLastCalledWith(false);

        await act(async () => {
            await api.requestPermission(PermissionType.LOCATION);
        });

        expect(onLocationPermissionChanged).toHaveBeenLastCalledWith(true);
    });
});

describe('PermissionHandler.web notification settings', () => {
    const settingsButtons = (renderer: TestRenderer.ReactTestRenderer) =>
        renderer.root.findAll(node => node.props.children === 'permissions.notifications.configure'
            && typeof node.props.onPress === 'function');

    it('opens the notification settings when web push is supported', async () => {
        const {renderer} = await mountHandler('authenticated', true);
        const settings = () => renderer.root.findByProps({testID: 'settings'});
        expect(settings().props.visible).toBe(false);

        await act(async () => {
            settingsButtons(renderer)[0].props.onPress();
        });
        expect(settings().props.visible).toBe(true);
    });

    it('hides the button when this browser cannot receive push notifications', async () => {
        (getPushAvailability as jest.Mock).mockReturnValue('ios-not-installed');
        try {
            const {renderer} = await mountHandler('authenticated', true);
            expect(settingsButtons(renderer)).toHaveLength(0);
        } finally {
            (getPushAvailability as jest.Mock).mockReturnValue('supported');
        }
    });

    it('hides the button and the settings without a session', async () => {
        const {renderer} = await mountHandler('unauthenticated', true);
        expect(settingsButtons(renderer)).toHaveLength(0);
        expect(renderer.root.findAllByProps({testID: 'settings'})).toHaveLength(0);
    });
});

describe('PermissionHandler.web requestLocation', () => {
    it('resolves true from the granted fast path and persists once when authenticated', async () => {
        mockGetForegroundPermissions.mockResolvedValue({granted: true, canAskAgain: false});
        arrangeAuthedSync();
        const {renderer, api} = await mountHandler('authenticated');

        let result: boolean | undefined;
        await act(async () => {
            result = await api.requestPermission(PermissionType.LOCATION);
        });

        expect(result).toBe(true);
        expect(mockUpdateUserLocation).toHaveBeenCalledTimes(1);
        expect(mockUpdateUserLocation).toHaveBeenCalledWith('u1', [-60.7, -31.6]);
        act(() => renderer.unmount());
    });

    it('falls back to geolocation when the Permissions API query rejects', async () => {
        mockGetForegroundPermissions.mockRejectedValue(new Error('permissions unsupported'));
        mockGetCurrentUserPosition.mockResolvedValue({coords: {latitude: -31.6, longitude: -60.7}});
        const {renderer, api} = await mountHandler();

        let result: boolean | undefined;
        await act(async () => {
            result = await api.requestPermission(PermissionType.LOCATION);
        });

        expect(result).toBe(true);
        expect(mockGetCurrentUserPosition).toHaveBeenCalled();
        expect(alertReg.alertProps.visible).toBe(false);
        act(() => renderer.unmount());
    });

    it('requests the browser position when permission is still prompt', async () => {
        mockGetCurrentUserPosition.mockResolvedValue({coords: {latitude: -31.6, longitude: -60.7}});
        const {renderer, api} = await mountHandler();

        let result: boolean | undefined;
        await act(async () => {
            result = await api.requestPermission(PermissionType.LOCATION);
        });

        expect(result).toBe(true);
        expect(mockGetCurrentUserPosition).toHaveBeenCalled();
        expect(alertReg.alertProps.visible).toBe(false);
        expect(paperReg.iconButtonProps.at(-2).disabled).toBe(true);
        act(() => renderer.unmount());
    });

    it('reports failure and shows the snack when the position request rejects', async () => {
        mockGetCurrentUserPosition.mockRejectedValue(new Error('denied'));
        const {renderer, api} = await mountHandler();

        let result: boolean | undefined;
        await act(async () => {
            result = await api.requestPermission(PermissionType.LOCATION);
        });

        expect(result).toBe(false);
        expect(alertReg.alertProps.visible).toBe(true);
        expect(paperReg.iconButtonProps.at(-2).disabled).toBe(false);
        act(() => renderer.unmount());
    });
});

describe('PermissionHandler.web location persistence', () => {
    it('does not read position or write while authentication is unknown or unauthenticated', async () => {
        mockGetForegroundPermissions.mockResolvedValue({granted: true, canAskAgain: false});
        const {renderer} = await mountHandler();
        expect(mockGetLoggedInUser).not.toHaveBeenCalled();
        expect(mockUpdateUserLocation).not.toHaveBeenCalled();
        expect(mockGetCurrentUserPosition).not.toHaveBeenCalled();
        act(() => renderer.unmount());

        const second = await mountHandler('unauthenticated');
        expect(mockGetLoggedInUser).not.toHaveBeenCalled();
        expect(mockUpdateUserLocation).not.toHaveBeenCalled();
        act(() => second.renderer.unmount());
    });

    it('never requests the position during mount permission checks', async () => {
        mockGetForegroundPermissions.mockResolvedValue({granted: false, canAskAgain: true});
        const {renderer} = await mountHandler('authenticated');
        expect(mockGetCurrentUserPosition).not.toHaveBeenCalled();
        act(() => renderer.unmount());
    });

    it('prompt path persists the gesture-obtained position with a single geo read', async () => {
        arrangeAuthedSync();
        const {renderer, api} = await mountHandler('authenticated');
        await act(async () => {
            await api.requestPermission(PermissionType.LOCATION);
        });
        expect(mockGetCurrentUserPosition).toHaveBeenCalledTimes(1);
        expect(mockUpdateUserLocation).toHaveBeenCalledTimes(1);
        expect(mockUpdateUserLocation).toHaveBeenCalledWith('u1', [-60.7, -31.6]);
        act(() => renderer.unmount());
    });

    it('skips the write when the position is unavailable but keeps granted true', async () => {
        mockGetForegroundPermissions.mockResolvedValue({granted: true, canAskAgain: false});
        arrangeAuthedSync();
        mockGetCurrentUserPosition.mockRejectedValue(new Error('unavailable'));
        const {renderer, api} = await mountHandler('authenticated');
        let result: boolean | undefined;
        await act(async () => {
            result = await api.requestPermission(PermissionType.LOCATION);
        });
        expect(result).toBe(true);
        expect(mockUpdateUserLocation).not.toHaveBeenCalled();
        act(() => renderer.unmount());
    });

    it('skips malformed coordinates', async () => {
        arrangeAuthedSync(positionAt(999, -60.7));
        mockGetForegroundPermissions.mockResolvedValue({granted: true, canAskAgain: false});
        const {renderer} = await mountHandler('authenticated');
        expect(mockUpdateUserLocation).not.toHaveBeenCalled();
        act(() => renderer.unmount());
    });

    it('does not write when the account is pending removal', async () => {
        arrangeAuthedSync();
        mockFindUserData.mockResolvedValue({pendingRemoval: true});
        mockGetForegroundPermissions.mockResolvedValue({granted: true, canAskAgain: false});
        const {renderer} = await mountHandler('authenticated');
        expect(mockUpdateUserLocation).not.toHaveBeenCalled();
        act(() => renderer.unmount());
    });

    it('keeps the permission granted and retries later when the backend write fails', async () => {
        mockGetForegroundPermissions.mockResolvedValue({granted: true, canAskAgain: false});
        arrangeAuthedSync();
        mockUpdateUserLocation.mockResolvedValue(false);
        const {renderer, api} = await mountHandler('authenticated');
        expect(mockUpdateUserLocation).toHaveBeenCalledTimes(1);
        await act(async () => {
            const result = await api.requestPermission(PermissionType.LOCATION);
            expect(result).toBe(true);
        });
        expect(mockUpdateUserLocation).toHaveBeenCalledTimes(2);
        act(() => renderer.unmount());
    });

    it('throttles writes for the same user within ten minutes and persists again after', async () => {
        mockGetForegroundPermissions.mockResolvedValue({granted: true, canAskAgain: false});
        arrangeAuthedSync();
        const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
        const {renderer, api} = await mountHandler('authenticated');
        expect(mockUpdateUserLocation).toHaveBeenCalledTimes(1);

        nowSpy.mockReturnValue(1_000_000 + 5 * 60 * 1000);
        await act(async () => {
            await api.requestPermission(PermissionType.LOCATION);
        });
        expect(mockUpdateUserLocation).toHaveBeenCalledTimes(1);

        nowSpy.mockReturnValue(1_000_000 + 11 * 60 * 1000);
        await act(async () => {
            await api.requestPermission(PermissionType.LOCATION);
        });
        expect(mockUpdateUserLocation).toHaveBeenCalledTimes(2);
        nowSpy.mockRestore();
        act(() => renderer.unmount());
    });

    it('does not throttle a different authenticated user', async () => {
        mockGetForegroundPermissions.mockResolvedValue({granted: true, canAskAgain: false});
        arrangeAuthedSync();
        const {renderer, api} = await mountHandler('authenticated');
        expect(mockUpdateUserLocation).toHaveBeenCalledTimes(1);
        mockGetLoggedInUser.mockResolvedValue({id: 'u2', isAnonymous: false});
        await act(async () => {
            await api.requestPermission(PermissionType.LOCATION);
        });
        expect(mockUpdateUserLocation).toHaveBeenCalledTimes(2);
        act(() => renderer.unmount());
    });

    it('overlapping calls produce a single write', async () => {
        mockGetForegroundPermissions.mockResolvedValue({granted: true, canAskAgain: false});
        let resolvePosition: (v: any) => void = () => {};
        mockGetLoggedInUser.mockResolvedValue(authedUser);
        mockFindUserData.mockResolvedValue(authedData);
        mockUpdateUserLocation.mockResolvedValue(true);
        mockGetCurrentUserPosition.mockImplementation(() => new Promise(r => { resolvePosition = r; }));
        const {renderer, api} = await mountHandler('authenticated');
        let first!: Promise<boolean>;
        let second!: Promise<boolean>;
        await act(async () => {
            first = api.requestPermission(PermissionType.LOCATION);
            second = api.requestPermission(PermissionType.LOCATION);
        });
        await act(async () => {
            resolvePosition(positionAt(-31.6, -60.7));
            await Promise.all([first, second]);
        });
        expect(mockUpdateUserLocation).toHaveBeenCalledTimes(1);
        act(() => renderer.unmount());
    });

    it('does not write when the user logs out while the position request is pending', async () => {
        mockGetForegroundPermissions.mockResolvedValue({granted: true, canAskAgain: false});
        let resolvePosition: (v: any) => void = () => {};
        mockGetLoggedInUser.mockResolvedValue(authedUser);
        mockFindUserData.mockResolvedValue(authedData);
        mockUpdateUserLocation.mockResolvedValue(true);
        mockGetCurrentUserPosition.mockImplementation(() => new Promise(r => { resolvePosition = r; }));
        const ref = React.createRef<PermissionAPI>();
        let renderer!: TestRenderer.ReactTestRenderer;
        await act(async () => {
            renderer = TestRenderer.create(wrapAuth(<PermissionHandler ref={ref}/>, 'authenticated'));
        });
        await act(async () => {
            renderer.update(wrapAuth(<PermissionHandler ref={ref}/>, 'unauthenticated'));
        });
        await act(async () => {
            resolvePosition(positionAt(-31.6, -60.7));
        });
        expect(mockUpdateUserLocation).not.toHaveBeenCalled();
        act(() => renderer.unmount());
    });

    it('rechecks permissions when the document becomes visible, not when hidden', async () => {
        mockGetForegroundPermissions.mockResolvedValue({granted: true, canAskAgain: false});
        arrangeAuthedSync();
        const {renderer} = await mountHandler('authenticated');
        const calls = mockGetForegroundPermissions.mock.calls.length;

        Object.defineProperty(document, 'visibilityState', {value: 'hidden', configurable: true});
        act(() => {
            document.dispatchEvent(new Event('visibilitychange'));
        });
        expect(mockGetForegroundPermissions.mock.calls.length).toBe(calls);

        Object.defineProperty(document, 'visibilityState', {value: 'visible', configurable: true});
        await act(async () => {
            document.dispatchEvent(new Event('visibilitychange'));
        });
        expect(mockGetForegroundPermissions.mock.calls.length).toBeGreaterThan(calls);
        act(() => renderer.unmount());
    });

    it('rechecks permissions when the overlay opens', async () => {
        mockGetForegroundPermissions.mockResolvedValue({granted: false, canAskAgain: true});
        const {renderer} = await mountHandler(undefined, true);
        expect(mockGetForegroundPermissions.mock.calls.length).toBeGreaterThanOrEqual(2);
        act(() => renderer.unmount());
    });

    it('syncs once when authentication becomes true with the permission already granted', async () => {
        mockGetForegroundPermissions.mockResolvedValue({granted: true, canAskAgain: false});
        arrangeAuthedSync();
        const ref = React.createRef<PermissionAPI>();
        let renderer!: TestRenderer.ReactTestRenderer;
        await act(async () => {
            renderer = TestRenderer.create(wrapAuth(<PermissionHandler ref={ref}/>, 'unknown'));
        });
        expect(mockUpdateUserLocation).not.toHaveBeenCalled();
        await act(async () => {
            renderer.update(wrapAuth(<PermissionHandler ref={ref}/>, 'authenticated'));
        });
        expect(mockUpdateUserLocation).toHaveBeenCalledTimes(1);
        expect(mockUpdateUserLocation).toHaveBeenCalledWith('u1', [-60.7, -31.6]);
        act(() => renderer.unmount());
    });

    it('skips geo read and write when the user data query fails but still grants', async () => {
        mockGetForegroundPermissions.mockResolvedValue({granted: true, canAskAgain: false});
        arrangeAuthedSync();
        mockFindUserData.mockRejectedValue(new Error('data down'));
        const {renderer, api} = await mountHandler('authenticated');
        expect(mockGetCurrentUserPosition).not.toHaveBeenCalled();
        expect(mockUpdateUserLocation).not.toHaveBeenCalled();
        let result: boolean | undefined;
        await act(async () => {
            result = await api.requestPermission(PermissionType.LOCATION);
        });
        expect(result).toBe(true);
        expect(mockGetCurrentUserPosition).not.toHaveBeenCalled();
        expect(mockUpdateUserLocation).not.toHaveBeenCalled();
        act(() => renderer.unmount());
    });

    it('persists again when the page becomes visible after ten minutes', async () => {
        mockGetForegroundPermissions.mockResolvedValue({granted: true, canAskAgain: false});
        arrangeAuthedSync();
        const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
        const {renderer} = await mountHandler('authenticated');
        expect(mockUpdateUserLocation).toHaveBeenCalledTimes(1);

        nowSpy.mockReturnValue(1_000_000 + 11 * 60 * 1000);
        Object.defineProperty(document, 'visibilityState', {value: 'visible', configurable: true});
        await act(async () => {
            document.dispatchEvent(new Event('visibilitychange'));
        });
        expect(mockUpdateUserLocation).toHaveBeenCalledTimes(2);
        nowSpy.mockRestore();
        act(() => renderer.unmount());
    });

    it('removes the visibility listener on unmount', async () => {
        const addSpy = jest.spyOn(document, 'addEventListener');
        const removeSpy = jest.spyOn(document, 'removeEventListener');
        const {renderer} = await mountHandler('authenticated');
        const handler = addSpy.mock.calls.find(c => c[0] === 'visibilitychange')?.[1];
        expect(handler).toBeDefined();
        act(() => renderer.unmount());
        expect(removeSpy.mock.calls.some(c => c[0] === 'visibilitychange' && c[1] === handler)).toBe(true);
    });
});

describe('PermissionHandler.web push state', () => {
    const grantedNotification = () => {
        (window as any).Notification = class MockNotification {
            static permission = 'granted';
        };
    };

    async function mountWithPushSpy(visible?: boolean) {
        const onPushPermissionChanged = jest.fn();
        const ref = React.createRef<PermissionAPI>();
        let renderer!: TestRenderer.ReactTestRenderer;
        await act(async () => {
            renderer = TestRenderer.create(wrapAuth(
                <PermissionHandler ref={ref} visible={visible} onPushPermissionChanged={onPushPermissionChanged}/>,
                'authenticated'
            ));
        });
        return {renderer, onPushPermissionChanged};
    }

    it('reports enabled when the browser permission is granted and a target exists', async () => {
        grantedNotification();
        mockFindUserData.mockResolvedValue({pendingRemoval: false, targetId: 'target-1'});
        const {renderer, onPushPermissionChanged} = await mountWithPushSpy();
        expect(onPushPermissionChanged).toHaveBeenCalledWith(true);
        act(() => renderer.unmount());
    });

    it('reports disabled after unregistering even though the browser permission stays granted', async () => {
        grantedNotification();
        mockFindUserData.mockResolvedValue({pendingRemoval: false, targetId: null});
        const {renderer, onPushPermissionChanged} = await mountWithPushSpy();
        expect(onPushPermissionChanged).toHaveBeenCalledWith(false);
        act(() => renderer.unmount());
    });

    it('reports disabled while unauthenticated even with a granted browser permission', async () => {
        grantedNotification();
        mockFindUserData.mockResolvedValue({pendingRemoval: false, targetId: 'target-1'});
        const onPushPermissionChanged = jest.fn();
        const ref = React.createRef<PermissionAPI>();
        let renderer!: TestRenderer.ReactTestRenderer;
        await act(async () => {
            renderer = TestRenderer.create(wrapAuth(
                <PermissionHandler ref={ref} onPushPermissionChanged={onPushPermissionChanged}/>,
                'unauthenticated'
            ));
        });
        expect(onPushPermissionChanged).toHaveBeenCalledWith(false);
        expect(mockFindUserData).not.toHaveBeenCalled();
        act(() => renderer.unmount());
    });

    it('ignores a second notification request while one is in flight', async () => {
        let resolveToken: (v: string) => void = () => {};
        mockRequestWebPushToken.mockImplementation(() => new Promise<string>(r => { resolveToken = r; }));
        const {renderer, api} = await mountHandler('authenticated');
        let first!: Promise<boolean>;
        let second!: Promise<boolean>;
        await act(async () => {
            first = api.requestPermission(PermissionType.NOTIFICATIONS);
            second = api.requestPermission(PermissionType.NOTIFICATIONS);
            resolveToken('tok');
            await first;
            await second;
        });
        expect(mockRequestWebPushToken).toHaveBeenCalledTimes(1);
        expect(await second).toBe(false);
        act(() => renderer.unmount());
    });

    it('rechecks the push state when the overlay opens', async () => {
        grantedNotification();
        mockFindUserData.mockResolvedValue({pendingRemoval: false, targetId: 'target-1'});
        const {renderer, onPushPermissionChanged} = await mountWithPushSpy(false);
        const calls = mockFindUserData.mock.calls.length;

        const ref = React.createRef<PermissionAPI>();
        await act(async () => {
            renderer.update(wrapAuth(
                <PermissionHandler ref={ref} visible={true} onPushPermissionChanged={onPushPermissionChanged}/>,
                'authenticated'
            ));
        });
        expect(mockFindUserData.mock.calls.length).toBeGreaterThan(calls);
        expect(onPushPermissionChanged).toHaveBeenLastCalledWith(true);
        act(() => renderer.unmount());
    });
});

describe('PermissionHandler.web pending push state', () => {
    const grantedNotification = () => {
        (window as any).Notification = class MockNotification {
            static permission = 'granted';
        };
    };
    const mockAvailability = getPushAvailability as jest.Mock;

    beforeEach(() => {
        mockAvailability.mockReturnValue('supported');
    });

    it('reports pending while auth is unknown and resolves once authenticated', async () => {
        grantedNotification();
        let resolveData: (v: any) => void = () => {};
        mockFindUserData.mockImplementation(() => new Promise(r => { resolveData = r; }));
        const onPushPermissionChanged = jest.fn();
        const ref = React.createRef<PermissionAPI>();
        let renderer!: TestRenderer.ReactTestRenderer;
        await act(async () => {
            renderer = TestRenderer.create(wrapAuth(
                <PermissionHandler ref={ref} onPushPermissionChanged={onPushPermissionChanged}/>,
                'unknown'
            ));
        });

        expect(onPushPermissionChanged).toHaveBeenCalledWith(null);
        expect(onPushPermissionChanged).not.toHaveBeenCalledWith(false);
        expect(mockFindUserData).not.toHaveBeenCalled();

        await act(async () => {
            renderer.update(wrapAuth(
                <PermissionHandler ref={ref} onPushPermissionChanged={onPushPermissionChanged}/>,
                'authenticated'
            ));
        });
        expect(mockFindUserData).toHaveBeenCalled();
        expect(onPushPermissionChanged).not.toHaveBeenCalledWith(false);

        await act(async () => {
            resolveData({pendingRemoval: false, targetId: 'target-1'});
        });
        expect(onPushPermissionChanged).toHaveBeenLastCalledWith(true);
        act(() => renderer.unmount());
    });

    it('ignores a stale check that resolves after the state turned unauthenticated', async () => {
        grantedNotification();
        let resolveData: (v: any) => void = () => {};
        mockFindUserData.mockImplementation(() => new Promise(r => { resolveData = r; }));
        const onPushPermissionChanged = jest.fn();
        const ref = React.createRef<PermissionAPI>();
        let renderer!: TestRenderer.ReactTestRenderer;
        await act(async () => {
            renderer = TestRenderer.create(wrapAuth(
                <PermissionHandler ref={ref} onPushPermissionChanged={onPushPermissionChanged}/>,
                'authenticated'
            ));
        });
        expect(mockFindUserData).toHaveBeenCalled();

        await act(async () => {
            renderer.update(wrapAuth(
                <PermissionHandler ref={ref} onPushPermissionChanged={onPushPermissionChanged}/>,
                'unauthenticated'
            ));
        });
        expect(onPushPermissionChanged).toHaveBeenLastCalledWith(false);

        await act(async () => {
            resolveData({pendingRemoval: false, targetId: 'target-1'});
        });
        expect(onPushPermissionChanged).not.toHaveBeenCalledWith(true);
        expect(onPushPermissionChanged).toHaveBeenLastCalledWith(false);
        act(() => renderer.unmount());
    });

    it('stays pending instead of denying when the target lookup fails', async () => {
        grantedNotification();
        mockFindUserData.mockRejectedValue(new Error('data down'));
        const onPushPermissionChanged = jest.fn();
        const ref = React.createRef<PermissionAPI>();
        let renderer!: TestRenderer.ReactTestRenderer;
        await act(async () => {
            renderer = TestRenderer.create(wrapAuth(
                <PermissionHandler ref={ref} onPushPermissionChanged={onPushPermissionChanged}/>,
                'authenticated'
            ));
        });
        expect(onPushPermissionChanged).toHaveBeenCalledWith(null);
        expect(onPushPermissionChanged).not.toHaveBeenCalledWith(false);
        expect(onPushPermissionChanged).not.toHaveBeenCalledWith(true);
        act(() => renderer.unmount());
    });

    it('an explicit request publishes a definitive result that a late check cannot overwrite', async () => {
        grantedNotification();
        let resolveData: (v: any) => void = () => {};
        let resolveToken: (v: string) => void = () => {};
        mockFindUserData.mockImplementation(() => new Promise(r => { resolveData = r; }));
        mockRequestWebPushToken.mockImplementation(() => new Promise<string>(r => { resolveToken = r; }));
        const onPushPermissionChanged = jest.fn();
        const ref = React.createRef<PermissionAPI>();
        let renderer!: TestRenderer.ReactTestRenderer;
        await act(async () => {
            renderer = TestRenderer.create(wrapAuth(
                <PermissionHandler ref={ref} onPushPermissionChanged={onPushPermissionChanged}/>,
                'authenticated'
            ));
        });
        expect(mockFindUserData).toHaveBeenCalled();
        expect(onPushPermissionChanged).toHaveBeenLastCalledWith(null);

        let result: boolean | undefined;
        await act(async () => {
            const pending = ref.current!.requestPermission(PermissionType.NOTIFICATIONS);
            resolveToken('tok');
            result = await pending;
        });
        expect(result).toBe(true);
        expect(onPushPermissionChanged).toHaveBeenLastCalledWith(true);

        await act(async () => {
            resolveData({pendingRemoval: false, targetId: null});
        });
        expect(onPushPermissionChanged).toHaveBeenLastCalledWith(true);
        act(() => renderer.unmount());
    });

    it('drops an in-flight request result when auth turns unauthenticated', async () => {
        grantedNotification();
        let resolveToken: (v: string) => void = () => {};
        mockRequestWebPushToken.mockImplementation(() => new Promise<string>(r => { resolveToken = r; }));
        mockFindUserData.mockResolvedValue({pendingRemoval: false, targetId: 'target-1'});
        const onPushPermissionChanged = jest.fn();
        const ref = React.createRef<PermissionAPI>();
        let renderer!: TestRenderer.ReactTestRenderer;
        await act(async () => {
            renderer = TestRenderer.create(wrapAuth(
                <PermissionHandler ref={ref} onPushPermissionChanged={onPushPermissionChanged}/>,
                'authenticated'
            ));
        });
        expect(onPushPermissionChanged).toHaveBeenLastCalledWith(true);

        let pending!: Promise<boolean>;
        await act(async () => {
            pending = ref.current!.requestPermission(PermissionType.NOTIFICATIONS);
        });
        await act(async () => {
            renderer.update(wrapAuth(
                <PermissionHandler ref={ref} onPushPermissionChanged={onPushPermissionChanged}/>,
                'unauthenticated'
            ));
        });
        expect(onPushPermissionChanged).toHaveBeenLastCalledWith(false);

        const trueCalls = onPushPermissionChanged.mock.calls.filter(c => c[0] === true).length;
        let result: boolean | undefined;
        await act(async () => {
            resolveToken('tok');
            result = await pending;
        });
        expect(result).toBe(false);
        expect(onPushPermissionChanged).toHaveBeenLastCalledWith(false);
        expect(onPushPermissionChanged.mock.calls.filter(c => c[0] === true)).toHaveLength(trueCalls);
        expect(registerWebPushTarget).not.toHaveBeenCalled();
        act(() => renderer.unmount());
    });
});
