import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {View, Text, Pressable} from 'react-native';
import LogIn from '@/app/login';
import {AppGlobalContext} from '@/utils/react';
import {
    closeCurrentSession,
    createUserData,
    getLoggedInUser,
    signInAsAnonymous,
    startLoginProcess,
} from '@/services/auth-service';
import {closeAccountSessions} from '@/services/account-removal-service';
import {
    AccountBlockedError,
    AccountPendingRemovalError,
    LoggedUserNotFoundError,
    UserDataCreationError,
} from '@/utils/exceptions/exceptions';
import {InformationAlertType} from '@/components/shared/InformationAlert';

const mockGetLoggedInUser = getLoggedInUser as jest.Mock;
const mockCreateUserData = createUserData as jest.Mock;
const mockSignInAsAnonymous = signInAsAnonymous as jest.Mock;
const mockStartLoginProcess = startLoginProcess as jest.Mock;
const mockCloseAccountSessions = closeAccountSessions as jest.Mock;
const mockCloseCurrentSession = closeCurrentSession as jest.Mock;
const mockReplace = jest.fn();
const mockAlert = jest.fn();

jest.mock('react-native-paper', () => {
    const React = require('react');
    const {Pressable, Text, View} = jest.requireActual('react-native');
    return {
        Button: (props: any) => React.createElement(
            Pressable,
            {testID: 'paper-button', onPress: props.onPress, disabled: props.disabled},
            React.createElement(Text, null, props.children),
        ),
        useTheme: () => ({colors: new Proxy({}, {get: () => '#000000'})}),
        Icon: () => null,
        Portal: ({children}: any) => React.createElement(React.Fragment, null, children),
        Surface: (props: any) => React.createElement(View, props, props.children),
    };
});

jest.mock('@/utils/react', () => {
    const React = require('react');
    return {
        AppGlobalContext: React.createContext({}),
        appWidth: {mobile: 650},
        borderRadius: {SMALL: 8},
        fontFamily: {GREAT_VIBES: 'GreatVibes', KANIT: 'Kanit'},
        fontSize: {CUSTOM: (n: number) => n},
        iconSize: {SMALL: 16, CUSTOM: (n: number) => n},
        routes: {HOME: '/home', LOGIN: '/login'},
        size: {FULL: '100%', CUSTOM: (n: number) => n},
        spacing: {NORMAL: 16, SMALL: 8, LONG: 24, CUSTOM: (n: number) => n},
        useExtendedTheme: () => ({colors: new Proxy({}, {get: () => '#000000'})}),
    };
});

jest.mock('@/utils/resources', () => ({
    actionByPlatform: (native: () => any) => native(),
    getImage: () => 'img',
}));

jest.mock('@/services/auth-service', () => ({
    closeCurrentSession: jest.fn(),
    createUserData: jest.fn(),
    getLoggedInUser: jest.fn(),
    signInAsAnonymous: jest.fn(),
    startLoginProcess: jest.fn(),
}));

jest.mock('@/services/account-removal-service', () => ({
    closeAccountSessions: jest.fn(),
}));

jest.mock('expo-web-browser', () => ({
    maybeCompleteAuthSession: jest.fn(),
    warmUpAsync: jest.fn(),
    coolDownAsync: jest.fn(),
}));

jest.mock('expo-router', () => ({
    useRouter: () => ({replace: mockReplace}),
}));

jest.mock('expo-image', () => ({Image: () => null}));
jest.mock('react-native-safe-area-context', () => ({useSafeAreaInsets: () => ({top: 0, bottom: 0, left: 0, right: 0})}));

jest.mock('@/i18n', () => ({
    __esModule: true,
    default: {t: (key: string) => key},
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
        const React = require('react');
        const {Text} = jest.requireActual('react-native');
        return React.createElement(Text, null, props.children);
    },
}));

jest.mock('@/components/shared/CustomLoading', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/PrivacyDisclaimer', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/CustomDivider', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/HorizontalView', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        const {View} = jest.requireActual('react-native');
        return React.createElement(View, props, props.children);
    },
}));

