import {Appbar, Divider, IconButton, Menu, Portal, Icon, Button, useTheme} from "react-native-paper";
import {usePathname} from "expo-router";
import {StyleSheet, View} from "react-native";
import {
    AppGlobalContext,
    borderRadius, borderWidth, customColors,
    fontFamily,
    fontSize,
    iconSize,
    spacing,
    useExtendedTheme
} from "@/utils/react";
import {ReactElement, useCallback, useContext, useEffect, useState} from "react";
import {AppTheme} from "@/utils/types/shared-types";
import {InformationAlert, InformationAlertType} from "@/components/shared/InformationAlert";
import CustomText from "@/components/shared/CustomText";
import Settings from "@/components/shared/Settings";
import About from "@/components/shared/About";
import Overlay from "@/components/shared/Overlay";
import {closeCurrentSession, createUserData, isCurrentSessionAnonymous, startLoginProcess} from "@/services/auth-service";
import {UserDataCreationError} from "@/utils/exceptions/exceptions";
import i18n from "@/i18n";
import CustomDivider from "./CustomDivider";
import InstallationGuide from "@/components/shared/InstallationGuide";
import DeferredMenu from "@/components/shared/DeferredMenu";

export interface AppBarProps {
    extras? : ReactElement[] | ReactElement
}
export default function AppBar(props : AppBarProps){
    const pathname = usePathname();
    const theme = useExtendedTheme();
    const styles = StyleSheet.create({
        container : {
            zIndex : 1001,
            alignItems : 'stretch'
        },
        title : {
            fontSize : fontSize.CUSTOM(35),
            flex : 1,
            marginHorizontal : spacing.SMALL
        },
        menu : {
            borderWidth : borderWidth.SMALL,
            borderColor : customColors.withOpacity(0.15, theme.colors.onSurface),
        }
    })
    const [settingsVisible, setSettingsVisible] = useState(false);
    const [logoutErrorVisible, setLogoutErrorVisible] = useState(false);
    const [aboutVisible, setAboutVisible] = useState(false);
    const [upgradeVisible, setUpgradeVisible] = useState(false);
    const [isAnonymousUser, setIsAnonymousUser] = useState(false);
    const {
        togglePermissionVisibility,
        appBarMenuVisible,
        setAppBarMenuVisible,
        appTheme,
        setTheme,
        setAuthenticationState
    } = useContext(AppGlobalContext);

    const refreshAnonymousState = useCallback(async () => {
        setIsAnonymousUser(await isCurrentSessionAnonymous());
    }, []);

    useEffect(() => {
        const t = setTimeout(refreshAnonymousState, 0);
        return () => clearTimeout(t);
    }, [refreshAnonymousState]);

    const logout = async () => {
        try {
            await closeCurrentSession();
            setAuthenticationState('unauthenticated');
        } catch {
            setLogoutErrorVisible(true);
        }
    }

    return (
        <View style={styles.container}>
            <Appbar.Header elevated={true} dark={appTheme === AppTheme.DARK}>
                <CustomText
                    color={theme.colors.onSurface}
                    fontFamily={fontFamily.GREAT_VIBES}
                    style={styles.title}
                >
                    {i18n.t('shared.appName')}
                </CustomText>
                {props.extras}
                {
                    isAnonymousUser ? (
                        <IconButton
                            icon={'account-off'}
                            onPress={() => setUpgradeVisible(true)}
                        />
                    ) : null
                }
                <InstallationGuide/>
                <DeferredMenu
                    style={styles.menu}
                    mode={'flat'}
                    visible={appBarMenuVisible}
                    elevation={2}
                    onDismiss={() => setAppBarMenuVisible(false)}
                    anchor={
                        <Appbar.Action
                            icon="dots-vertical"
                            iconColor={theme.colors.onSurface}
                            onPress={() => setAppBarMenuVisible(!appBarMenuVisible)}
                        />
                    }
                    anchorPosition={'bottom'}
                >
                    <Menu.Item
                        leadingIcon={
                            appTheme === AppTheme.LIGHT
                                ? 'weather-night'
                                : 'white-balance-sunny'
                        }
                        onPress={() => setTheme(appTheme === AppTheme.LIGHT ? AppTheme.DARK : AppTheme.LIGHT)}
                        title={appTheme === AppTheme.LIGHT ? i18n.t('shared.appBar.darkTheme') : i18n.t('shared.appBar.lightTheme')}
                    />
                    <Menu.Item
                        leadingIcon={'bell-outline'}
                        onPress={() => {setSettingsVisible(true); setAppBarMenuVisible(false);}}
                        title={i18n.t('shared.appBar.notifications')}
                    />
                    <Menu.Item
                        leadingIcon={'key-outline'}
                        onPress={() => {togglePermissionVisibility(); setAppBarMenuVisible(false);}}
                        title={i18n.t('shared.appBar.permissions')}
                    />
                    <Menu.Item
                        leadingIcon={'information-outline'}
                        onPress={() => {setAboutVisible(true); setAppBarMenuVisible(false);}}
                        title={i18n.t('shared.appBar.about')}
                    />
                    <Divider/>
                    <Menu.Item
                        leadingIcon={'logout'}
                        onPress={() => {setAppBarMenuVisible(false); void logout();}}
                        title={i18n.t('shared.appBar.logout')} />
                </DeferredMenu>
            </Appbar.Header>
            <Divider/>
            <Portal>
                <InformationAlert
                    visible={logoutErrorVisible}
                    setVisible={setLogoutErrorVisible}
                    iconSrc={'information'}
                    message={i18n.t('shared.appBar.logoutFailed')}
                    type={InformationAlertType.ERROR}
                />
                <Settings visible={settingsVisible} setVisible={setSettingsVisible}/>
                <About visible={aboutVisible} setVisible={setAboutVisible}/>
                <UpgradeUser
                    visible={upgradeVisible}
                    setVisible={setUpgradeVisible}
                    redirectPath={pathname}
                    onSuccessfulUpgrade={refreshAnonymousState}
                />
            </Portal>
        </View>
    )
}

