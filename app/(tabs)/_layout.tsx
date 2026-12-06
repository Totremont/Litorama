import {Redirect, Tabs} from "expo-router";
import {ActivityIndicator, Icon, useTheme} from "react-native-paper";
import {AppGlobalContext, borderRadius, customColors, iconSize, routes, size, spacing} from "@/utils/react";
import AppBar from "@/components/shared/AppBar";
import {useCallback, useContext, useEffect, useMemo, useState} from "react";
import {ColorValue, Platform, StyleSheet, View} from "react-native";
import {BottomTabBar, BottomTabBarProps} from "expo-router/tabs";
import {useSafeAreaInsets} from "react-native-safe-area-context";
import {AuthUser} from "@/utils/types/shared-types";
import i18n from "@/i18n";
import {closeCurrentSession, createUserData, getLoggedInUser} from "@/services/auth-service";
import {closeAccountSessions} from "@/services/account-removal-service";
import {
    AccountBlockedError,
    AccountPendingRemovalError,
    LoggedUserNotFoundError,
    UserDataCreationError
} from "@/utils/exceptions/exceptions";
import AppErrorView from "@/components/errors/AppErrorView";
import {isStandaloneDisplayMode, useEffectiveBottomInset} from "@/utils/platform";

export default function TabLayout() {
    const theme = useTheme();
    const {assistantProcessing, setAuthenticationState, setLoginNotice} = useContext(AppGlobalContext);
    const [authState, setAuthState] = useState<'loading' | 'authenticated' | 'unauthenticated' | 'error'>('loading');
    const styles = useMemo(() => StyleSheet.create({
        tabBar: {
            elevation: 0,
            backgroundColor : theme.colors.elevation.level3,
            height : size.CUSTOM(50)
        },
        title : {
            fontWeight : '600',
            marginHorizontal : spacing.NORMAL
        }
    }), [theme.colors.elevation.level3]);

    const verifySession = useCallback(async () => {
        let currentUser: AuthUser | undefined;
        try {
            currentUser = await getLoggedInUser();
            await createUserData(currentUser);
            setAuthState('authenticated');
            setAuthenticationState('authenticated');
        } catch (error) {
            if (error instanceof AccountPendingRemovalError || error instanceof AccountBlockedError) {
                await closeAccountSessions();
                setLoginNotice(error instanceof AccountPendingRemovalError
                    ? (currentUser?.isAnonymous ? null : 'removalPending')
                    : 'accountBlocked');
                setAuthState('unauthenticated');
                setAuthenticationState('unauthenticated');
                return;
            }
            if (error instanceof UserDataCreationError) {
                try {
                    await closeCurrentSession();
                } catch {
                    // best-effort: the session may already be broken
                }
                setLoginNotice('userDataError');
                setAuthState('unauthenticated');
                setAuthenticationState('unauthenticated');
                return;
            }
            const nextState = error instanceof LoggedUserNotFoundError ? 'unauthenticated' : 'error';
            setAuthState(nextState);
            if (nextState === 'unauthenticated') {
                setAuthenticationState('unauthenticated');
            }
        }
    }, [setAuthenticationState, setLoginNotice]);

    const onRetry = useCallback(() => {
        setAuthState('loading');
        void verifySession();
    }, [verifySession]);

    useEffect(() => {
        const t = setTimeout(verifySession, 0);
        return () => clearTimeout(t);
    }, [verifySession]);

    if (authState === 'loading') {
        return (
            <View style={{flex: 1, alignItems: 'center', justifyContent: 'center'}}>
                <ActivityIndicator size={'large'}/>
            </View>
        );
    }

    if (authState === 'unauthenticated') {
        return <Redirect href={routes.LOGIN}/>;
    }

    if (authState === 'error') {
        return (
            <AppErrorView
                message={i18n.t('app.errorBoundary.genericMessage')}
                buttonText={i18n.t('app.errorBoundary.reload')}
                onButtonPress={onRetry}
            />
        );
    }

    return (
        <Tabs
            // The default 'firstRoute' would exit the app on Back from the map, even when opened via router.push
            backBehavior={'history'}
            tabBar={(props) => <CustomTabBar {...props} />}
            screenListeners={{
                tabPress: event => {
                    if (assistantProcessing) {
                        event.preventDefault();
                    }
                },
            }}
        >
            <Tabs.Screen
                name="map"
                options={{
                    title: i18n.t('app.tabs.mapTitle'),
                    tabBarIcon: ({color, focused}) => (
                        <TabIcon focused={focused} source={'map'} color={color}/>
                    ),
                    header: () => (
                        <AppBar/>
                    ),
                    tabBarStyle: styles.tabBar,
                    tabBarLabelStyle : styles.title,
                    tabBarInactiveTintColor: theme.colors.onSurfaceVariant,
                    tabBarAccessibilityLabel: i18n.t('app.tabs.mapA11y'),
                    tabBarActiveTintColor: theme.colors.primary,
                }}
            />
            <Tabs.Screen
                name="home"
                options={{
                    title: i18n.t('app.tabs.homeTitle'),
                    tabBarIcon: ({color, focused}) => (
                        <TabIcon focused={focused} source={'home'} color={color}/>
                    ),
                    header: () => (
                        <AppBar/>
                    ),
                    tabBarStyle: styles.tabBar,
                    tabBarLabelStyle : styles.title,
                    tabBarInactiveTintColor: theme.colors.onSurfaceVariant,
                    tabBarAccessibilityLabel: i18n.t('app.tabs.homeA11y'),
                    tabBarActiveTintColor: theme.colors.primary,
                }}
            />
            <Tabs.Screen
                name="assistant"
                options={{
                    title: i18n.t('app.tabs.ecoTitle'),
                    tabBarIcon: ({color, focused}) => (
                        <TabIcon focused={focused} source={'recycle'} color={color}/>
                    ),
                    tabBarStyle: styles.tabBar,
                    tabBarLabelStyle : styles.title,
                    tabBarInactiveTintColor: theme.colors.onSurfaceVariant,
                    tabBarAccessibilityLabel: i18n.t('app.tabs.ecoA11y'),
                    tabBarActiveTintColor: theme.colors.primary
                }}
            />
        </Tabs>
    );
}

