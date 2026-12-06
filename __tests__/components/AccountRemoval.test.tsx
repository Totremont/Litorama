import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {View, Text, Pressable} from 'react-native';
import AccountRemoval from '@/components/home/AccountRemoval';
import {AppGlobalContext} from '@/utils/react';
import {requestAccountRemoval} from '@/services/account-removal-service';
import {InformationAlertType} from '@/components/shared/InformationAlert';

const mockRequestAccountRemoval = requestAccountRemoval as jest.Mock;
const mockOverlay = jest.fn();
const mockAlert = jest.fn();
const mockCustomText = jest.fn();
const mockReplace = jest.fn();

jest.mock('react-native-paper', () => {
    const React = require('react');
    const {Pressable, Text} = jest.requireActual('react-native');
    return {
        Button: (props: any) => React.createElement(
            Pressable,
            {testID: 'removal-button', onPress: props.onPress, disabled: props.disabled},
            React.createElement(Text, null, props.children),
        ),
        Portal: ({children}: any) => React.createElement(React.Fragment, null, children),
    };
});

jest.mock('@/utils/react', () => {
    const React = require('react');
    return {
        AppGlobalContext: React.createContext({}),
        routes: {LOGIN: '/login'},
        spacing: {NORMAL: 16},
        useExtendedTheme: () => ({colors: new Proxy({}, {get: () => '#000000'})}),
    };
});

jest.mock('@/components/shared/Overlay', () => ({
    __esModule: true,
    default: (props: any) => {
        mockOverlay(props);
        const React = require('react');
        const {View} = jest.requireActual('react-native');
        return React.createElement(View, {testID: 'overlay'}, props.children);
    },
}));

jest.mock('@/components/shared/InformationAlert', () => ({
    InformationAlertType: jest.requireActual('@/components/shared/InformationAlert').InformationAlertType,
    InformationAlert: (props: any) => {
        mockAlert(props);
        return null;
    },
}));

jest.mock('@/components/shared/CustomText', () => ({
    __esModule: true,
    default: (props: any) => {
        mockCustomText(props);
        const React = require('react');
        const {Text} = jest.requireActual('react-native');
        return React.createElement(Text, null, props.children);
    },
}));

jest.mock('expo-router', () => ({
    useRouter: () => ({replace: mockReplace}),
}));

jest.mock('@/i18n', () => ({
    __esModule: true,
    default: {t: (key: string, params?: any) => params ? `${key}:${JSON.stringify(params)}` : key},
}));

jest.mock('@/services/account-removal-service', () => ({
    requestAccountRemoval: jest.fn(),
}));

let tree: TestRenderer.ReactTestRenderer | null = null;
const setLoginNotice = jest.fn();
const setPushGranted = jest.fn();
const setAppBarMenuVisible = jest.fn();
const setAuthenticationState = jest.fn();

async function renderComponent(assistantProcessing = false) {
    await act(async () => {
        tree = TestRenderer.create(
            <AppGlobalContext.Provider value={{
                assistantProcessing,
                setLoginNotice,
                setPushGranted,
                setAppBarMenuVisible,
                setAuthenticationState,
            } as any}>
                <AccountRemoval/>
            </AppGlobalContext.Provider>,
        );
    });
    return tree!;
}

const overlayProps = () => mockOverlay.mock.calls.at(-1)![0];
const alertProps = () => mockAlert.mock.calls.at(-1)![0];

async function confirm(times = 1) {
    for (let i = 0; i < times; i++) {
        await act(async () => {
            overlayProps().onConfirm();
        });
    }
}

beforeEach(() => {
    jest.resetAllMocks();
    mockRequestAccountRemoval.mockResolvedValue(true);
});

afterEach(() => {
    act(() => tree?.unmount());
    tree = null;
});