function UpgradeUser(props : {
    visible : boolean,
    setVisible : (visible : boolean) => any,
    redirectPath: string,
    onSuccessfulUpgrade: () => void,
}) {
    const theme = useTheme();
    const {setLoginNotice, setAuthenticationState} = useContext(AppGlobalContext);
    const [upgrading, setUpgrading] = useState(false);
    const [alertVisible, setAlertVisible] = useState(false);
    const [alertText, setAlertText] = useState('');
    const [alertType, setAlertType] = useState<InformationAlertType>(InformationAlertType.INFO);
    const [alertIcon, setAlertIcon] = useState('information');

    const onUpgradePressed = async () => {
        setUpgrading(true);
        const user = await startLoginProcess(props.redirectPath);
        if (user) {
            try {
                await createUserData(user);
                props.onSuccessfulUpgrade();
                props.setVisible(false);
                setAlertText(i18n.t('shared.appBar.accountUpdated'));
                setAlertType(InformationAlertType.SUCCESS);
                setAlertIcon('account-check');
            }
            catch (error) {
                if (error instanceof UserDataCreationError) {
                    try {
                        await closeCurrentSession();
                    } catch {
                        // best-effort: the session may already be broken
                    }
                    props.setVisible(false);
                    setLoginNotice('userDataError');
                    setAuthenticationState('unauthenticated');
                    setUpgrading(false);
                    return;
                }
                setAlertText(i18n.t('shared.appBar.accountSyncFailed'));
                setAlertType(InformationAlertType.ERROR);
                setAlertIcon('account-alert');
            }
        }
        else {
            setAlertText(i18n.t('shared.appBar.accountUpdateFailed'));
            setAlertType(InformationAlertType.ERROR);
            setAlertIcon('account-alert');
        }
        setAlertVisible(true);
        setUpgrading(false);
    }

    const styles = StyleSheet.create({
        container: {
            gap : spacing.NORMAL,
            alignItems : 'stretch',
            justifyContent : 'center',
        },
        icon : {
            padding : spacing.SMALL,
            borderRadius : borderRadius.FULL,
            backgroundColor : theme.colors.errorContainer,
            alignSelf : 'center'
        }
    })
    return (
        <>
            <Overlay
                visible={props.visible}
                setVisible={props.setVisible}
                title={i18n.t('shared.appBar.register')}
                dismissable={true}
                withDismissButton={true}
            >
                <View style={styles.container}>
                    <View style={styles.icon}>
                        <Icon size={iconSize.SMALL} source={'account-off'} color={theme.colors.onErrorContainer}/>
                    </View>
                    <CustomText
                        variant={'titleMedium'}
                        bold
                        color={theme.colors.error}
                        textAlign={'center'}
                    >
                        {i18n.t('shared.appBar.notRegistered')}
                    </CustomText>
                    <CustomText variant={'bodyMedium'} color={theme.colors.onBackground}>
                        {i18n.t('shared.appBar.anonymousNotice')}
                    </CustomText>
                    <CustomText variant={'bodyMedium'} bold color={theme.colors.onBackground}>
                        {i18n.t('shared.appBar.anonymousHelp')}
                    </CustomText>
                    <CustomDivider/>
                    <Button
                        icon={'google'}
                        mode={'contained'}
                        style={{alignSelf : 'stretch'}}
                        loading={upgrading}
                        disabled={upgrading}
                        onPress={onUpgradePressed}
                    >
                        {i18n.t('shared.appBar.upgrade')}
                    </Button>
                    <Button
                        mode={'text'}
                        style={{alignSelf : 'stretch', marginTop : -spacing.SMALL }}
                        onPress={() => props.setVisible(false)}
                        disabled={upgrading}
                    >
                        {i18n.t('shared.appBar.continueAnonymous')}
                    </Button>
                </View>
            </Overlay>
            <InformationAlert
                visible={alertVisible}
                setVisible={setAlertVisible}
                type={alertType}
                iconSrc={alertIcon}
                message={alertText}
            />
        </>
    )
}