import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {View} from 'react-native';
import Overlay from '@/components/shared/Overlay';
import {InformationAlert, InformationAlertType} from '@/components/shared/InformationAlert';
import {useExtendedTheme} from '@/utils/react';

jest.mock('react-native-paper', () => {
    const React = require('react');
    const {View} = jest.requireActual('react-native');
    const passthrough = (props: any) => React.createElement(View, props, props.children);
    const Dialog = (props: any) =>
        React.createElement(View, {testID: 'dialog', visible: props.visible, onDismiss: props.onDismiss}, props.children);
    Dialog.Icon = passthrough;
    Dialog.Title = passthrough;
    Dialog.Content = passthrough;
    Dialog.Actions = passthrough;
    const Snackbar = (props: any) =>
        React.createElement(View, {testID: 'snackbar', theme: props.theme, visible: props.visible}, props.children);
    return {
        useTheme: () => ({colors: new Proxy({}, {get: () => '#000000'})}),
        Button: passthrough,
        Dialog,
        Icon: passthrough,
        IconButton: passthrough,
        Snackbar,
    };
});

jest.mock('@/utils/react', () => ({
    appWidth: {mobile_inside: 380},
    customColors: {amber: '#amber', onAmber: '#onAmber'},
    iconSize: {SMALL: 16, SMALL_EXTRA: 12},
    routes: {LOGIN: '/login'},
    size: {FULL: '100%', CUSTOM: (n: number) => n},
    useExtendedTheme: jest.fn(),
}));

jest.mock('@/utils/resources', () => ({
    thisOrThat: (a: any, b: any) => a ?? b,
}));

jest.mock('expo-router', () => ({usePathname: () => '/map'}));

jest.mock('@/i18n', () => ({
    __esModule: true,
    default: {t: (key: string) => key},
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

const mounted: TestRenderer.ReactTestRenderer[] = [];

function render(element: any) {
    let renderer!: TestRenderer.ReactTestRenderer;
    act(() => {
        renderer = TestRenderer.create(element);
    });
    mounted.push(renderer);
    return renderer;
}

function baseTheme() {
    return {
        colors: {
            inverseSurface: '#IS',
            inverseOnSurface: '#IOS',
            primaryContainer: '#PC',
            onPrimaryContainer: '#OPC',
            onPrimary: '#OP',
            errorContainer: '#EC',
            onErrorContainer: '#OEC',
        },
    } as any;
}

const mockUseExtendedTheme = useExtendedTheme as jest.Mock;

function snackbarTheme(renderer: TestRenderer.ReactTestRenderer) {
    return renderer.root.findByProps({testID: 'snackbar'}).props.theme;
}

beforeEach(() => {
    jest.useFakeTimers();
    jest.resetAllMocks();
    mockUseExtendedTheme.mockReturnValue(baseTheme());
});

afterEach(() => {
    for (const renderer of mounted.splice(0)) {
        act(() => renderer.unmount());
    }
    jest.useRealTimers();
});

describe('Overlay auto-dismiss timer', () => {
    it('hides the overlay after the configured duration', () => {
        const setVisible = jest.fn();
        render(<Overlay visible={true} setVisible={setVisible} duration={1000} dismissable={true} title={'t'}/>);
        act(() => {
            jest.advanceTimersByTime(999);
        });
        expect(setVisible).not.toHaveBeenCalled();
        act(() => {
            jest.advanceTimersByTime(1);
        });
        expect(setVisible).toHaveBeenCalledWith(false);
    });

    it('clears the pending timer when the overlay hides before the duration', () => {
        const setVisible = jest.fn();
        const renderer = render(
            <Overlay visible={true} setVisible={setVisible} duration={1000} dismissable={true} title={'t'}/>,
        );
        act(() => {
            jest.advanceTimersByTime(500);
        });
        act(() => {
            renderer.update(
                <Overlay visible={false} setVisible={setVisible} duration={1000} dismissable={true} title={'t'}/>,
            );
        });
        act(() => {
            jest.advanceTimersByTime(5000);
        });
        expect(setVisible).not.toHaveBeenCalled();
    });

    it('clears the pending timer on unmount', () => {
        const setVisible = jest.fn();
        const renderer = render(
            <Overlay visible={true} setVisible={setVisible} duration={1000} dismissable={true} title={'t'}/>,
        );
        act(() => {
            renderer.unmount();
        });
        mounted.pop();
        act(() => {
            jest.advanceTimersByTime(5000);
        });
        expect(setVisible).not.toHaveBeenCalled();
    });

    it('invokes the latest onDismiss through the dismiss handler', () => {
        const setVisible = jest.fn();
        const firstDismiss = jest.fn();
        const secondDismiss = jest.fn();
        const renderer = render(
            <Overlay visible={true} setVisible={setVisible} dismissable={true} title={'t'} onDismiss={firstDismiss}/>,
        );
        act(() => {
            renderer.update(
                <Overlay visible={true} setVisible={setVisible} dismissable={true} title={'t'} onDismiss={secondDismiss}/>,
            );
        });
        const dialog = renderer.root.findByProps({testID: 'dialog'});
        act(() => {
            dialog.props.onDismiss();
        });
        expect(setVisible).toHaveBeenCalledWith(false);
        expect(secondDismiss).toHaveBeenCalledTimes(1);
        expect(firstDismiss).not.toHaveBeenCalled();
    });
});

describe('InformationAlert derived theme', () => {
    it('maps each alert type to the matching MD3 colors on every render', () => {
        const renderer = render(
            <InformationAlert visible={true} setVisible={jest.fn()} type={InformationAlertType.SUCCESS} message={'m'}/>,
        );
        act(() => {
            jest.runOnlyPendingTimers();
        });
        expect(snackbarTheme(renderer).colors.inverseSurface).toBe('#PC');
        expect(snackbarTheme(renderer).colors.inverseOnSurface).toBe('#OPC');

        act(() => {
            renderer.update(
                <InformationAlert visible={true} setVisible={jest.fn()} type={InformationAlertType.ERROR} message={'m'}/>,
            );
            jest.runOnlyPendingTimers();
        });
        expect(snackbarTheme(renderer).colors.inverseSurface).toBe('#EC');
        expect(snackbarTheme(renderer).colors.inverseOnSurface).toBe('#OEC');
    });

    it('re-derives colors when the extended theme object changes', () => {
        const renderer = render(
            <InformationAlert visible={true} setVisible={jest.fn()} type={InformationAlertType.ERROR} message={'m'}/>,
        );
        mockUseExtendedTheme.mockReturnValue({
            ...baseTheme(),
            colors: {...baseTheme().colors, errorContainer: '#EC2', onErrorContainer: '#OEC2'},
        });
        act(() => {
            renderer.update(
                <InformationAlert visible={true} setVisible={jest.fn()} type={InformationAlertType.ERROR} message={'m2'}/>,
            );
        });
        expect(snackbarTheme(renderer).colors.inverseSurface).toBe('#EC2');
        expect(snackbarTheme(renderer).colors.inverseOnSurface).toBe('#OEC2');
    });
});
