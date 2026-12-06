import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {AppState} from 'react-native';
import PermissionHandler, {PermissionAPI} from '@/components/shared/PermissionHandler';
import {PermissionType} from '@/utils/types/shared-types';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import * as Calendar from 'expo-calendar';
import {AppGlobalContext, AuthenticationState} from '@/utils/react';
import {getLoggedInUser} from '@/services/auth-service';
import {findUserData, updateUserLocation} from '@/services/data-service';
import {convertUserLocation} from '@/services/map-service';
import {convertToPoint} from '@/utils/appwrite';

jest.mock('expo-location', () => ({
    getForegroundPermissionsAsync: jest.fn(),
    requestForegroundPermissionsAsync: jest.fn(),
    getLastKnownPositionAsync: jest.fn(() => Promise.resolve(null)),
    getCurrentPositionAsync: jest.fn(() => Promise.resolve(null)),
}));

jest.mock('expo-image-picker', () => ({
    getCameraPermissionsAsync: jest.fn(),
    getMediaLibraryPermissionsAsync: jest.fn(),
    requestCameraPermissionsAsync: jest.fn(),
    requestMediaLibraryPermissionsAsync: jest.fn(),
}));

jest.mock('expo-notifications', () => ({
    getPermissionsAsync: jest.fn(),
    requestPermissionsAsync: jest.fn(),
}));

jest.mock('expo-calendar', () => ({
    getCalendarPermissions: jest.fn(),
    requestCalendarPermissions: jest.fn(),
}));

jest.mock('expo-linking', () => ({openSettings: jest.fn()}));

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
    };
});

jest.mock('@/components/shared/Overlay', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').View, props, props.children);
    },
}));
jest.mock('@/components/shared/RichHeader', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/Settings', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').View, {testID: 'settings', visible: props.visible});
    },
}));
jest.mock('@/components/shared/CustomText', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/InformationAlert', () => ({
    InformationAlert: () => null,
    InformationAlertType: {WARNING: 'warning'},
}));

jest.mock('@/utils/resources', () => ({
    actionByPlatform: (android: any, web: any) => (android ?? web)(),
}));

jest.mock('@/services/map-service', () => ({convertUserLocation: jest.fn()}));
jest.mock('@/services/auth-service', () => ({getLoggedInUser: jest.fn()}));
jest.mock('@/services/data-service', () => ({findUserData: jest.fn(), updateUserLocation: jest.fn()}));
jest.mock('@/utils/appwrite', () => ({convertToPoint: jest.fn()}));

jest.mock('@/i18n', () => ({
    __esModule: true,
    default: {t: (key: string) => key},
}));

const mockGetLocation = Location.getForegroundPermissionsAsync as jest.Mock;
const mockGetNotifications = Notifications.getPermissionsAsync as jest.Mock;

const denied = {granted: false, canAskAgain: true};

beforeEach(() => {
    jest.resetAllMocks();
    (AppState.addEventListener as jest.Mock).mockReturnValue({remove: jest.fn()});
    mockGetLocation.mockResolvedValue(denied);
    (Location.requestForegroundPermissionsAsync as jest.Mock).mockResolvedValue(denied);
    (Location.getLastKnownPositionAsync as jest.Mock).mockResolvedValue(null);
    (Location.getCurrentPositionAsync as jest.Mock).mockResolvedValue(null);
    (ImagePicker.getCameraPermissionsAsync as jest.Mock).mockResolvedValue(denied);
    (ImagePicker.getMediaLibraryPermissionsAsync as jest.Mock).mockResolvedValue(denied);
    (ImagePicker.requestCameraPermissionsAsync as jest.Mock).mockResolvedValue(denied);
    (ImagePicker.requestMediaLibraryPermissionsAsync as jest.Mock).mockResolvedValue(denied);
    (Calendar.getCalendarPermissions as jest.Mock).mockResolvedValue(denied);
    (Calendar.requestCalendarPermissions as jest.Mock).mockResolvedValue(denied);
    (Notifications.requestPermissionsAsync as jest.Mock).mockResolvedValue(denied);
    mockGetNotifications.mockResolvedValue(denied);
});

function withAuth(authenticationState: AuthenticationState, element: React.ReactElement) {
    return (
        <AppGlobalContext.Provider value={{authenticationState} as any}>
            {element}
        </AppGlobalContext.Provider>
    );
}

async function mountHandler(authenticationState: AuthenticationState = 'unknown') {
    const onPushPermissionChanged = jest.fn();
    const ref = React.createRef<PermissionAPI>();
    const element = <PermissionHandler ref={ref} onPushPermissionChanged={onPushPermissionChanged}/>;
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
        renderer = TestRenderer.create(withAuth(authenticationState, element));
    });
    const setAuth = async (next: AuthenticationState) => {
        await act(async () => {
            renderer.update(withAuth(next, element));
        });
    };
    return {renderer, api: ref.current!, onPushPermissionChanged, setAuth};
}

