import {Button, Divider, IconButton, Portal, useTheme} from "react-native-paper";
import {AppGlobalContext, components, fontFamily, iconSize, spacing} from "@/utils/react";
import {StyleSheet, View} from "react-native";
import {useCallback, useContext, useEffect, useRef, useState} from 'react';
import * as Location from 'expo-location';
import {getCurrentUserPosition} from '@/services/location-service';
import {getLoggedInUser} from '@/services/auth-service';
import {findUserData, updateUserLocation} from '@/services/data-service';
import {convertToPoint} from '@/utils/appwrite';
import Overlay from "@/components/shared/Overlay";
import RichHeader from "@/components/shared/RichHeader";
import Settings from "@/components/shared/Settings";
import {UnsupportedNotificationsNotice} from "@/components/shared/InstallationGuide";
import CustomText from "@/components/shared/CustomText";
import {InformationAlert, InformationAlertType} from "@/components/shared/InformationAlert";
import i18n from "@/i18n";
import {PermissionType} from "@/utils/types/shared-types";
import {
    getExistingWebPushToken,
    getPushAvailability,
    requestWebPushToken,
    registerWebPushTarget,
} from '@/services/push-service.web';

export interface PermissionHandlerProps {
    visible? : boolean,
    setVisible? : (visible : boolean) => any,
    onLocationPermissionChanged? : (granted : boolean) => void,
    onPushPermissionChanged? : (granted : boolean | null) => void,
}

export interface PermissionAPI {
    requestPermission: (type: PermissionType) => Promise<boolean>,
}

const styles = StyleSheet.create({
    overlay : {
        gap : spacing.NORMAL,
        alignItems : 'stretch',
    },
    settingsButton : {
        alignSelf: 'flex-start',
        marginTop: -spacing.NORMAL,
        marginLeft: -spacing.SMALL,
    },
})

const LOCATION_SYNC_INTERVAL = 10 * 60 * 1000;

