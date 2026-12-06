import {View, StyleSheet, ScrollView, Platform, DimensionValue} from "react-native";
import {Button, useTheme, Icon, Portal, Surface} from 'react-native-paper';
import {
    AppGlobalContext,
    appWidth,
    borderRadius,
    fontFamily,
    fontSize,
    iconSize,
    routes,
    size,
    spacing,
    useExtendedTheme
} from "@/utils/react";
import {AuthUser, HasParentStyle} from "@/utils/types/shared-types";
import i18n from "@/i18n";
import {closeCurrentSession, createUserData, getLoggedInUser, signInAsAnonymous, startLoginProcess} from "@/services/auth-service";
import {closeAccountSessions} from "@/services/account-removal-service";
import {useEffectiveBottomInset} from "@/utils/platform";
import {
    AccountBlockedError,
    AccountPendingRemovalError,
    LoggedUserNotFoundError,
    UserDataCreationError
} from "@/utils/exceptions/exceptions";
import * as WebBrowser from "expo-web-browser";
import {useCallback, useContext, useEffect, useMemo, useRef, useState} from "react";
import {useRouter} from 'expo-router';
import {actionByPlatform, getImage} from "@/utils/resources";
import HorizontalView from "@/components/shared/HorizontalView";
import {InformationAlert, InformationAlertType} from "@/components/shared/InformationAlert";
import CustomText from "@/components/shared/CustomText";
import CustomLoading from "@/components/shared/CustomLoading";
import PrivacyDisclaimer from "@/components/shared/PrivacyDisclaimer";
import CustomDivider from "@/components/shared/CustomDivider";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {Image} from 'expo-image';

