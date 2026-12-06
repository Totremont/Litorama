import {DarkTheme, DefaultTheme, ErrorBoundaryProps, SplashScreen, Stack, ThemeProvider, usePathname, useRouter} from "expo-router";
import Head from "expo-router/head";
import {PaperProvider} from "react-native-paper";
import * as themes from "@/utils/theming/themes";
import {useFonts} from "expo-font";
import {useCallback, useContext, useEffect, useMemo, useRef, useState} from "react";
import asyncStorage from "@react-native-async-storage/async-storage";
import {AppTheme, PermissionType} from "@/utils/types/shared-types";
import AppErrorView from "../components/errors/AppErrorView";
import {AppGlobalContext, AuthenticationState, LoginNotice, routes, size} from "@/utils/react";
import {
    EntityParsingError,
    LoggedUserNotFoundError,
    RecoverableError,
    UserDataNotFoundError,
} from "@/utils/exceptions/exceptions";
import {BackHandler, Platform, StyleSheet, useColorScheme, View} from "react-native";
import {closeCurrentSession} from "@/services/auth-service";
import NotificationHandler from "@/components/shared/NotificationHandler";
import {NavigationBar} from 'expo-navigation-bar';
import {StatusBar} from 'expo-status-bar';
import PermissionHandler, {PermissionAPI} from "@/components/shared/PermissionHandler";
import i18n from "@/i18n";

const THEME_KEY = 'huella_eco_theme';

const PAGE_TITLE_KEYS: Record<string, string> = {
    '/': 'app.pageTitles.login',
    '/login': 'app.pageTitles.login',
    '/home': 'app.pageTitles.home',
    '/map': 'app.pageTitles.map',
    '/assistant': 'app.pageTitles.assistant',
    '/_sitemap': 'app.pageTitles.sitemap',
};

// Keep SplashScreen until fonts are loaded
SplashScreen.preventAutoHideAsync();

// 'Retry' attempts to re-render the page
export function ErrorBoundary({error, retry}: ErrorBoundaryProps) {
    const router = useRouter();
    const {setAuthenticationState} = useContext(AppGlobalContext);
    if (error instanceof RecoverableError) {
        if (error instanceof LoggedUserNotFoundError) {
            return (
                <AppErrorView
                    title={i18n.t('app.errorBoundary.unknownUserTitle')}
                    message={i18n.t('app.errorBoundary.unknownUserMessage')}
                    buttonText={i18n.t('app.errorBoundary.login')}
                    onButtonPress={() => {
                        setAuthenticationState('unauthenticated');
                        router.replace(routes.LOGIN);
                    }}
                />
            )
        }
        if (error instanceof UserDataNotFoundError) {
            return (
                <AppErrorView
                    title={i18n.t('app.errorBoundary.invalidUserTitle')}
                    message={i18n.t('app.errorBoundary.invalidUserMessage')}
                    buttonText={i18n.t('app.errorBoundary.login')}
                    onButtonPress={async () => {
                        await closeCurrentSession();
                        setAuthenticationState('unauthenticated');
                        router.dismissTo(routes.LOGIN)
                    }}
                />
            )
        } else {
            return (
                <AppErrorView
                    message={i18n.t('app.errorBoundary.genericMessage')}
                    buttonText={i18n.t('app.errorBoundary.reload')}
                    onButtonPress={retry}
                    includeReportButton={true}
                    secondaryButton={Platform.OS === 'web' ? undefined : {
                        text: i18n.t('app.errorBoundary.close'),
                        onPress: BackHandler.exitApp
                    }}
                />
            )
        }
    }
    if (error instanceof EntityParsingError) {
        return (
            <AppErrorView
                title={i18n.t('app.errorBoundary.invalidDataTitle')}
                message={i18n.t('app.errorBoundary.invalidDataMessage')}
                includeReportButton={true}
            />
        )
    } else {
        // Everything else is treated as Unrecoverable
        return (
            <AppErrorView includeReportButton={true}/>
        )
    }
}