const PermissionHandler = components.withAPI<PermissionAPI, PermissionHandlerProps>(props => {
    const theme = useTheme();
    const {onLocationPermissionChanged, onPushPermissionChanged} = props;
    const {authenticationState} = useContext(AppGlobalContext);
    const [overlayVisible, setOverlayVisible] = useState(false);
    const [snackVisible, setSnackVisible] = useState(false);
    const [locationGranted, setLocationGranted] = useState(false);
    const [pushGranted, setPushGranted] = useState(false);
    const [pushAvailability, setPushAvailability] = useState<ReturnType<typeof getPushAvailability>>('unsupported');
    const [requesting, setRequesting] = useState(false);
    const requestingRef = useRef(false);
    const [settingsVisible, setSettingsVisible] = useState(false);
    const pushCheckGeneration = useRef(0);
    const syncInFlight = useRef(false);
    const lastSuccessfulSync = useRef<{userId: string, at: number} | null>(null);
    const authGeneration = useRef(0);

    useEffect(() => {
        authGeneration.current += 1;
        lastSuccessfulSync.current = null;
    }, [authenticationState]);

    const syncLocation = useCallback(async (position?: Location.LocationObject): Promise<void> => {
        if (authenticationState !== 'authenticated' || syncInFlight.current) {
            return;
        }
        syncInFlight.current = true;
        const generation = authGeneration.current;
        try {
            const user = await getLoggedInUser();
            const last = lastSuccessfulSync.current;
            if (generation !== authGeneration.current
                || (last && last.userId === user.id && Date.now() - last.at < LOCATION_SYNC_INTERVAL)) {
                return;
            }
            const data = await findUserData(user.id);
            if (generation !== authGeneration.current || !data || data.pendingRemoval === true) {
                return;
            }
            const current = position ?? await getCurrentUserPosition();
            const {latitude, longitude} = current.coords;
            if (generation !== authGeneration.current
                || !Number.isFinite(latitude) || latitude < -90 || latitude > 90
                || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
                return;
            }
            const saved = await updateUserLocation(user.id, convertToPoint(current.coords));
            if (saved && generation === authGeneration.current) {
                lastSuccessfulSync.current = {userId: user.id, at: Date.now()};
            }
        } catch {
        } finally {
            syncInFlight.current = false;
        }
    }, [authenticationState]);

    const checkPermissions = useCallback(async (requestedType? : PermissionType) => {
        try {
            const result = await Location.getForegroundPermissionsAsync();
            setLocationGranted(result.granted);

            if (requestedType === PermissionType.LOCATION && !result.granted) {
                setSnackVisible(result.canAskAgain);
            }

            if (result.granted) {
                await syncLocation();
            }

            return requestedType === PermissionType.LOCATION ? result.granted : true;
        } catch {
            setLocationGranted(false);
            if (requestedType === PermissionType.LOCATION) {
                setSnackVisible(true);
            }
            return requestedType === PermissionType.LOCATION ? false : true;
        }
    }, [syncLocation]);

    // Enabled means an active registered target, not just the browser
    // permission: unregistering keeps Notification.permission as 'granted'.
    const checkPushPermission = useCallback(async () => {
        const availability = getPushAvailability();
        setPushAvailability(availability);
        if (availability !== 'supported'
            || authenticationState === 'unauthenticated'
            || typeof Notification === 'undefined'
            || Notification.permission !== 'granted') {
            pushCheckGeneration.current += 1;
            setPushGranted(false);
            onPushPermissionChanged?.(false);
            return false;
        }
        if (authenticationState !== 'authenticated') {
            onPushPermissionChanged?.(null);
            return false;
        }
        if (requestingRef.current) {
            return false;
        }
        const generation = ++pushCheckGeneration.current;
        onPushPermissionChanged?.(null);
        let enabled: boolean;
        try {
            const user = await getLoggedInUser();
            const data = await findUserData(user.id);
            enabled = !!data?.targetId;
        } catch {
            return false;
        }
        if (generation !== pushCheckGeneration.current) {
            return false;
        }
        if (enabled) {
            // Refresh the registered identifier in case the FCM token rotated.
            void getExistingWebPushToken().then(token => token ? registerWebPushTarget(token) : false);
        }
        setPushGranted(enabled);
        onPushPermissionChanged?.(enabled);
        return enabled;
    }, [authenticationState, onPushPermissionChanged]);

    useEffect(() => {
        onLocationPermissionChanged?.(locationGranted);
    }, [locationGranted, onLocationPermissionChanged]);

    useEffect(() => {
        void checkPermissions();
        void checkPushPermission();
        return () => {
            pushCheckGeneration.current += 1;
        };
    }, [checkPermissions, checkPushPermission]);

    useEffect(() => {
        if (typeof document === 'undefined') {
            return;
        }
        const onVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                void checkPermissions();
                void checkPushPermission();
            }
        };
        document.addEventListener('visibilitychange', onVisibilityChange);
        return () => document.removeEventListener('visibilitychange', onVisibilityChange);
    }, [checkPermissions, checkPushPermission]);

    useEffect(() => {
        if (props.visible) {
            setOverlayVisible(props.visible);
            void checkPermissions();
            void checkPushPermission();
        }
    }, [props.visible, checkPermissions, checkPushPermission]);

    // The permission may have been granted from the settings
    const onSettingsVisibleChange = (visible: boolean) => {
        setSettingsVisible(visible);
        if (!visible) {
            void checkPushPermission();
        }
    }

    const onClose = () => {
        setOverlayVisible(false);
        setSnackVisible(!locationGranted || !pushGranted);
        props.setVisible?.(false);
    }

    // The ref guards reentry in the same tick; the state drives the disabled UI.
    const runRequest = async (fn: () => Promise<boolean>): Promise<boolean> => {
        if (requestingRef.current) {
            return false;
        }
        requestingRef.current = true;
        setRequesting(true);
        try {
            return await fn();
        } finally {
            requestingRef.current = false;
            setRequesting(false);
        }
    };

    const requestLocation = () => runRequest(async () => {
            try {
                const {granted} = await Location.getForegroundPermissionsAsync();
                if (granted) {
                    setLocationGranted(true);
                    await syncLocation();
                    return true;
                }
            } catch {
            }
            try {
                const position = await getCurrentUserPosition();
                setLocationGranted(true);
                setSnackVisible(false);
                await syncLocation(position);
                return true;
            } catch {
                setLocationGranted(false);
                setSnackVisible(true);
                return false;
            }
    });

    // iOS notification permission must be requested from a user gesture.
    const requestNotifications = () => runRequest(async () => {
            const generation = ++pushCheckGeneration.current;
            const availability = getPushAvailability();
            setPushAvailability(availability);
            // Non-installed iOS and browsers without Web Push cannot subscribe.
            // Permission is enabled once Appwrite confirms the target registration.
            let registered = false;
            if (availability === 'supported') {
                const token = await requestWebPushToken();
                if (generation !== pushCheckGeneration.current) {
                    return false;
                }
                if (token) {
                    registered = await registerWebPushTarget(token);
                }
            }
            if (generation !== pushCheckGeneration.current) {
                return false;
            }
            setPushGranted(registered);
            onPushPermissionChanged?.(registered);
            return registered;
    });

    return {
        impl: {
            requestPermission: (type) => {
                switch (type) {
                    case PermissionType.LOCATION:
                        return requestLocation();
                    case PermissionType.IMAGE_PICKER:
                    case PermissionType.CALENDAR:
                        return Promise.resolve(true);
                    case PermissionType.NOTIFICATIONS:
                        return requestNotifications();
                    case PermissionType.CAMERA:
                    default:
                        return Promise.resolve(false);
                }
            }
        },
        view: (
            <Portal>
                <Overlay
                    title={i18n.t('permissions.overlay.title')}
                    titleFontFamily={fontFamily.KANIT}
                    visible={overlayVisible}
                    setVisible={setOverlayVisible}
                    dismissable={false}
                >
                    <View style={styles.overlay}>
                        <View style={{gap : spacing.SMALL}}>
                            <CustomText variant={'bodyMedium'} color={theme.colors.onBackground}>
                                {i18n.t('permissions.overlay.description')}
                            </CustomText>
                        </View>
                        <Divider/>
                        <RichHeader
                            parentStyle={{gap : spacing.NORMAL}}
                            iconSrc={'map-marker'}
                            titleAlignedIcon={true}
                            titleBold={true}
                            iconColor={locationGranted ? theme.colors.primary : theme.colors.onSurfaceVariant}
                            iconSize={iconSize.SMALL}
                            title={i18n.t('permissions.location.title')}
                            titleColor={locationGranted ? theme.colors.primary : undefined}
                            badgeText={i18n.t(locationGranted ? 'permissions.status.enabled' : 'permissions.status.disabled')}
                            badgePrimary={locationGranted}
                            titleVariant={'titleMedium'}
                            subtitleVariant={'labelMedium'}
                            subtitle={i18n.t('permissions.location.subtitle')}>
                            <IconButton
                                mode={locationGranted ? 'contained' : 'outlined'}
                                icon={locationGranted ? 'check' : 'open-in-new'}
                                disabled={locationGranted || requesting}
                                onPress={() => requestLocation()}
                            />
                        </RichHeader>
                        <Divider/>
                        <RichHeader
                            parentStyle={{gap : spacing.NORMAL}}
                            iconSrc={'bell'}
                            titleAlignedIcon={true}
                            titleBold={true}
                            iconColor={pushGranted ? theme.colors.primary : theme.colors.onSurfaceVariant}
                            iconSize={iconSize.SMALL}
                            title={i18n.t('permissions.notifications.title')}
                            titleColor={pushGranted ? theme.colors.primary : undefined}
                            badgeText={i18n.t(pushGranted ? 'permissions.status.enabled' : 'permissions.status.disabled')}
                            badgePrimary={pushGranted}
                            titleVariant={'titleMedium'}
                            subtitleVariant={'labelMedium'}
                            subtitle={i18n.t('permissions.notifications.subtitle')}>
                            <IconButton
                                mode={pushGranted ? 'contained' : 'outlined'}
                                icon={pushGranted ? 'check' : 'bell-outline'}
                                disabled={pushGranted || pushAvailability !== 'supported' || requesting}
                                onPress={() => requestNotifications()}
                            />
                        </RichHeader>
                        {
                            pushAvailability === 'supported' && authenticationState === 'authenticated' ? (
                                <Button
                                    mode={'text'}
                                    compact={true}
                                    style={styles.settingsButton}
                                    onPress={() => setSettingsVisible(true)}
                                >
                                    {i18n.t('permissions.notifications.configure')}
                                </Button>
                            ) : null
                        }
                        {
                            pushAvailability !== 'supported' ? (
                                <UnsupportedNotificationsNotice variant={'labelMedium'} color={theme.colors.onSurfaceVariant}/>
                            ) : null
                        }
                        <Divider/>
                        {
                            locationGranted && pushGranted ? (
                                <CustomText
                                    variant={'labelLarge'}
                                    color={theme.colors.primary}
                                    bolder
                                    textAlign={'center'}
                                >
                                    {i18n.t('permissions.status.allEnabled')}
                                </CustomText>
                            ) : null
                        }
                        <Button
                            onPress={onClose}
                            mode={'contained-tonal'}
                        >
                            {i18n.t('common.actions.exit')}
                        </Button>
                    </View>
                </Overlay>
                {/* Opens over the permissions overlay; it needs a session to load the user's preferences */}
                {
                    authenticationState === 'authenticated' ? (
                        <Settings visible={settingsVisible} setVisible={onSettingsVisibleChange}/>
                    ) : null
                }
                <InformationAlert
                    duration={7000}
                    visible={snackVisible}
                    setVisible={setSnackVisible}
                    type={InformationAlertType.WARNING}
                    iconSrc={'information'}
                    message={i18n.t('permissions.snackbar.message')}
                    actionText={i18n.t('permissions.snackbar.action')}
                    onActionPress={() => {
                        setSnackVisible(false);
                        setOverlayVisible(true);
                    }}
                />
            </Portal>
        )
    }
});

export default PermissionHandler;
