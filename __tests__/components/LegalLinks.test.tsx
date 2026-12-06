import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {SiteViewer} from '@/app/(tabs)/home';
import {openLegalPage} from '@/utils/legal';
import {InformationAlertType} from '@/components/shared/InformationAlert';

const mockAlert = jest.fn();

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
    };
});

jest.mock('@/utils/react', () => ({
    AppGlobalContext: require('react').createContext({}),
    appWidth: {mobile_inside: 380},
    borderRadius: {NORMAL: 4, SMALL: 2, FULL: 999},
    customColors: {withOpacity: () => '#000000'},
    fontFamily: {KANIT: 'Kanit', GREAT_VIBES: 'GreatVibes'},
    fontSize: {CUSTOM: (n: number) => n},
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
jest.mock('@/utils/times', () => ({formatTime: jest.fn(), getDayFromDate: jest.fn()}));
jest.mock('@/utils/resources', () => ({getImage: jest.fn(() => null), actionByPlatform: (a: any) => a()}));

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

jest.mock('@/components/shared/RichHeader', () => ({
    __esModule: true,
    default: () => null,
}));

jest.mock('@/components/shared/ViewIcon', () => ({
    __esModule: true,
    default: () => null,
}));

jest.mock('@/components/shared/CustomDivider', () => ({
    __esModule: true,
    default: () => null,
}));

jest.mock('@/components/shared/PrivacyDisclaimer', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').View, {testID: 'privacy', visible: props.visible});
    },
}));

jest.mock('@/components/home/CityNewViewer', () => ({
    __esModule: true,
    default: () => null,
}));

jest.mock('@/components/home/AnnouncementViewer', () => ({
    __esModule: true,
    default: () => null,
}));

jest.mock('@/components/home/AccountRemoval', () => ({
    __esModule: true,
    default: () => null,
}));

jest.mock('@/components/assistant/PhotoViewer', () => ({
    __esModule: true,
    default: () => null,
}));

jest.mock('@/components/shared/GlobalWrapper', () => ({
    __esModule: true,
    default: () => null,
}));

jest.mock('@/components/shared/InformationAlert', () => {
    const actual = jest.requireActual('@/components/shared/InformationAlert');
    return {
        ...actual,
        InformationAlert: (props: any) => {
            mockAlert(props);
            return null;
        },
    };
});

const mockOpenLegalPage = openLegalPage as jest.Mock;

const mounted: TestRenderer.ReactTestRenderer[] = [];

function renderSiteViewer() {
    let renderer!: TestRenderer.ReactTestRenderer;
    act(() => {
        renderer = TestRenderer.create(<SiteViewer/>);
    });
    mounted.push(renderer);
    return renderer;
}

beforeEach(() => {
    jest.resetAllMocks();
    mockOpenLegalPage.mockResolvedValue(undefined);
});

afterEach(() => {
    for (const renderer of mounted.splice(0)) {
        act(() => renderer.unmount());
    }
});

function lastAlertProps() {
    return mockAlert.mock.calls[mockAlert.mock.calls.length - 1][0];
}

describe('SiteViewer - enlaces legales', () => {
    it('el botón de términos abre la página legal correspondiente', async () => {
        const renderer = renderSiteViewer();
        const termsButton = renderer.root.findAll(n =>
            n.children.includes('home.sites.terms') && typeof n.props.onPress === 'function')[0];
        expect(termsButton).toBeTruthy();
        expect(termsButton.props.icon).toBe('file-document-outline');
        await act(async () => {
            await termsButton.props.onPress();
        });
        expect(mockOpenLegalPage).toHaveBeenCalledWith('terms');
    });

    it('el botón de privacidad abre el resumen de privacidad', () => {
        const renderer = renderSiteViewer();
        const privacy = () => renderer.root.findByProps({testID: 'privacy'});
        expect(privacy().props.visible).toBe(false);
        const privacyButton = renderer.root.findAll(n =>
            n.children.includes('home.sites.privacy') && typeof n.props.onPress === 'function')[0];
        act(() => {
            privacyButton.props.onPress();
        });
        expect(privacy().props.visible).toBe(true);
        expect(mockOpenLegalPage).not.toHaveBeenCalled();
    });

    it('no muestra el botón de repositorio', async () => {
        const renderer = renderSiteViewer();
        expect(renderer.root.findAll(n => n.children.includes('home.sites.repository')).length).toBe(0);
        expect(renderer.root.findAllByProps({icon: 'github'}).length).toBe(0);
    });

    it('un error al abrir la página muestra un ERROR', async () => {
        mockOpenLegalPage.mockRejectedValue(new Error('cannot open'));
        const renderer = renderSiteViewer();
        const termsButton = renderer.root.findAll(n =>
            n.children.includes('home.sites.terms') && typeof n.props.onPress === 'function')[0];
        await act(async () => {
            await termsButton.props.onPress();
        });
        expect(lastAlertProps().visible).toBe(true);
        expect(lastAlertProps().type).toBe(InformationAlertType.ERROR);
        expect(lastAlertProps().message).toBe('common.errors.generic');
    });
});