export default function RootLayout() {
    const [loaded, error] = useFonts({
        'Kanit-Regular': require('../assets/fonts/Kanit-Regular.ttf'),
        'material-community': require('../assets/fonts/MaterialCommunityIcons.ttf'),
        'Great-Vibes': require('../assets/fonts/GreatVibes-Regular.ttf'),
        'AlexBrush-Regular': require('../assets/fonts/AlexBrush-Regular.ttf'),
    });
    const colorScheme = useColorScheme();
    const systemTheme = colorScheme === 'dark' ? AppTheme.DARK : AppTheme.LIGHT;
    // The static web export always renders the light theme; the first client
    // render must match it so hydration does not keep stale light styles.
    const initialTheme = Platform.OS === 'web' ? AppTheme.LIGHT : systemTheme;

    const [appTheme, setAppTheme] = useState(initialTheme);
    const [theme, setTheme] = useState(initialTheme === AppTheme.LIGHT ? themes.LIGHT : themes.DARK)
    const [authenticationState, setAuthenticationState] = useState<AuthenticationState>('unknown');
    const [pushGranted, setPushGranted] = useState(false);
    const [pushChecked, setPushChecked] = useState(false);
    const [locationGranted, setLocationGranted] = useState(false);
    const [permissionVisible, setPermissionVisible] = useState(false);
    const permissionRef = useRef<PermissionAPI | null>(null);
    const themeInitialized = useRef(false);

    const styles = useMemo(() => StyleSheet.create({
        root: {
            width: size.FULL,
            height: size.FULL,
            backgroundColor: theme.colors.surface,
            alignItems: 'stretch',
        }
    }), [theme.colors.surface]);

    // Without this, navigators fall back to React Navigation's light background
    const navigationTheme = useMemo(() => {
        const base = theme.dark ? DarkTheme : DefaultTheme;
        return {...base, colors: {...base.colors, background: theme.colors.background ?? base.colors.background}};
    }, [theme.dark, theme.colors.background]);

    const applyTheme = useCallback((nextTheme: AppTheme) => {
        setAppTheme(nextTheme);
        setTheme(nextTheme === AppTheme.LIGHT ? themes.LIGHT : themes.DARK)
    }, []);

    const switchTheme = useCallback((nextTheme: AppTheme) => {
        applyTheme(nextTheme);
        void asyncStorage.setItem(THEME_KEY, `${nextTheme}`);
    }, [applyTheme]);

    const requestPermission = useCallback(async (type: PermissionType) => {
        if (!permissionRef.current) {
            return false;
        }
        return permissionRef.current.requestPermission(type);
    }, []);

    const togglePermissionVisibility = useCallback(() => {
        setPermissionVisible(prev => !prev);
    }, []);

    const onPushPermissionChanged = useCallback((granted: boolean | null) => {
        if (granted === null) {
            setPushChecked(false);
            return;
        }
        setPushGranted(granted);
        setPushChecked(true);
    }, []);

    const pathname = usePathname();

    const [appBarMenuVisible, setAppBarMenuVisible] = useState(false);

    const [pendingHomeRefresh, setPendingHomeRefresh] = useState(false);

    const [assistantProcessing, setAssistantProcessing] = useState(false);

    const [loginNotice, setLoginNotice] = useState<LoginNotice>(null);

    const globalContextValue = useMemo(() => ({
        appTheme,
        setTheme: switchTheme,
        authenticationState,
        setAuthenticationState,
        requestPermission,
        locationGranted,
        pushGranted,
        pushChecked,
        setPushGranted,
        togglePermissionVisibility,
        appBarMenuVisible,
        setAppBarMenuVisible,
        pendingHomeRefresh,
        setPendingHomeRefresh,
        assistantProcessing,
        setAssistantProcessing,
        loginNotice,
        setLoginNotice,
    }), [appTheme, switchTheme, authenticationState, requestPermission, locationGranted, pushGranted, pushChecked, togglePermissionVisibility, appBarMenuVisible, pendingHomeRefresh, assistantProcessing, loginNotice]);

    useEffect(() => {
        if ((!loaded && !error) || themeInitialized.current) {
            return;
        }

        themeInitialized.current = true;
        const initializeTheme = async () => {
            let nextTheme = systemTheme;
            try {
                const storedTheme = await asyncStorage.getItem(THEME_KEY);
                const index = storedTheme ? parseInt(storedTheme) : NaN;
                if (index === AppTheme.LIGHT || index === AppTheme.DARK) {
                    nextTheme = index;
                }
            } finally {
                applyTheme(nextTheme);
                await SplashScreen.hideAsync();
            }
        };

        void initializeTheme();
    }, [applyTheme, error, loaded, systemTheme]);

    useEffect(() => {
        if (Platform.OS !== 'web' || typeof document === 'undefined') {
            return;
        }
        const appBarColor = theme.colors.elevation?.level2 ?? theme.colors.surface ?? '#e3eae7';
        const backgroundColor = theme.colors.elevation?.level3 ?? theme.colors.background ?? '#e3eae7';
        const metas = Array.from(document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'));
        if (!metas.length) {
            const meta = document.createElement('meta');
            meta.name = 'theme-color';
            document.head.appendChild(meta);
            metas.push(meta);
        }
        metas.forEach((meta, index) => {
            meta.content = appBarColor;
            if (index === 0) meta.removeAttribute('media');
            else meta.setAttribute('media', 'not all');
        });
        document.documentElement.style.colorScheme = theme.dark ? 'dark' : 'light';
        document.documentElement.style.backgroundColor = backgroundColor;
        document.body.style.backgroundColor = backgroundColor;
    }, [theme]);

    const pageTitle = `${i18n.t(PAGE_TITLE_KEYS[pathname] ?? 'app.pageTitles.notFound')} - ${i18n.t('shared.appName')}`;
    const browserHead = Platform.OS === 'web'
        ? <Head><title>{pageTitle}</title></Head>
        : null;

    // Return nothing until app finishes setting up
    if (!loaded && !error) {
        return browserHead;
    }

    return (
        <>
            {browserHead}
            <AppGlobalContext.Provider value={globalContextValue}>
            <View style={styles.root}>
                <PaperProvider theme={theme}>
                        <StatusBar style={theme.dark ? 'light' : 'dark'}/>
                        {Platform.OS === 'android' ? <NavigationBar style={theme.dark ? 'light' : 'dark'}/> : null}
                        <ThemeProvider value={navigationTheme}>
                        <Stack>
                            <Stack.Protected guard={authenticationState !== 'authenticated'}>
                                <Stack.Screen
                                    name="index"
                                    options={{
                                        headerShown: false,
                                    }}
                                />
                                <Stack.Screen
                                    name="login"
                                    options={{
                                        headerShown: false,
                                    }}
                                />
                            </Stack.Protected>
                            <Stack.Protected guard={authenticationState !== 'unauthenticated'}>
                                <Stack.Screen
                                    name="(tabs)"
                                    options={{
                                        headerShown: false
                                    }}
                                />
                            </Stack.Protected>
                            {/* Unknown URLs, reachable with or without a session */}
                            <Stack.Screen
                                name="+not-found"
                                options={{
                                    headerShown: false,
                                }}
                            />
                        </Stack>
                        </ThemeProvider>
                        <NotificationHandler pushGranted={pushGranted}/>
                        <PermissionHandler
                            ref={permissionRef}
                            visible={permissionVisible}
                            setVisible={setPermissionVisible}
                            onLocationPermissionChanged={setLocationGranted}
                            onPushPermissionChanged={onPushPermissionChanged}
                        />
                </PaperProvider>
            </View>
        </AppGlobalContext.Provider>
        </>
    )
}
