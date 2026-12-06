import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import Home from '@/app/(tabs)/home';
import AnnouncementViewer from '@/components/home/AnnouncementViewer';
import {getUserZoneByLocation} from '@/services/home-service';
import {getLoggedInUser} from '@/services/auth-service';
import {AppGlobalContext} from '@/utils/react';
import {PermissionType} from '@/utils/types/shared-types';

jest.mock('expo-linking', () => ({openURL: jest.fn()}));
jest.mock('expo-image', () => ({Image: () => null}));

jest.mock('expo-router', () => {
    const React = require('react');
    return {
        useRouter: () => ({push: jest.fn()}),
        useFocusEffect: (effect: () => void) => React.useEffect(effect, [effect]),
    };
});

jest.mock('react-native-paper', () => ({
    useTheme: () => ({colors: new Proxy({}, {get: () => '#000000'})}),
    Button: () => null,
    Divider: () => null,
    Icon: () => null,
    IconButton: () => null,
    Portal: () => null,
    Surface: () => null,
}));

jest.mock('@/utils/react', () => {
    const React = require('react');
    const values = () => new Proxy({CUSTOM: (n: number) => n} as any, {get: (t: any, k: string | symbol) => t[k] ?? 8});
    return {
        AppGlobalContext: React.createContext({}),
        borderRadius: values(),
        customColors: {withOpacity: () => '#000000'},
        fontFamily: {KANIT: 'Kanit', GREAT_VIBES: 'GreatVibes'},
        fontSize: values(),
        fontWeight: {BOLD: 'bold'},
        iconSize: values(),
        routes: {},
        size: values(),
        spacing: values(),
        useExtendedTheme: () => ({colors: new Proxy({}, {get: () => '#000000'})}),
    };
});

jest.mock('@/services/home-service', () => ({getUserZoneByLocation: jest.fn()}));
jest.mock('@/services/map-service', () => ({getNextOperationalDay: jest.fn()}));
jest.mock('@/services/auth-service', () => ({getLoggedInUser: jest.fn()}));
jest.mock('@/utils/times', () => ({formatTime: jest.fn(), getDayFromDate: jest.fn()}));
jest.mock('@/utils/resources', () => ({externalWebSites: {}, getImage: jest.fn()}));
jest.mock('@/utils/legal', () => ({openLegalPage: jest.fn()}));
jest.mock('@/i18n', () => ({__esModule: true, default: {t: (key: string) => key}}));

jest.mock('@/components/shared/GlobalWrapper', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(
            React.Fragment,
            null,
            props.movedChildren.map((moved: any) =>
                React.createElement(React.Fragment, {key: moved.position}, moved.child)),
            props.children,
        );
    },
}));
jest.mock('@/components/home/AnnouncementViewer', () => ({__esModule: true, default: jest.fn(() => null)}));
jest.mock('@/components/home/CityNewViewer', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/home/AccountRemoval', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/assistant/PhotoViewer', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/RichHeader', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/CustomText', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/HorizontalView', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/ViewIcon', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/CustomDivider', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/PrivacyDisclaimer', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/InformationAlert', () => ({
    InformationAlert: () => null,
    InformationAlertType: {},
}));

const mockZone = getUserZoneByLocation as jest.Mock;
const mockViewer = AnnouncementViewer as unknown as jest.Mock;

function viewerProps() {
    return mockViewer.mock.calls[mockViewer.mock.calls.length - 1][0];
}

function screen(context: object) {
    return (
        <AppGlobalContext.Provider value={context as any}>
            <Home/>
        </AppGlobalContext.Provider>
    );
}

describe('Home location permission', () => {
    let requestPermission: jest.Mock;
    let setPendingHomeRefresh: jest.Mock;

    function context(locationGranted: boolean) {
        return {pendingHomeRefresh: false, setPendingHomeRefresh, requestPermission, locationGranted};
    }

    async function mount(locationGranted: boolean) {
        let renderer!: TestRenderer.ReactTestRenderer;
        await act(async () => {
            renderer = TestRenderer.create(screen(context(locationGranted)));
        });
        return renderer;
    }

    beforeEach(() => {
        jest.resetAllMocks();
        requestPermission = jest.fn().mockResolvedValue(false);
        setPendingHomeRefresh = jest.fn();
        mockViewer.mockReturnValue(null);
        mockZone.mockResolvedValue(null);
        (getLoggedInUser as jest.Mock).mockReturnValue(new Promise(() => {}));
    });

    it('updates the zone and announcements without a full refresh when granted', async () => {
        const renderer = await mount(false);
        expect(viewerProps().locationGranted).toBe(false);
        expect(mockZone).not.toHaveBeenCalled();

        await act(async () => {
            renderer.update(screen(context(true)));
        });

        expect(viewerProps().locationGranted).toBe(true);
        expect(viewerProps().refreshToggle).toBe(false);
        expect(mockZone).toHaveBeenCalledTimes(1);
        act(() => renderer.unmount());
    });

    it('requests the location permission only once', async () => {
        const renderer = await mount(false);
        await act(async () => {
            renderer.update(screen(context(true)));
        });

        expect(requestPermission.mock.calls.filter(([type]) => type === PermissionType.LOCATION)).toHaveLength(1);
        act(() => renderer.unmount());
    });
});