async function flush() {
    await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 0));
    });
}

describe('PermissionHandler.native notifications', () => {
    it('publishes the real OS answer independently of the other permission queries', async () => {
        mockGetNotifications.mockResolvedValue({granted: true, canAskAgain: false});
        let resolveLocation: (v: any) => void = () => {};
        mockGetLocation.mockImplementation(() => new Promise(r => { resolveLocation = r; }));
        const {renderer, onPushPermissionChanged} = await mountHandler();
        expect(onPushPermissionChanged).toHaveBeenCalledWith(true);
        act(() => renderer.unmount());
        resolveLocation(denied);
    });

    it('publishes the grant on the early return of an explicit request', async () => {
        mockGetNotifications.mockResolvedValue({granted: true, canAskAgain: false});
        const {renderer, api, onPushPermissionChanged} = await mountHandler();
        onPushPermissionChanged.mockClear();

        let result: boolean | undefined;
        await act(async () => {
            result = await api.requestPermission(PermissionType.NOTIFICATIONS);
        });
        expect(result).toBe(true);
        expect(onPushPermissionChanged).toHaveBeenCalledWith(true);
        act(() => renderer.unmount());
    });

    it('a busy request returning false never publishes a denial', async () => {
        mockGetNotifications.mockResolvedValue({granted: true, canAskAgain: false});
        let resolveLocation: (v: any) => void = () => {};
        mockGetLocation.mockImplementation(() => new Promise(r => { resolveLocation = r; }));
        const {renderer, api, onPushPermissionChanged} = await mountHandler();
        onPushPermissionChanged.mockClear();

        let first!: Promise<boolean>;
        let second!: Promise<boolean>;
        await act(async () => {
            first = api.requestPermission(PermissionType.LOCATION);
            second = api.requestPermission(PermissionType.NOTIFICATIONS);
        });
        expect(await second).toBe(false);
        expect(onPushPermissionChanged).not.toHaveBeenCalledWith(false);

        await act(async () => {
            resolveLocation({granted: true, canAskAgain: false});
            await first;
        });
        expect(onPushPermissionChanged).not.toHaveBeenCalledWith(false);
        act(() => renderer.unmount());
    });

    it('publishes pending before the deferred OS query resolves', async () => {
        let resolvePush: (v: any) => void = () => {};
        mockGetNotifications.mockImplementation(() => new Promise(r => { resolvePush = r; }));
        const {renderer, onPushPermissionChanged} = await mountHandler();
        expect(onPushPermissionChanged).toHaveBeenCalledWith(null);
        expect(onPushPermissionChanged).not.toHaveBeenCalledWith(false);

        await act(async () => {
            resolvePush({granted: true, canAskAgain: false});
        });
        expect(onPushPermissionChanged).toHaveBeenLastCalledWith(true);
        act(() => renderer.unmount());
    });

    it('keeps the newest result when two OS reads resolve out of order', async () => {
        const resolvers: ((v: any) => void)[] = [];
        mockGetNotifications.mockImplementation(() => new Promise(r => { resolvers.push(r); }));
        const onPushPermissionChanged = jest.fn();
        const ref = React.createRef<PermissionAPI>();
        let renderer!: TestRenderer.ReactTestRenderer;
        await act(async () => {
            renderer = TestRenderer.create(
                <PermissionHandler ref={ref} onPushPermissionChanged={onPushPermissionChanged}/>
            );
        });
        expect(resolvers).toHaveLength(1);

        await act(async () => {
            renderer.update(
                <PermissionHandler ref={ref} visible={true} onPushPermissionChanged={onPushPermissionChanged}/>
            );
        });
        expect(resolvers).toHaveLength(2);

        await act(async () => {
            resolvers[1]({granted: true, canAskAgain: false});
        });
        expect(onPushPermissionChanged).toHaveBeenLastCalledWith(true);

        await act(async () => {
            resolvers[0]({granted: false, canAskAgain: true});
        });
        expect(onPushPermissionChanged).not.toHaveBeenCalledWith(false);
        expect(onPushPermissionChanged).toHaveBeenLastCalledWith(true);
        act(() => renderer.unmount());
    });
});

describe('PermissionHandler.native location permission changes', () => {
    it('reports the permission once the system dialog is accepted', async () => {
        const onLocationPermissionChanged = jest.fn();
        const ref = React.createRef<PermissionAPI>();
        let renderer!: TestRenderer.ReactTestRenderer;
        await act(async () => {
            renderer = TestRenderer.create(
                <PermissionHandler ref={ref} onLocationPermissionChanged={onLocationPermissionChanged}/>
            );
        });
        expect(onLocationPermissionChanged).toHaveBeenLastCalledWith(false);

        (Location.requestForegroundPermissionsAsync as jest.Mock).mockImplementation(async () => {
            mockGetLocation.mockResolvedValue({granted: true, canAskAgain: true});
            return {granted: true, canAskAgain: true};
        });
        await act(async () => {
            await ref.current!.requestPermission(PermissionType.LOCATION);
        });

        expect(onLocationPermissionChanged).toHaveBeenLastCalledWith(true);
        act(() => renderer.unmount());
    });
});