export default function LogIn() {
    const theme = useTheme();
    const styles = StyleSheet.create({
        container: {
            width: size.FULL,
            minHeight : size.FULL,
            backgroundColor : theme.colors.secondaryContainer,
        },
        content : {
            minHeight : size.FULL, 
            alignItems : 'stretch'
        },
        middle: {
            width: size.FULL,
            flex : 1,
            alignSelf: 'center',
            alignItems: 'stretch',
            paddingVertical : spacing.CUSTOM(35),
            paddingHorizontal : spacing.NORMAL,
            gap : spacing.CUSTOM(50),
            backgroundColor : theme.colors.surface
        },
        features: {
            gap: spacing.NORMAL,
        }
    });

    const router = useRouter();
    const {setAuthenticationState, loginNotice, setLoginNotice} = useContext(AppGlobalContext);
    const [attemptLogin, setAttemptLogin] = useState<boolean>(() => !loginNotice);
    const [manualLogin, setManualLogin] = useState<boolean>(false);
    const [errorAlert, setErrorAlert] = useState(false);
    const [privacyAlert, setPrivacyAlert] = useState(false);
    const [errorText, setErrorText] = useState(i18n.t('login.errors.generic'));
    const [alertType, setAlertType] = useState(InformationAlertType.ERROR);
    // Disables both options while a login runs; the ref blocks a second press before re-render
    const [loginBusy, setLoginBusy] = useState(false);
    const loginBusyRef = useRef(false);
    const [closingSessions, setClosingSessions] = useState(false);

    const onLoginError = useCallback(() => {
        setAlertType(InformationAlertType.ERROR);
        setErrorAlert(true);
        setErrorText(i18n.t('login.errors.login'))
    }, []);

    const onUnknownUserError = useCallback(() => {
        setAlertType(InformationAlertType.ERROR);
        setErrorAlert(true);
        setErrorText(i18n.t('login.errors.userNotFound'))
    }, []);

    const onGenericError = useCallback(() => {
        setAlertType(InformationAlertType.ERROR);
        setErrorAlert(true);
        setErrorText(i18n.t('login.errors.generic'))
    }, []);

    const onUserDataError = useCallback(async () => {
        setClosingSessions(true);
        try {
            await closeCurrentSession();
        } catch {
            // best-effort: the session may already be broken
        } finally {
            setClosingSessions(false);
        }
        setAuthenticationState('unauthenticated');
        setAlertType(InformationAlertType.ERROR);
        setErrorText(i18n.t('login.errors.userDataCreation'));
        setErrorAlert(true);
    }, [setAuthenticationState]);

    const onRemovalError = useCallback(async (error: unknown, silent: boolean = false) => {
        setClosingSessions(true);
        try {
            await closeAccountSessions();
            setAuthenticationState('unauthenticated');
            setAttemptLogin(false);
            if (!silent) {
                setAlertType(InformationAlertType.ERROR);
                setErrorText(error instanceof AccountPendingRemovalError
                    ? i18n.t('login.errors.pendingRemoval')
                    : i18n.t('login.errors.blocked'));
                setErrorAlert(true);
            }
        } finally {
            setClosingSessions(false);
        }
    }, [setAuthenticationState]);

    const onLoginWithAccount = async () => {
        if (loginBusyRef.current) {
            return;
        }
        loginBusyRef.current = true;
        setLoginBusy(true);
        try {
            await getLoggedInUser();
            setManualLogin(true);
            setAttemptLogin(true);
        } catch (error) {
            if (error instanceof AccountBlockedError || error instanceof AccountPendingRemovalError) {
                await onRemovalError(error);
                return;
            }
            // No logged in user, start login process
            try {
                const u = await startLoginProcess();
                setManualLogin(true);
                if (u) setAttemptLogin(true);
                else onLoginError();
            } catch (loginError) {
                if (loginError instanceof AccountBlockedError || loginError instanceof AccountPendingRemovalError) {
                    await onRemovalError(loginError);
                } else {
                    onLoginError();
                }
            }
        } finally {
            loginBusyRef.current = false;
            setLoginBusy(false);
        }
    }

    const onLoginWithAnonymous = async () => {
        if (loginBusyRef.current) {
            return;
        }
        loginBusyRef.current = true;
        setLoginBusy(true);
        setErrorAlert(false);
        try {
            let user: AuthUser | undefined;
            try {
                user = await getLoggedInUser();
                await createUserData(user);
            } catch (error) {
                if (error instanceof AccountPendingRemovalError) {
                    if (user?.isAnonymous !== true) {
                        await onRemovalError(error);
                        return;
                    }
                    user = await signInAsAnonymous(true) ?? undefined;
                    if (!user) {
                        onLoginError();
                        return;
                    }
                } else if (error instanceof AccountBlockedError) {
                    user = await signInAsAnonymous(true) ?? undefined;
                    if (!user) {
                        onLoginError();
                        return;
                    }
                } else if (error instanceof UserDataCreationError) {
                    await onUserDataError();
                    return;
                } else if (error instanceof LoggedUserNotFoundError) {
                    user = await signInAsAnonymous() ?? undefined;
                    if (!user) {
                        onLoginError();
                        return;
                    }
                } else {
                    onGenericError();
                    return;
                }
            }
            setManualLogin(true);
            setAttemptLogin(true);
        } catch (error) {
            if (error instanceof AccountBlockedError || error instanceof AccountPendingRemovalError) {
                await onRemovalError(error);
            } else {
                onLoginError();
            }
        } finally {
            loginBusyRef.current = false;
            setLoginBusy(false);
        }
    }

    useEffect(() => {
        if (!loginNotice) {
            return;
        }
        const t = setTimeout(() => {
            setLoginNotice(null);
            setAttemptLogin(false);
            if (loginNotice === 'removalRequested' || loginNotice === 'removalRequestedSessionError') {
                setErrorText(i18n.t('login.removal.requested')
                    + (loginNotice === 'removalRequestedSessionError' ? ' ' + i18n.t('login.removal.sessionsFailed') : ''));
                setAlertType(InformationAlertType.INFO);
            } else {
                setErrorText(loginNotice === 'removalPending'
                    ? i18n.t('login.errors.pendingRemoval')
                    : loginNotice === 'userDataError'
                        ? i18n.t('login.errors.userDataCreation')
                        : i18n.t('login.errors.blocked'));
                setAlertType(InformationAlertType.ERROR);
            }
            setErrorAlert(true);
        }, 0);
        return () => clearTimeout(t);
    }, [loginNotice, setLoginNotice]);

    useEffect(() => {
        if (!attemptLogin) {
            return;
        }
        let active = true;
        void (async () => {
            let user: AuthUser | undefined;
            try {
                user = await getLoggedInUser();
                await createUserData(user);
                if (!active) {
                    return;
                }
                setAuthenticationState('authenticated');
                router.replace(routes.HOME);
                setAttemptLogin(false);
            } catch (error) {
                if (!active) {
                    return;
                }
                setAttemptLogin(false);
                if (error instanceof AccountPendingRemovalError || error instanceof AccountBlockedError) {
                    await onRemovalError(error, error instanceof AccountPendingRemovalError && user?.isAnonymous === true);
                } else if (error instanceof UserDataCreationError) {
                    await onUserDataError();
                } else if (error instanceof LoggedUserNotFoundError) {
                    if (manualLogin) {
                        onUnknownUserError();
                    }
                } else {
                    onGenericError();
                }
            }
        })();
        return () => {
            active = false;
        };
    }, [attemptLogin, manualLogin, router, setAuthenticationState, onRemovalError, onUserDataError, onUnknownUserError, onGenericError]);

    // Web login navigates away; re-enable the options if the page is restored from the bfcache
    useEffect(() => {
        if (Platform.OS !== 'web' || typeof window === 'undefined') {
            return;
        }
        const onPageShow = (event: PageTransitionEvent) => {
            if (event.persisted) {
                loginBusyRef.current = false;
                setLoginBusy(false);
            }
        };
        window.addEventListener('pageshow', onPageShow);
        return () => window.removeEventListener('pageshow', onPageShow);
    }, []);

    useEffect(() => {
        WebBrowser.maybeCompleteAuthSession();
        actionByPlatform(
            () => {
                WebBrowser.warmUpAsync();
                return () => {
                    WebBrowser.coolDownAsync();
                };
            },
            () => () => {
            }
        );
    }, []);

    return (
        <ScrollView style={styles.container}>
            <View style={styles.content}>
                <Header/>
                <View style={styles.middle}>
                    <View style={styles.features}>
                        <Feature icon="newspaper" description={i18n.t('login.features.news')}/>
                        <Feature icon="calendar-alert" description={i18n.t('login.features.events')}/>
                        <Feature icon="lightning-bolt" description={i18n.t('login.features.outages')}/>
                        <Feature icon="truck" description={i18n.t('login.features.waste')}/>
                        <Feature icon="recycle" description={i18n.t('login.features.recycling')}/>
                    </View>
                    <Options
                        onLogIn={onLoginWithAccount}
                        onAnonymous={onLoginWithAnonymous}
                        isClickable={!attemptLogin && !loginBusy && !closingSessions}
                    />
                </View>
                <Footer onPrivacyButtonClicked={() => setPrivacyAlert(true)}/>
                <Portal>
                    <InformationAlert
                        visible={errorAlert}
                        iconSrc={'account-off'}
                        setVisible={setErrorAlert}
                        message={errorText}
                        type={alertType}
                    />
                    <PrivacyDisclaimer visible={privacyAlert} setVisible={setPrivacyAlert}/>
                    <CustomLoading
                        title={i18n.t('login.loading.title')}
                        description={i18n.t('login.loading.description')}
                        visible={attemptLogin}
                    />
                </Portal>
            </View>
        </ScrollView>
    )
}