let tree: TestRenderer.ReactTestRenderer | null = null;
const setAuthenticationState = jest.fn();
const setLoginNotice = jest.fn();

async function renderLogin(loginNotice: any = null) {
    await act(async () => {
        tree = TestRenderer.create(
            <AppGlobalContext.Provider value={{setAuthenticationState, loginNotice, setLoginNotice} as any}>
                <LogIn/>
            </AppGlobalContext.Provider>,
        );
    });
    await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 0));
    });
    return tree!;
}

const alertProps = () => mockAlert.mock.calls.at(-1)![0];

async function pressButtonWithText(text: string) {
    const button = tree!.root.findAllByProps({testID: 'paper-button'})
        .find(b => b.findAllByType(Text as any).some(t => t.props.children === text));
    expect(button).toBeDefined();
    await act(async () => {
        await button!.props.onPress();
    });
}

beforeEach(() => {
    jest.resetAllMocks();
    mockGetLoggedInUser.mockRejectedValue(new LoggedUserNotFoundError());
    mockCloseAccountSessions.mockResolvedValue(true);
});

afterEach(() => {
    act(() => tree?.unmount());
    tree = null;
});

describe('LogIn - avisos de contexto', () => {
    it('muestra INFO solicitada por removalRequested sin autenticar automáticamente', async () => {
        await renderLogin('removalRequested');
        expect(mockGetLoggedInUser).not.toHaveBeenCalled();
        expect(setLoginNotice).toHaveBeenCalledWith(null);
        expect(alertProps().type).toBe(InformationAlertType.INFO);
        expect(alertProps().message).toBe('login.removal.requested');
        expect(alertProps().visible).toBe(true);
    });

    it('agrega el aviso de sesiones a la variante removalRequestedSessionError', async () => {
        await renderLogin('removalRequestedSessionError');
        expect(mockGetLoggedInUser).not.toHaveBeenCalled();
        expect(alertProps().type).toBe(InformationAlertType.INFO);
        expect(alertProps().message).toContain('login.removal.requested');
        expect(alertProps().message).toContain('login.removal.sessionsFailed');
    });

    it('muestra ERROR para removalPending', async () => {
        await renderLogin('removalPending');
        expect(alertProps().type).toBe(InformationAlertType.ERROR);
        expect(alertProps().message).toBe('login.errors.pendingRemoval');
    });

    it('muestra ERROR para userDataError', async () => {
        await renderLogin('userDataError');
        expect(alertProps().type).toBe(InformationAlertType.ERROR);
        expect(alertProps().message).toBe('login.errors.userDataCreation');
    });

    it('el aviso no vuelve a aparecer tras cambiar de estado', async () => {
        await renderLogin('removalRequested');
        await act(async () => {
            tree!.update(
                <AppGlobalContext.Provider value={{setAuthenticationState, loginNotice: null, setLoginNotice} as any}>
                    <LogIn/>
                </AppGlobalContext.Provider>,
            );
        });
        expect(alertProps().type).toBe(InformationAlertType.INFO);
    });
});