function CustomTabBar(props: BottomTabBarProps) {
    const theme = useTheme();
    const insets = useSafeAreaInsets();
    const bottomInset = useEffectiveBottomInset(insets.bottom);
    const {assistantProcessing} = useContext(AppGlobalContext);
    const webInert = Platform.OS === 'web'
        ? ({inert: assistantProcessing} as {inert?: boolean})
        : {};

    // iOS standalone leaves a strip below the page that only the root background can paint
    useEffect(() => {
        if (Platform.OS !== 'web' || !isStandaloneDisplayMode()) {
            return;
        }
        const root = document.documentElement;
        const previous = root.style.backgroundColor;
        root.style.backgroundColor = theme.colors.elevation.level3;
        return () => {
            root.style.backgroundColor = previous;
        };
    }, [theme.colors.elevation.level3]);

    return (
        <View
            style={{
                backgroundColor: theme.colors.elevation.level3,
                paddingBottom: bottomInset + spacing.SMALL_EXTRA,
            }}
            pointerEvents={assistantProcessing ? 'none' : 'auto'}
            accessibilityElementsHidden={assistantProcessing}
            importantForAccessibility={assistantProcessing ? 'no-hide-descendants' : 'auto'}
            {...webInert}
        >
            <BottomTabBar
                {...props}
                // The wrapper already applies the bottom inset
                insets={{
                    ...props.insets,
                    bottom: 0,
                }}
            />
        </View>
    );
}

interface TabIconProps {
    focused: boolean,
    source: string,
    color: ColorValue,
}

function TabIcon(props: TabIconProps) {
    const theme = useTheme();
    const styles = useMemo(() => StyleSheet.create({
        focusIcon: {
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: borderRadius.NORMAL,
        },
        focusBackground: {
            width: size.CUSTOM(40),
            backgroundColor: customColors.withOpacity(0.2, theme.colors.primary),
        }
    }), [theme.colors.primary]);

    return (
        <View style={[styles.focusIcon, props.focused ? styles.focusBackground : {}]}>
            <Icon source={props.source} color={props.color as string} size={iconSize.SMALL}/>
        </View>
    );
}