function Header(props: HasParentStyle) {
    const theme = useExtendedTheme();
    const insets = useSafeAreaInsets();
    const styles = StyleSheet.create({
        container: {
            backgroundColor: theme.colors.secondaryContainer,
            paddingHorizontal: spacing.NORMAL,
            paddingBottom : spacing.LONG,
        },
        icon : {
            width: iconSize.CUSTOM(60),
            height: iconSize.CUSTOM(60),
            alignSelf: 'center',
            marginTop : insets.top + spacing.NORMAL
        },
        content : {
            gap : spacing.SMALL,
            width : size.FULL,
            maxWidth : Platform.OS === 'web' ? size.CUSTOM(appWidth.mobile) : '100%' as DimensionValue,
            alignSelf : 'center'
        },
        title: {
            fontFamily: fontFamily.GREAT_VIBES,
            fontSize: fontSize.CUSTOM(55),
            marginTop: insets.top + spacing.CUSTOM(32),
            flex : 1
        }
    })

    return (
        <View style={[styles.container, props.parentStyle]}>
            <View style={styles.content}>
                <HorizontalView>
                    <CustomText
                        style={styles.title}
                        color={theme.colors.onSecondaryContainer}
                    >
                        {i18n.t('login.header.title')}
                    </CustomText>
                    <Image
                        style={styles.icon}
                        contentFit={'contain'}
                        source={getImage('notification-icon')}
                        tintColor={theme.colors.onSecondaryContainer}
                    />
                </HorizontalView>
                <CustomText
                    color={theme.colors.onSecondaryContainer}
                    variant={'labelLarge'}
                    style={{marginTop: -spacing.SMALL}}
                >
                    {i18n.t('login.hero.cityIntro')}
                    <CustomText bold color={theme.colors.onSecondaryContainer}> {i18n.t('login.hero.cities')}</CustomText>,
                    <CustomText color={theme.colors.onSecondaryContainer}> {i18n.t('login.hero.country')}</CustomText>.
                </CustomText>
                <CustomText color={theme.colors.onSecondaryContainer} variant={'labelLarge'}>
                        {i18n.t('login.hero.tagline')}
                    </CustomText>
            </View>
        </View>
    );
}