describe('PermissionHandler.native notification settings', () => {
    const settingsButtons = (renderer: TestRenderer.ReactTestRenderer) =>
        renderer.root.findAll(node => node.props.children === 'permissions.notifications.configure'
            && typeof node.props.onPress === 'function');

    it('opens the notification settings from the button under the notifications permission', async () => {
        const {renderer} = await mountHandler('authenticated');
        const settings = () => renderer.root.findByProps({testID: 'settings'});
        expect(settings().props.visible).toBe(false);

        await act(async () => {
            settingsButtons(renderer)[0].props.onPress();
        });
        expect(settings().props.visible).toBe(true);
        act(() => renderer.unmount());
    });

    it('hides the button and the settings without a session', async () => {
        const {renderer} = await mountHandler('unauthenticated');
        expect(settingsButtons(renderer)).toHaveLength(0);
        expect(renderer.root.findAllByProps({testID: 'settings'})).toHaveLength(0);
        act(() => renderer.unmount());
    });
});

describe('PermissionHandler location sync', () => {
    const granted = {granted: true, canAskAgain: true};
    const mockGetLoggedInUser = getLoggedInUser as jest.Mock;
    const mockUpdateUserLocation = updateUserLocation as jest.Mock;

    beforeEach(() => {
        // The mocked AppState has no current state; the handler reads it on mount
        (AppState as any).currentState = 'active';
        mockGetLocation.mockResolvedValue(granted);
        (Location.getLastKnownPositionAsync as jest.Mock).mockResolvedValue({coords: {latitude: -31.6, longitude: -60.7}});
        (convertUserLocation as jest.Mock).mockReturnValue({latitude: -31.6, longitude: -60.7});
        (convertToPoint as jest.Mock).mockReturnValue([-60.7, -31.6]);
        mockGetLoggedInUser.mockResolvedValue({id: 'u1'});
        (findUserData as jest.Mock).mockResolvedValue({$id: 'u1', pendingRemoval: false});
        mockUpdateUserLocation.mockResolvedValue(true);
    });

    // Simulates the app coming back to the foreground, which rechecks permissions
    async function returnToForeground() {
        const listener = (AppState.addEventListener as jest.Mock).mock.calls.at(-1)[1];
        await act(async () => {
            listener('background');
            listener('active');
        });
        await flush();
    }

    it.each(['unknown', 'unauthenticated'] as AuthenticationState[])(
        'does not look up the user or write while authentication is %s (login screen)', async (state) => {
            await mountHandler(state);
            await flush();
            expect(mockGetLoggedInUser).not.toHaveBeenCalled();
            expect(mockUpdateUserLocation).not.toHaveBeenCalled();
        });

    it('writes only the location column once authenticated', async () => {
        await mountHandler('authenticated');
        await flush();
        expect(mockUpdateUserLocation).toHaveBeenCalledTimes(1);
        expect(mockUpdateUserLocation).toHaveBeenCalledWith('u1', [-60.7, -31.6]);
    });

    it('syncs when the session starts after mounting on the login screen', async () => {
        const {setAuth} = await mountHandler('unauthenticated');
        await flush();
        expect(mockUpdateUserLocation).not.toHaveBeenCalled();
        await setAuth('authenticated');
        await flush();
        expect(mockUpdateUserLocation).toHaveBeenCalledTimes(1);
    });

    it('throttles a successful write for ten minutes', async () => {
        await mountHandler('authenticated');
        await flush();
        await returnToForeground();
        expect(mockUpdateUserLocation).toHaveBeenCalledTimes(1);
    });

    it('retries on the next check when the write fails', async () => {
        mockUpdateUserLocation.mockResolvedValueOnce(false);
        await mountHandler('authenticated');
        await flush();
        await returnToForeground();
        expect(mockUpdateUserLocation).toHaveBeenCalledTimes(2);
    });

    it('swallows a missing session instead of leaving an unhandled rejection', async () => {
        mockGetLoggedInUser.mockRejectedValue(new Error('no session'));
        await mountHandler('authenticated');
        await flush();
        expect(mockUpdateUserLocation).not.toHaveBeenCalled();
    });

    it('does not write for an account pending removal', async () => {
        (findUserData as jest.Mock).mockResolvedValue({$id: 'u1', pendingRemoval: true});
        await mountHandler('authenticated');
        await flush();
        expect(mockUpdateUserLocation).not.toHaveBeenCalled();
    });
});
