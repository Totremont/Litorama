import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import About from '@/components/shared/About';
import {openLegalPage} from '@/utils/legal';
import {InformationAlertType} from '@/components/shared/InformationAlert';
import i18n from '@/i18n';

const mockAlert = jest.fn();

jest.mock('react-native-paper', () => {
    const React = require('react');
    const {View} = jest.requireActual('react-native');
    const passthrough = (props: any) => React.createElement(View, props, props.children);
    return {
        useTheme: () => ({colors: new Proxy({}, {get: () => '#000000'})}),
        Button: passthrough,
        Divider: passthrough,
        IconButton: passthrough,
        Portal: passthrough,
    };
});

jest.mock('@/utils/react', () => ({
    borderRadius: {NORMAL: 4},
    fontFamily: {GREAT_VIBES: 'GreatVibes'},
    fontSize: {CUSTOM: (n: number) => n},
    spacing: {SMALL: 4, SMALL_EXTRA: 6, NORMAL: 8},
}));

jest.mock('@/components/shared/Overlay', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return props.visible
            ? React.createElement(jest.requireActual('react-native').View, null, props.children)
            : null;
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

jest.mock('@/i18n', () => ({
    __esModule: true,
    default: {t: (key: string) => key},
}));

jest.mock('expo-router', () => ({
    useRouter: () => ({push: jest.fn(), replace: jest.fn()}),
}));

jest.mock('expo-linking', () => ({openURL: jest.fn()}));

jest.mock('@/utils/resources', () => ({
    externalWebSites: {author: {github: 'https://github.test', linkedin: 'https://linkedin.test'}},
}));

jest.mock('@/utils/legal', () => ({openLegalPage: jest.fn()}));

jest.mock('expo-constants', () => ({__esModule: true, default: {expoConfig: {version: '9.9.9'}}}));

const mockOpenLegalPage = openLegalPage as jest.Mock;

function render(setVisible: jest.Mock) {
    let renderer!: TestRenderer.ReactTestRenderer;
    act(() => {
        renderer = TestRenderer.create(<About visible={true} setVisible={setVisible}/>);
    });
    return renderer;
}

const moreDetailsButton = (renderer: TestRenderer.ReactTestRenderer) =>
    renderer.root.findAll(n => n.children.includes('shared.about.moreDetails') && typeof n.props.onPress === 'function')[0];

beforeEach(() => {
    jest.resetAllMocks();
    mockOpenLegalPage.mockResolvedValue(undefined);
});

describe('About', () => {
    it('opens the about page from Más detalles and closes the overlay', async () => {
        const setVisible = jest.fn();
        const renderer = render(setVisible);
        await act(async () => {
            await moreDetailsButton(renderer).props.onPress();
        });
        expect(mockOpenLegalPage).toHaveBeenCalledWith('about');
        expect(setVisible).toHaveBeenCalledWith(false);
    });

    it('shows an error and stays open when the page cannot be opened', async () => {
        mockOpenLegalPage.mockRejectedValue(new Error('cannot open'));
        const setVisible = jest.fn();
        const renderer = render(setVisible);
        await act(async () => {
            await moreDetailsButton(renderer).props.onPress();
        });
        expect(setVisible).not.toHaveBeenCalled();
        const lastAlert = mockAlert.mock.calls[mockAlert.mock.calls.length - 1][0];
        expect(lastAlert.visible).toBe(true);
        expect(lastAlert.type).toBe(InformationAlertType.ERROR);
    });

    it('shows the version from the app config', () => {
        const tSpy = jest.spyOn(i18n, 't');
        render(jest.fn());
        expect(tSpy).toHaveBeenCalledWith('shared.about.version', {version: '9.9.9'});
        tSpy.mockRestore();
    });

    it('no longer offers the privacy summary', () => {
        const renderer = render(jest.fn());
        expect(renderer.root.findAll(n => n.children.includes('shared.about.privacy')).length).toBe(0);
    });
});