describe('LogIn - flujo de autenticación', () => {
    it('autentica y navega a home cuando el usuario y sus datos son válidos', async () => {
        mockGetLoggedInUser.mockResolvedValue({id: 'u1', isAnonymous: false});
        mockCreateUserData.mockResolvedValue(undefined);
        await renderLogin();
        expect(setAuthenticationState).toHaveBeenCalledWith('authenticated');
        expect(mockReplace).toHaveBeenCalledWith('/home');
    });

    it('muestra ERROR pendiente y cierra sesiones cuando createUserData rechaza con pendingRemoval', async () => {
        mockGetLoggedInUser.mockResolvedValue({id: 'u1', isAnonymous: false});
        mockCreateUserData.mockRejectedValue(new AccountPendingRemovalError());
        await renderLogin();
        expect(mockReplace).not.toHaveBeenCalledWith('/home');
        expect(mockCloseAccountSessions).toHaveBeenCalled();
        expect(alertProps().type).toBe(InformationAlertType.ERROR);
        expect(alertProps().message).toBe('login.errors.pendingRemoval');
    });

    it('muestra ERROR bloqueada cuando getLoggedInUser rechaza con AccountBlockedError', async () => {
        mockGetLoggedInUser.mockRejectedValue(new AccountBlockedError());
        await renderLogin();
        expect(mockReplace).not.toHaveBeenCalled();
        expect(alertProps().type).toBe(InformationAlertType.ERROR);
        expect(alertProps().message).toBe('login.errors.blocked');
    });

    it('cierra la sesión y muestra ERROR cuando createUserData rechaza con UserDataCreationError', async () => {
        mockGetLoggedInUser.mockResolvedValue({id: 'u1', isAnonymous: false});
        mockCreateUserData.mockRejectedValue(new UserDataCreationError());
        await renderLogin();
        expect(mockCloseCurrentSession).toHaveBeenCalled();
        expect(setAuthenticationState).toHaveBeenCalledWith('unauthenticated');
        expect(mockReplace).not.toHaveBeenCalledWith('/home');
        expect(alertProps().type).toBe(InformationAlertType.ERROR);
        expect(alertProps().message).toBe('login.errors.userDataCreation');
    });

    it('muestra el ERROR de creación aunque el cierre de sesión falle', async () => {
        mockGetLoggedInUser.mockResolvedValue({id: 'u1', isAnonymous: false});
        mockCreateUserData.mockRejectedValue(new UserDataCreationError());
        mockCloseCurrentSession.mockRejectedValue(new Error('logout failed'));
        await renderLogin();
        expect(alertProps().type).toBe(InformationAlertType.ERROR);
        expect(alertProps().message).toBe('login.errors.userDataCreation');
    });

    it('muestra ERROR pendiente sin entrar a home aunque el cierre de sesiones falle', async () => {
        mockGetLoggedInUser.mockResolvedValue({id: 'u1', isAnonymous: false});
        mockCreateUserData.mockRejectedValue(new AccountPendingRemovalError());
        mockCloseAccountSessions.mockResolvedValue(false);
        await renderLogin();
        expect(mockReplace).not.toHaveBeenCalledWith('/home');
        expect(alertProps().type).toBe(InformationAlertType.ERROR);
        expect(alertProps().message).toBe('login.errors.pendingRemoval');
        expect(setAuthenticationState).toHaveBeenCalledWith('unauthenticated');
    });

    it('deshabilita las opciones mientras se cierran las sesiones previas', async () => {
        let resolveClose: (v: boolean) => void = () => {};
        mockCloseAccountSessions.mockImplementation(() => new Promise<boolean>(r => { resolveClose = r; }));
        mockGetLoggedInUser.mockResolvedValue({id: 'u1', isAnonymous: false});
        mockCreateUserData.mockRejectedValue(new AccountPendingRemovalError());
        await renderLogin();
        await act(async () => {
            await new Promise(resolve => setTimeout(resolve, 0));
        });
        expect(mockCloseAccountSessions).toHaveBeenCalled();
        const optionButtons = () => tree!.root.findAllByProps({testID: 'paper-button'})
            .filter(b => 'disabled' in b.props && b.findAllByType(Text as any).some(t =>
                t.props.children === 'login.options.google' || t.props.children === 'login.options.anonymous'));
        expect(optionButtons().length).toBe(2);
        expect(optionButtons().every(b => b.props.disabled === true)).toBe(true);
        await act(async () => {
            resolveClose(true);
        });
        expect(alertProps().message).toBe('login.errors.pendingRemoval');
        expect(optionButtons().every(b => b.props.disabled === false)).toBe(true);
    });

    it('un usuario nuevo tras eliminación crea datos y entra', async () => {
        mockGetLoggedInUser.mockResolvedValue({id: 'u2', isAnonymous: false});
        mockCreateUserData.mockResolvedValue(undefined);
        await renderLogin();
        expect(mockCreateUserData).toHaveBeenCalledWith({id: 'u2', isAnonymous: false});
        expect(mockReplace).toHaveBeenCalledWith('/home');
    });

    it('un login manual con cuenta bloqueada no reintenta OAuth', async () => {
        await renderLogin();
        mockGetLoggedInUser.mockRejectedValue(new AccountBlockedError());
        await pressButtonWithText('login.options.google');
        expect(mockStartLoginProcess).not.toHaveBeenCalled();
        expect(alertProps().message).toBe('login.errors.blocked');
    });

    it('un login manual sin usuario inicia el proceso OAuth', async () => {
        await renderLogin();
        mockStartLoginProcess.mockResolvedValue(null);
        await pressButtonWithText('login.options.google');
        expect(mockStartLoginProcess).toHaveBeenCalled();
    });

    it('deshabilita las opciones mientras procesa el login con Google e ignora un segundo toque', async () => {
        await renderLogin();
        let resolveLogin: (v: null) => void = () => {};
        mockStartLoginProcess.mockImplementation(() => new Promise(r => { resolveLogin = r; }));
        const optionButtons = () => tree!.root.findAllByProps({testID: 'paper-button'})
            .filter(b => 'disabled' in b.props && b.findAllByType(Text as any).some(t =>
                t.props.children === 'login.options.google' || t.props.children === 'login.options.anonymous'));
        const googleButton = optionButtons().find(b => b.findAllByType(Text as any)
            .some(t => t.props.children === 'login.options.google'))!;
        const onPress = googleButton.props.onPress;

        await act(async () => {
            void onPress();
            void onPress();
            await new Promise(resolve => setTimeout(resolve, 0));
        });
        expect(mockStartLoginProcess).toHaveBeenCalledTimes(1);
        expect(optionButtons().every(b => b.props.disabled === true)).toBe(true);

        await act(async () => {
            resolveLogin(null);
        });
        expect(alertProps().type).toBe(InformationAlertType.ERROR);
        expect(optionButtons().every(b => b.props.disabled === false)).toBe(true);
    });
});