describe('AccountRemoval', () => {
    it('requiere 3 confirmaciones con etiquetas y avisos progresivos', async () => {
        const renderer = await renderComponent();
        await act(async () => {
            renderer.root.findByProps({testID: 'removal-button'}).props.onPress();
        });
        expect(overlayProps().visible).toBe(true);
        expect(overlayProps().title).toBe('home.accountRemoval.title');
        expect(overlayProps().onConfirmText).toBe('home.accountRemoval.confirm:{"count":3}');

        await confirm();
        expect(mockRequestAccountRemoval).not.toHaveBeenCalled();
        expect(overlayProps().onConfirmText).toBe('home.accountRemoval.confirm:{"count":2}');
        expect(alertProps().message).toBe('home.accountRemoval.remainingPlural:{"count":2}');
        expect(alertProps().type).toBe(InformationAlertType.WARNING);

        await confirm();
        expect(mockRequestAccountRemoval).not.toHaveBeenCalled();
        expect(overlayProps().onConfirmText).toBe('home.accountRemoval.confirmFinal');
        expect(alertProps().message).toBe('home.accountRemoval.remainingSingular');

        await confirm();
        expect(mockRequestAccountRemoval).toHaveBeenCalledTimes(1);
    });

    it('muestra el texto descriptivo y el aviso irreversible en negrita', async () => {
        const renderer = await renderComponent();
        await act(async () => {
            renderer.root.findByProps({testID: 'removal-button'}).props.onPress();
        });
        const texts = renderer.root.findAllByType(Text as any).map(t => t.props.children);
        expect(texts).toContain('home.accountRemoval.description');
        expect(texts).toContain('home.accountRemoval.irreversible');
        const rendered = mockCustomText.mock.calls.map(c => c[0]);
        expect(rendered.some(p => p.children === 'home.accountRemoval.irreversible' && p.bold === true)).toBe(true);
        expect(rendered.some(p => p.children === 'home.accountRemoval.description' && !p.bold)).toBe(true);
    });

    it('un doble clic final solo envía una solicitud', async () => {
        const renderer = await renderComponent();
        let resolveRequest: (v: boolean) => void = () => {};
        mockRequestAccountRemoval.mockImplementation(() => new Promise<boolean>(r => { resolveRequest = r; }));
        await act(async () => {
            renderer.root.findByProps({testID: 'removal-button'}).props.onPress();
        });
        await confirm(2);
        await act(async () => {
            overlayProps().onConfirm();
            overlayProps().onConfirm();
        });
        expect(mockRequestAccountRemoval).toHaveBeenCalledTimes(1);
        await act(async () => {
            resolveRequest(true);
        });
    });

    it('al resolver cierra sesión informativa y navega al login', async () => {
        const renderer = await renderComponent();
        await act(async () => {
            renderer.root.findByProps({testID: 'removal-button'}).props.onPress();
        });
        await confirm(3);
        expect(setLoginNotice).toHaveBeenCalledWith('removalRequested');
        expect(setPushGranted).toHaveBeenCalledWith(false);
        expect(setAppBarMenuVisible).toHaveBeenCalledWith(false);
        expect(setAuthenticationState).toHaveBeenCalledWith('unauthenticated');
        expect(mockReplace).toHaveBeenCalledWith('/login');
    });

    it('avisa la variante cuando no se pudieron cerrar las sesiones', async () => {
        mockRequestAccountRemoval.mockResolvedValue(false);
        const renderer = await renderComponent();
        await act(async () => {
            renderer.root.findByProps({testID: 'removal-button'}).props.onPress();
        });
        await confirm(3);
        expect(setLoginNotice).toHaveBeenCalledWith('removalRequestedSessionError');
        expect(mockReplace).toHaveBeenCalledWith('/login');
    });

    it('ante un fallo mantiene el overlay con ERROR y no cierra sesión', async () => {
        mockRequestAccountRemoval.mockRejectedValue(new Error('db down'));
        const renderer = await renderComponent();
        await act(async () => {
            renderer.root.findByProps({testID: 'removal-button'}).props.onPress();
        });
        await confirm(3);
        expect(alertProps().type).toBe(InformationAlertType.ERROR);
        expect(alertProps().message).toBe('home.accountRemoval.requestError');
        expect(overlayProps().visible).toBe(true);
        expect(setLoginNotice).not.toHaveBeenCalled();
        expect(mockReplace).not.toHaveBeenCalled();
    });

    it('tras un fallo permite reintentar sin repetir las confirmaciones', async () => {
        mockRequestAccountRemoval.mockRejectedValueOnce(new Error('db down')).mockResolvedValueOnce(true);
        const renderer = await renderComponent();
        await act(async () => {
            renderer.root.findByProps({testID: 'removal-button'}).props.onPress();
        });
        await confirm(3);
        expect(alertProps().type).toBe(InformationAlertType.ERROR);
        expect(overlayProps().onConfirmText).toBe('home.accountRemoval.confirmFinal');
        await confirm();
        expect(mockRequestAccountRemoval).toHaveBeenCalledTimes(2);
        expect(setLoginNotice).toHaveBeenCalledWith('removalRequested');
    });

    it('descartar con la X reinicia el contador al reabrir', async () => {
        const renderer = await renderComponent();
        await act(async () => {
            renderer.root.findByProps({testID: 'removal-button'}).props.onPress();
        });
        await confirm();
        await act(async () => {
            overlayProps().setVisible(false);
            overlayProps().onDismiss();
        });
        expect(overlayProps().visible).toBe(false);
        await act(async () => {
            renderer.root.findByProps({testID: 'removal-button'}).props.onPress();
        });
        expect(overlayProps().onConfirmText).toBe('home.accountRemoval.confirm:{"count":3}');
        expect(mockRequestAccountRemoval).not.toHaveBeenCalled();
    });

    it('deshabilita botones y oculta la X mientras envía', async () => {
        const renderer = await renderComponent();
        mockRequestAccountRemoval.mockImplementation(() => new Promise<boolean>(() => {}));
        await act(async () => {
            renderer.root.findByProps({testID: 'removal-button'}).props.onPress();
        });
        await confirm(3);
        expect(overlayProps().confirmDisabled).toBe(true);
        expect(overlayProps().dismissable).toBe(false);
        expect(overlayProps().withDismissButton).toBe(false);
    });

    it('cancelar reinicia el contador y las alertas', async () => {
        const renderer = await renderComponent();
        await act(async () => {
            renderer.root.findByProps({testID: 'removal-button'}).props.onPress();
        });
        await confirm();
        await act(async () => {
            overlayProps().onCancel();
        });
        expect(overlayProps().visible).toBe(false);
        await act(async () => {
            renderer.root.findByProps({testID: 'removal-button'}).props.onPress();
        });
        expect(overlayProps().onConfirmText).toBe('home.accountRemoval.confirm:{"count":3}');
        expect(mockRequestAccountRemoval).not.toHaveBeenCalled();
    });

    it('deshabilita el botón mientras el asistente procesa', async () => {
        const renderer = await renderComponent(true);
        expect(renderer.root.findByProps({testID: 'removal-button'}).props.disabled).toBe(true);
    });
});
