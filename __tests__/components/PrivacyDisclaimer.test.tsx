import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {View} from 'react-native';
import PrivacyDisclaimer from '@/components/shared/PrivacyDisclaimer';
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
        Portal: passthrough,
    };
});

jest.mock('@/utils/react', () => ({
    appWidth: {mobile_inside: 380},
    customColors: {amber: '#amber', onAmber: '#onAmber'},
    fontFamily: {KANIT: 'Kanit'},
    iconSize: {SMALL: 16, SMALL_EXTRA: 12},
    routes: {LOGIN: '/login'},
    size: {FULL: '100%', CUSTOM: (n: number) => n},
    spacing: {SMALL: 4, NORMAL: 8},
    useExtendedTheme: () => ({colors: new Proxy({}, {get: () => '#000000'})}),
}));

jest.mock('expo-router', () => ({usePathname: () => '/login'}));

jest.mock('@/i18n', () => ({
    __esModule: true,
    default: {t: (key: string) => key},
}));

jest.mock('@/utils/legal', () => ({openLegalPage: jest.fn()}));

jest.mock('@/components/shared/Overlay', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').View, props, props.children);
    },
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

jest.mock('@/components/shared/KeyRow', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').View, null, props.children);
    },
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

function renderDisclaimer(setVisible = jest.fn()) {
    let renderer!: TestRenderer.ReactTestRenderer;
    act(() => {
        renderer = TestRenderer.create(<PrivacyDisclaimer visible={true} setVisible={setVisible}/>);
    });
    mounted.push(renderer);
    return renderer;
}

async function pressButton(renderer: TestRenderer.ReactTestRenderer, label: string) {
    const button = renderer.root.findAll(n => n.children.includes(label) && typeof n.props.onPress === 'function')[0];
    await act(async () => {
        await button.props.onPress();
    });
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

describe('PrivacyDisclaimer', () => {
    it('muestra los botones Entendido y Más detalles', async () => {
        const renderer = renderDisclaimer();
        expect(renderer.root.findAll(n => n.children.includes('common.actions.understood')).length).toBeGreaterThan(0);
        expect(renderer.root.findAll(n => n.children.includes('login.privacy.moreDetails')).length).toBeGreaterThan(0);
    });

    it('Entendido solo cierra el aviso sin abrir la política', async () => {
        const setVisible = jest.fn();
        const renderer = renderDisclaimer(setVisible);
        await pressButton(renderer, 'common.actions.understood');
        expect(setVisible).toHaveBeenCalledWith(false);
        expect(mockOpenLegalPage).not.toHaveBeenCalled();
    });

    it('Más detalles abre la política y cierra el aviso', async () => {
        const setVisible = jest.fn();
        const renderer = renderDisclaimer(setVisible);
        await pressButton(renderer, 'login.privacy.moreDetails');
        expect(mockOpenLegalPage).toHaveBeenCalledWith('privacy');
        expect(setVisible).toHaveBeenCalledWith(false);
    });

    it('un error al abrir la política muestra ERROR y mantiene el aviso abierto', async () => {
        const setVisible = jest.fn();
        mockOpenLegalPage.mockRejectedValue(new Error('cannot open'));
        const renderer = renderDisclaimer(setVisible);
        await pressButton(renderer, 'login.privacy.moreDetails');
        expect(mockOpenLegalPage).toHaveBeenCalledWith('privacy');
        expect(setVisible).not.toHaveBeenCalledWith(false);
        expect(lastAlertProps().visible).toBe(true);
        expect(lastAlertProps().type).toBe(InformationAlertType.ERROR);
        expect(lastAlertProps().message).toBe('common.errors.generic');
    });
});
