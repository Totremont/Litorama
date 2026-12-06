import {Button, Divider, IconButton, Portal, useTheme} from "react-native-paper";
import {AppGlobalContext, components, fontFamily, iconSize, spacing} from "@/utils/react";
import {AppState, StyleSheet, View} from "react-native";
import {useCallback, useContext, useEffect, useRef, useState} from 'react';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import * as Linking from 'expo-linking';
import Overlay from "@/components/shared/Overlay";
import RichHeader from "@/components/shared/RichHeader";
import Settings from "@/components/shared/Settings";
import {actionByPlatform} from "@/utils/resources";
import CustomText from "@/components/shared/CustomText";
import * as Notifications from 'expo-notifications';
import * as Calendar from 'expo-calendar';
import {InformationAlert, InformationAlertType} from "@/components/shared/InformationAlert";
import i18n from "@/i18n";
import {PermissionType} from "@/utils/types/shared-types";
import { convertUserLocation } from "@/services/map-service";
import { getLoggedInUser } from "@/services/auth-service";
import { findUserData, updateUserLocation } from "@/services/data-service";
import { convertToPoint } from "@/utils/appwrite";

export interface PermissionHandlerProps {
    visible?: boolean,
    setVisible?: (visible: boolean) => any,
    onLocationPermissionChanged?: (granted: boolean) => void,
    onPushPermissionChanged?: (granted: boolean | null) => void,

}

export interface PermissionAPI {
    requestPermission: (type: PermissionType) => Promise<boolean>,
}

// Minimum interval between location updates in milliseconds (10 minutes)
const LOCATION_UPDATE_INTERVAL = 10 * 60 * 1000;

const styles = StyleSheet.create({
    overlay: {
        gap: spacing.NORMAL,
        alignItems: 'stretch',
    },
    settingsButton: {
        alignSelf: 'flex-start',
        marginTop: -spacing.NORMAL,
        marginLeft: -spacing.SMALL,
    },
})