describe('LogIn - entrada sin cuenta', () => {
    const oldAnon = {id: 'old-anon', isAnonymous: true};
    const newAnon = {id: 'new-anon', isAnonymous: true};

    it('una cuenta anónima pendiente se cierra en silencio al montar y no entra a home', async () => {
        mockGetLoggedInUser.mockResolvedValue(oldAnon);
        mockCreateUserData.mockRejectedValue(new AccountPendingRemovalError());
        await renderLogin();
        expect(mockCloseAccountSessions).toHaveBeenCalled();
        expect(mockReplace).not.toHaveBeenCalledWith('/home');
        expect(mockAlert.mock.calls.every(c => c[0].message !== 'login.errors.pendingRemoval')).toBe(true);
        expect(mockSignInAsAnonymous).not.toHaveBeenCalled();
    });

    it('crea una cuenta anónima nueva al pulsar cuando la anterior está pendiente', async () => {
        mockGetLoggedInUser.mockResolvedValue(oldAnon);
        mockCreateUserData.mockRejectedValue(new AccountPendingRemovalError());
        await renderLogin();

        mockGetLoggedInUser.mockReset();
        mockGetLoggedInUser.mockResolvedValueOnce(oldAnon).mockResolvedValue(newAnon);
        mockCreateUserData.mockReset();
        mockCreateUserData
            .mockRejectedValueOnce(new AccountPendingRemovalError())
            .mockResolvedValue(undefined);
        mockSignInAsAnonymous.mockResolvedValue(newAnon);
        await pressButtonWithText('login.options.anonymous');
        expect(mockSignInAsAnonymous).toHaveBeenCalledTimes(1);
        expect(mockSignInAsAnonymous).toHaveBeenCalledWith(true);
        expect(mockAlert.mock.calls.every(c => c[0].message !== 'login.errors.pendingRemoval')).toBe(true);
        await act(async () => {
            await new Promise(resolve => setTimeout(resolve, 0));
        });
        expect(mockReplace).toHaveBeenCalledWith('/home');
    });

    it('sin sesión previa crea una cuenta anónima con el valor por defecto', async () => {
        mockSignInAsAnonymous.mockResolvedValue(newAnon);
        await renderLogin();
        mockGetLoggedInUser.mockReset();
        mockGetLoggedInUser
            .mockRejectedValueOnce(new LoggedUserNotFoundError())
            .mockResolvedValue(newAnon);
        mockCreateUserData.mockResolvedValue(undefined);
        await pressButtonWithText('login.options.anonymous');
        expect(mockSignInAsAnonymous).toHaveBeenCalledWith();
        await act(async () => {
            await new Promise(resolve => setTimeout(resolve, 0));
        });
        expect(mockReplace).toHaveBeenCalledWith('/home');
    });

    it('reutiliza una sesión anónima sana sin crear otra cuenta', async () => {
        mockGetLoggedInUser.mockResolvedValue(oldAnon);
        mockCreateUserData.mockResolvedValue(undefined);
        await renderLogin();
        expect(mockSignInAsAnonymous).not.toHaveBeenCalled();
        expect(mockReplace).toHaveBeenCalledWith('/home');
    });

    it('una cuenta registrada pendiente muestra ERROR sin crear anónimas', async () => {
        mockGetLoggedInUser.mockRejectedValue(new LoggedUserNotFoundError());
        await renderLogin();
        mockGetLoggedInUser.mockReset();
        mockGetLoggedInUser.mockResolvedValue({id: 'u1', isAnonymous: false});
        mockCreateUserData.mockRejectedValue(new AccountPendingRemovalError());
        await pressButtonWithText('login.options.anonymous');
        expect(mockSignInAsAnonymous).not.toHaveBeenCalled();
        expect(alertProps().type).toBe(InformationAlertType.ERROR);
        expect(alertProps().message).toBe('login.errors.pendingRemoval');
        expect(mockReplace).not.toHaveBeenCalledWith('/home');
    });

    it('una cuenta bloqueada previa se reemplaza por una anónima nueva al pulsar', async () => {
        await renderLogin();
        mockGetLoggedInUser.mockReset();
        mockGetLoggedInUser.mockRejectedValueOnce(new AccountBlockedError())
            .mockResolvedValue(newAnon);
        mockCreateUserData.mockResolvedValue(undefined);
        mockSignInAsAnonymous.mockResolvedValue(newAnon);
        await pressButtonWithText('login.options.anonymous');
        expect(mockSignInAsAnonymous).toHaveBeenCalledWith(true);
        await act(async () => {
            await new Promise(resolve => setTimeout(resolve, 0));
        });
        expect(mockReplace).toHaveBeenCalledWith('/home');
        expect(mockAlert.mock.calls.every(c => c[0].message !== 'login.errors.blocked')).toBe(true);
    });

    it('cierra la sesión anónima y muestra ERROR cuando sus datos no se pueden crear', async () => {
        mockGetLoggedInUser.mockResolvedValue(oldAnon);
        mockCreateUserData.mockRejectedValue(new UserDataCreationError());
        await renderLogin();
        await pressButtonWithText('login.options.anonymous');
        expect(mockCloseCurrentSession).toHaveBeenCalled();
        expect(mockSignInAsAnonymous).not.toHaveBeenCalled();
        expect(alertProps().type).toBe(InformationAlertType.ERROR);
        expect(alertProps().message).toBe('login.errors.userDataCreation');
    });

    it('un error de red en la consulta no crea cuentas y muestra ERROR genérico', async () => {
        await renderLogin();
        mockGetLoggedInUser.mockReset();
        mockGetLoggedInUser.mockRejectedValue(new Error('network down'));
        await pressButtonWithText('login.options.anonymous');
        expect(mockSignInAsAnonymous).not.toHaveBeenCalled();
        expect(alertProps().type).toBe(InformationAlertType.ERROR);
        expect(alertProps().message).toBe('login.errors.generic');
    });

    it('un fallo al crear la cuenta anónima muestra ERROR y habilita reintentar', async () => {
        mockSignInAsAnonymous.mockResolvedValue(null);
        await renderLogin();
        await pressButtonWithText('login.options.anonymous');
        expect(alertProps().type).toBe(InformationAlertType.ERROR);
        expect(alertProps().message).toBe('login.errors.login');
        expect(mockReplace).not.toHaveBeenCalled();
    });
});