interface FooterProps {
    onPrivacyButtonClicked : () => any
}
function Footer(props : FooterProps & HasParentStyle) {
    const theme = useTheme();
    const insets = useSafeAreaInsets();
    const bottomInset = useEffectiveBottomInset(insets.bottom);
    const styles = StyleSheet.create({
        disclaimer: {
            paddingHorizontal: spacing.NORMAL,
            backgroundColor: theme.colors.secondaryContainer,
            paddingTop : spacing.LONG,
        },
        content : {
            gap : spacing.SMALL,
            width : size.FULL,
            maxWidth : Platform.OS === 'web' ? size.CUSTOM(appWidth.mobile) : '100%' as DimensionValue,
            alignSelf : 'center'
        },
        footerText: {
            marginBottom: bottomInset + spacing.SMALL,
        }
    })

    return (
        <View style={[styles.disclaimer, props.parentStyle]}>
            <View style={styles.content}>
                <HorizontalView>
                    <CustomText
                        style={{ flex: 1 }}
                        variant={'titleMedium'}
                        bold
                        color={theme.colors.onSecondaryContainer}
                        textAlign={'left'}
                    >
                        {i18n.t('login.notice.title')}
                    </CustomText>
                    <Button
                        mode={'contained'}
                        buttonColor={theme.colors.onSecondaryContainer}
                        textColor={theme.colors.secondaryContainer}
                        compact={false}
                        onPress={props.onPrivacyButtonClicked}
                    >
                        {i18n.t('login.notice.privacyButton')}
                    </Button>
                </HorizontalView>
                <CustomDivider color={theme.colors.onSecondaryContainer} />
                <CustomText
                    variant={'bodySmall'}
                    color={theme.colors.onSecondaryContainer}
                    bold
                >
                    {i18n.t('login.notice.officialDisclaimer')}
                </CustomText>
                <CustomText
                    variant={'bodySmall'}
                    color={theme.colors.onSecondaryContainer}
                    style={styles.footerText}
                >
                    {i18n.t('login.notice.dataSharing')}
                </CustomText>
            </View>
        </View>
    )
}

interface FeatureProps {
    icon: string,
    description: string
}

function Feature(props: FeatureProps) {
    const theme = useTheme();
    const styles = StyleSheet.create({
        feat: {
            gap: spacing.SMALL,
            width : size.FULL,
            padding: spacing.SMALL,
            borderRadius: borderRadius.SMALL,
            backgroundColor: theme.colors.surfaceVariant,
            flexDirection: 'row',
            alignItems: 'center',
            alignSelf : Platform.OS === 'web' ? 'center' : 'stretch'
        }
    });

    const globalWidth = useMemo(() => actionByPlatform(
        () => size.FULL,
        () => size.CUSTOM(appWidth.mobile)
    ), []);

    return (
        <Surface style={[styles.feat, {maxWidth : globalWidth}]} elevation={1}>
            <Icon
                source={props.icon}
                size={iconSize.SMALL}
                color={theme.colors.onSurfaceVariant}
            />
            <CustomText color={theme.colors.onSurfaceVariant} variant={'labelLarge'}>
                {props.description}
            </CustomText>
        </Surface>
    )
}

interface OptionsProps {
    onLogIn: () => any,
    onAnonymous: () => any,
    isClickable: boolean,
}

function Options(props: HasParentStyle & OptionsProps) {
    const style = StyleSheet.create({
        container: {
            gap: spacing.NORMAL,
            alignItems: Platform.OS === 'web' ? 'center' : 'stretch',
        }
    });

    const globalWidth = useMemo(() => actionByPlatform(
        () => size.FULL,
        () => size.CUSTOM(appWidth.mobile)
    ), []);

    return (
        <View style={[style.container, props.parentStyle]}>
            <Button
                style={{width : globalWidth, maxWidth : size.FULL}}
                onPress={props.isClickable ? props.onLogIn : undefined}
                icon="google"
                disabled={!props.isClickable}
                mode="contained">
                {i18n.t('login.options.google')}
            </Button>
            <Button
                style={{width : globalWidth, maxWidth : size.FULL}}
                onPress={props.isClickable ? props.onAnonymous : undefined}
                disabled={!props.isClickable}
                mode="contained-tonal"
            >
                {i18n.t('login.options.anonymous')}
            </Button>
        </View>
    )
}