const PermissionHandler = components.withAPI<PermissionAPI, PermissionHandlerProps>(
    props => {
        const theme = useTheme();
        const {onLocationPermissionChanged, onPushPermissionChanged} = props;
        const [overlayVisible, setOverlayVisible] = useState(false);
        // Snack is used as a less invasive reminder
        const [snackVisible, setSnackVisible] = useState(false);
        const [locationGranted, setLocationGranted] = useState(false);
        const [cameraGranted, setCameraGranted] = useState(false);
        const [imagePickerGranted, setImagePickerGranted] = useState(false);
        const [pushGranted, setPushGranted] = useState(false);
        const [calendarGranted, setCalendarGranted] = useState(false);
        const [requesting, setRequesting] = useState(false);
        const requestingRef = useRef(false);
        const [settingsVisible, setSettingsVisible] = useState(false);

        const {authenticationState} = useContext(AppGlobalContext);
        // Throttle per user; only successful writes count, so a failed attempt is retried
        const lastSuccessfulSync = useRef<{userId: string, at: number} | null>(null);
        const syncInFlight = useRef(false);
        // Discards results of a sync that started under a previous session
        const authGeneration = useRef(0);

        const appState = useRef(AppState.currentState);
        const pushCheckGeneration = useRef(0);

        const checkPushPermission = useCallback(async () => {
            const generation = ++pushCheckGeneration.current;
            onPushPermissionChanged?.(null);
            try {
                const result = await Notifications.getPermissionsAsync();
                if (generation === pushCheckGeneration.current) {
                    setPushGranted(result.granted);
                    onPushPermissionChanged?.(result.granted);
                }
                return result;
            } catch {
                return {granted: false, canAskAgain: false};
            }
        }, [onPushPermissionChanged]);

        useEffect(() => {
            authGeneration.current += 1;
            lastSuccessfulSync.current = null;
        }, [authenticationState]);

        // Saves the user's location only with an active session (e.g. never from the login screen)
        const syncLocation = useCallback(async () => {
            if (authenticationState !== 'authenticated' || syncInFlight.current) {
                return;
            }
            syncInFlight.current = true;
            const generation = authGeneration.current;
            try {
                const user = await getLoggedInUser();
                const last = lastSuccessfulSync.current;
                if (generation !== authGeneration.current
                    || (last && last.userId === user.id && Date.now() - last.at < LOCATION_UPDATE_INTERVAL)) {
                    return;
                }
                const data = await findUserData(user.id);
                if (generation !== authGeneration.current || data.pendingRemoval === true) {
                    return;
                }
                let position = await Location.getLastKnownPositionAsync();
                if (!position) {
                    try {
                        position = await Location.getCurrentPositionAsync();
                    } catch {
                        console.log('Error requesting current location. The service is unavailable, probably due to a missing network connection.');
                    }
                }
                const location = position ? convertUserLocation(position) : undefined;
                if (!location || generation !== authGeneration.current) {
                    return;
                }
                const saved = await updateUserLocation(user.id, convertToPoint(location));
                if (saved && generation === authGeneration.current) {
                    lastSuccessfulSync.current = {userId: user.id, at: Date.now()};
                }
            } catch {
                // No session or backend unavailable: retried on the next permission check
            } finally {
                syncInFlight.current = false;
            }
        }, [authenticationState]);

        const checkPermissions = useCallback(async (requestedType? : PermissionType) => {
            const [
                locationResult,
                cameraResult,
                imagePickerResult,
                pushResult,
                calendarResult,
            ] = await Promise.all([
                Location.getForegroundPermissionsAsync(),
                ImagePicker.getCameraPermissionsAsync(),
                ImagePicker.getMediaLibraryPermissionsAsync(),
                checkPushPermission(),
                Calendar.getCalendarPermissions(),
            ]);

            setLocationGranted(locationResult.granted);
            setCameraGranted(cameraResult.granted);
            setImagePickerGranted(imagePickerResult.granted);
            setCalendarGranted(calendarResult.granted);

            if(locationResult.granted) {
                // Not awaited so the permission answer never waits on the network
                void syncLocation();
            }

            if (requestedType) {
                let requestGranted = true;
                requestGranted = PermissionType.NOTIFICATIONS === requestedType ? pushResult.granted : requestGranted;
                requestGranted = PermissionType.LOCATION === requestedType ? locationResult.granted : requestGranted;
                requestGranted = PermissionType.CAMERA === requestedType ? cameraResult.granted : requestGranted;
                requestGranted = PermissionType.IMAGE_PICKER === requestedType ? imagePickerResult.granted : requestGranted;
                requestGranted = PermissionType.CALENDAR === requestedType ? calendarResult.granted : requestGranted;
                if (!requestGranted) {
                    // Only open if we can askAgain
                    let canAskAgain = PermissionType.NOTIFICATIONS === requestedType ? pushResult.canAskAgain : false;
                    canAskAgain = canAskAgain || PermissionType.CAMERA === requestedType ? cameraResult.canAskAgain : false;
                    canAskAgain = canAskAgain || PermissionType.IMAGE_PICKER === requestedType ? imagePickerResult.canAskAgain : false;
                    canAskAgain = canAskAgain || PermissionType.LOCATION === requestedType ? locationResult.canAskAgain : false;
                    canAskAgain = canAskAgain || PermissionType.CALENDAR === requestedType ? calendarResult.canAskAgain : false;

                    setSnackVisible(canAskAgain)
                }
                return requestGranted;
            }
            return locationResult.granted
                && cameraResult.granted
                && imagePickerResult.granted
                && pushResult.granted
                && calendarResult.granted;
        }, [checkPushPermission, syncLocation]);

        // The permission may have been granted from the settings
        const onSettingsVisibleChange = (visible: boolean) => {
            setSettingsVisible(visible);
            if (!visible) {
                checkPermissions().catch(() => {});
            }
        }

        const onClose = () => {
            const someMissing = !locationGranted || !cameraGranted || !imagePickerGranted || !pushGranted || !calendarGranted;
            setOverlayVisible(false);
            setSnackVisible(someMissing);
            if (props.setVisible) {
                props.setVisible(false);
            }
        }

        // Runs fn while 'requesting' so buttons cannot be pressed twice.
        const runRequest = useCallback(async (fn: () => Promise<boolean>): Promise<boolean> => {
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
        }, []);

        const requestLocation = (openSettings = false) => runRequest(async () => {
            const {granted, canAskAgain} = await Location.getForegroundPermissionsAsync();
            if(granted) {
                return true;
            }
            if (canAskAgain) {
                await Location.requestForegroundPermissionsAsync();
            } else if (openSettings) {
                await actionByPlatform(
                    () => Linking.openSettings(),
                    () => Linking.openSettings()
                )
            }
            return checkPermissions(PermissionType.LOCATION);
        })

        const requestCamera = (openSettings = false) => runRequest(async () => {
            const {granted, canAskAgain} = await ImagePicker.getCameraPermissionsAsync();
            if(granted) {
                return true;
            }
            if (canAskAgain) {
                 await ImagePicker.requestCameraPermissionsAsync();
            } else if (openSettings) {
                await actionByPlatform(
                    () => Linking.openSettings(),
                    () => Linking.openSettings()
                )
            }
            return checkPermissions(PermissionType.CAMERA);
        })

        const requestImagePicker = (openSettings = false) => runRequest(async () => {
            const {granted, canAskAgain} = await ImagePicker.getMediaLibraryPermissionsAsync();
            if(granted) {
                return true;
            }
            if (canAskAgain) {
                await ImagePicker.requestMediaLibraryPermissionsAsync();
            } else if (openSettings) {
                await actionByPlatform(
                    () => Linking.openSettings(),
                    () => Linking.openSettings()
                )
            }
            return checkPermissions(PermissionType.IMAGE_PICKER);
        })

        const requestPushNotification = (openSettings = false) => runRequest(async () => {
            const {granted, canAskAgain} = await checkPushPermission();
            if(granted) {
                return true;
            }
            if (canAskAgain) {
                await Notifications.requestPermissionsAsync();
            } else if (openSettings) {
                await actionByPlatform(
                    () => Linking.openSettings(),
                    () => Linking.openSettings()
                )
            }
            return checkPermissions(PermissionType.NOTIFICATIONS);
        })

        const requestCalendar = (openSettings = false) => runRequest(async () => {
            const {granted, canAskAgain} = await Calendar.getCalendarPermissions();
            if(granted) {
                return true;
            }
            if (canAskAgain) {
                await Calendar.requestCalendarPermissions();
            } else if (openSettings) {
                await actionByPlatform(
                    () => Linking.openSettings(),
                    () => Linking.openSettings()
                )
            }
            return checkPermissions(PermissionType.CALENDAR);
        })

        useEffect(() => {
            if (props.visible) {
                setOverlayVisible(props.visible);
            }
        }, [props.visible]);

        useEffect(() => {
            onLocationPermissionChanged?.(locationGranted);
        }, [locationGranted, onLocationPermissionChanged]);

        useEffect(() => {
            checkPermissions().catch(() => {});
        }, [overlayVisible, checkPermissions]);

        useEffect(() => {
            const subscription = AppState.addEventListener('change', (nextAppState) => {
                if (
                    appState.current.match(/inactive|background/) && nextAppState === 'active'
                ) {
                    checkPermissions().catch(() => {});
                }
                appState.current = nextAppState;
            });
            return () => {
                subscription.remove();
            };
        }, [checkPermissions]);

        return (
            {
                impl: {
                    requestPermission: (type) => {
                        switch (type) {
                            case PermissionType.CALENDAR:
                                return requestCalendar();
                            case PermissionType.NOTIFICATIONS:
                                return requestPushNotification();
                            case PermissionType.LOCATION:
                                return requestLocation();
                            case PermissionType.CAMERA:
                                return requestCamera();
                            case PermissionType.IMAGE_PICKER:
                                return requestImagePicker();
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
                                <CustomText variant={'bodyMedium'} color={theme.colors.onBackground}>
                                    {i18n.t('permissions.overlay.description')}
                                </CustomText>
                                <Divider/>
                                <RichHeader
                                    parentStyle={{gap: spacing.NORMAL}}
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
                                        onPress={() => requestLocation(true)}
                                    />
                                </RichHeader>
                                <Divider/>
                                <RichHeader
                                    parentStyle={{gap: spacing.NORMAL}}
                                    iconSrc={'camera'}
                                    titleAlignedIcon={true}
                                    titleBold={true}
                                    iconColor={cameraGranted ? theme.colors.primary : theme.colors.onSurfaceVariant}
                                    iconSize={iconSize.SMALL}
                                    title={i18n.t('permissions.camera.title')}
                                    titleColor={cameraGranted ? theme.colors.primary : undefined}
                                    badgeText={i18n.t(cameraGranted ? 'permissions.status.enabled' : 'permissions.status.disabled')}
                                    badgePrimary={cameraGranted}
                                    titleVariant={'titleMedium'}
                                    subtitleVariant={'labelMedium'}
                                    subtitle={i18n.t('permissions.camera.subtitle')}>
                                    <IconButton
                                        mode={cameraGranted ? 'contained' : 'outlined'}
                                        icon={cameraGranted ? 'check' : 'open-in-new'}
                                        disabled={cameraGranted || requesting}
                                        onPress={() => requestCamera(true)}
                                    />
                                </RichHeader>
                                <Divider/>
                                <RichHeader
                                    parentStyle={{gap: spacing.NORMAL}}
                                    iconSrc={'image'}
                                    titleAlignedIcon={true}
                                    titleBold={true}
                                    iconColor={imagePickerGranted ? theme.colors.primary : theme.colors.onSurfaceVariant}
                                    iconSize={iconSize.SMALL}
                                    title={i18n.t('permissions.imagePicker.title')}
                                    titleColor={imagePickerGranted ? theme.colors.primary : undefined}
                                    badgeText={i18n.t(imagePickerGranted ? 'permissions.status.enabled' : 'permissions.status.disabled')}
                                    badgePrimary={imagePickerGranted}
                                    titleVariant={'titleMedium'}
                                    subtitleVariant={'labelMedium'}
                                    subtitle={i18n.t('permissions.imagePicker.subtitle')}>
                                    <IconButton
                                        mode={imagePickerGranted ? 'contained' : 'outlined'}
                                        icon={imagePickerGranted ? 'check' : 'open-in-new'}
                                        disabled={imagePickerGranted || requesting}
                                        onPress={() => requestImagePicker(true)}
                                    />
                                </RichHeader>
                                <Divider/>
                                <RichHeader
                                    parentStyle={{gap: spacing.NORMAL}}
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
                                        icon={pushGranted ? 'check' : 'open-in-new'}
                                        disabled={pushGranted || requesting}
                                        onPress={() => requestPushNotification(true)}
                                    />
                                </RichHeader>
                                {
                                    authenticationState === 'authenticated' ? (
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
                                <Divider/>
                                <RichHeader
                                    parentStyle={{gap: spacing.NORMAL}}
                                    iconSrc={'calendar-clock'}
                                    titleAlignedIcon={true}
                                    titleBold={true}
                                    iconColor={calendarGranted ? theme.colors.primary : theme.colors.onSurfaceVariant}
                                    iconSize={iconSize.SMALL}
                                    title={i18n.t('permissions.calendar.title')}
                                    titleColor={calendarGranted ? theme.colors.primary : undefined}
                                    badgeText={i18n.t(calendarGranted ? 'permissions.status.enabled' : 'permissions.status.disabled')}
                                    badgePrimary={calendarGranted}
                                    titleVariant={'titleMedium'}
                                    subtitleVariant={'labelMedium'}
                                    subtitle={i18n.t('permissions.calendar.subtitle')}>
                                    <IconButton
                                        mode={calendarGranted ? 'contained' : 'outlined'}
                                        icon={calendarGranted ? 'check' : 'open-in-new'}
                                        disabled={calendarGranted || requesting}
                                        onPress={() => requestCalendar(true)}
                                    />
                                </RichHeader>
                                <Divider/>
                                {
                                    cameraGranted && imagePickerGranted && locationGranted && pushGranted && calendarGranted ? (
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
        )
    })

export default PermissionHandler;