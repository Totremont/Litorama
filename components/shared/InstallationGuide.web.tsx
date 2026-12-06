import { useCallback, useState, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Divider, Icon, IconButton, Portal, useTheme } from 'react-native-paper';
import Overlay from '@/components/shared/Overlay';
import CustomText from '@/components/shared/CustomText';
import HorizontalView from '@/components/shared/HorizontalView';
import { fontFamily, iconSize, spacing } from '@/utils/react';
import { isRunningStandalone } from '@/services/push-service.web';
import i18n from '@/i18n';

// Minimal typing for the non-standard beforeinstallprompt event.
interface BeforeInstallPromptEvent extends Event {
    prompt: () => Promise<void>;
}

interface InstallState {
    installed: boolean,
    prompt: BeforeInstallPromptEvent | null,
}

// beforeinstallprompt fires once, so it is captured at module load and shared.
let installState: InstallState = {installed: isRunningStandalone(), prompt: null};
const installListeners = new Set<() => void>();

function setInstallState(next: InstallState) {
    installState = next;
    installListeners.forEach(listener => listener());
}

if (typeof window !== 'undefined') {
    window.addEventListener('beforeinstallprompt', (event: Event) => {
        // Keep the event so the overlay can offer a direct install.
        event.preventDefault();
        setInstallState({...installState, prompt: event as BeforeInstallPromptEvent});
    });
    window.addEventListener('appinstalled', () => setInstallState({installed: true, prompt: null}));
}

function subscribeInstallState(listener: () => void) {
    installListeners.add(listener);
    return () => {
        installListeners.delete(listener);
    };
}

function useInstallState() {
    return useSyncExternalStore(subscribeInstallState, () => installState, () => installState);
}

export interface InstallationGuideOverlayProps {
    visible: boolean,
    setVisible: (visible: boolean) => void,
}

// Explains how to install the PWA; offers a direct install when the browser allows it.
export function InstallationGuideOverlay(props: InstallationGuideOverlayProps) {
    const theme = useTheme();
    const styles = StyleSheet.create({
        overlay: {
            gap: spacing.NORMAL,
            alignItems: 'stretch',
        },
        section: {
            gap: spacing.SMALL,
        },
        actions: {
            gap: spacing.SMALL,
        },
        actionButton: {
            flex: 1,
        },
    });
    const {prompt} = useInstallState();
    const {setVisible} = props;

    const onInstallPressed = useCallback(async () => {
        if (!prompt) {
            return;
        }
        setInstallState({...installState, prompt: null});
        setVisible(false);
        await prompt.prompt();
    }, [prompt, setVisible]);

    return (
        <Portal>
            <Overlay
                title={i18n.t('shared.installApp.title')}
                titleFontFamily={fontFamily.KANIT}
                visible={props.visible}
                setVisible={props.setVisible}
                dismissable={true}
                withDismissButton={true}
            >
                <View style={styles.overlay}>
                    <CustomText variant={'bodyMedium'} color={theme.colors.onBackground}>
                        {i18n.t('shared.installApp.description')}
                    </CustomText>
                    <Divider />
                    <View style={styles.section}>
                        <HorizontalView>
                            <Icon
                                source={'google-chrome'}
                                size={iconSize.SMALL}
                                color={theme.colors.onSurfaceVariant}
                            />
                            <Icon
                                source={'firefox'}
                                size={iconSize.SMALL}
                                color={theme.colors.onSurfaceVariant}
                            />
                            <Icon
                                source={'microsoft-edge'}
                                size={iconSize.SMALL}
                                color={theme.colors.onSurfaceVariant}
                            />
                            <CustomText variant={'titleSmall'} bold color={theme.colors.onSurface}>
                                {i18n.t('shared.installApp.chromiumTitle')}
                            </CustomText>
                        </HorizontalView>
                        <CustomText variant={'bodyMedium'} color={theme.colors.onSurfaceVariant}>
                            {i18n.t('shared.installApp.chromiumSteps')}
                        </CustomText>
                    </View>
                    <Divider />
                    <View style={styles.section}>
                        <HorizontalView>
                            <Icon
                                source={'apple'}
                                size={iconSize.SMALL}
                                color={theme.colors.onSurfaceVariant}
                            />
                            <Icon
                                source={'apple-safari'}
                                size={iconSize.SMALL}
                                color={theme.colors.onSurfaceVariant}
                            />
                            <CustomText variant={'titleSmall'} bold color={theme.colors.onSurface}>
                                {i18n.t('shared.installApp.safariTitle')}
                            </CustomText>
                        </HorizontalView>
                        <CustomText variant={'bodyMedium'} color={theme.colors.onSurfaceVariant}>
                            {i18n.t('shared.installApp.safariSteps')}
                        </CustomText>
                    </View>
                    <Divider />
                    <HorizontalView style={styles.actions}>
                        <Button
                            mode={'contained-tonal'}
                            style={styles.actionButton}
                            onPress={() => props.setVisible(false)}
                        >
                            {i18n.t('common.actions.exit')}
                        </Button>
                        {
                            prompt ? (
                                <Button
                                    mode={'contained'}
                                    icon={'download-outline'}
                                    style={styles.actionButton}
                                    onPress={() => void onInstallPressed()}
                                >
                                    {i18n.t('shared.installApp.install')}
                                </Button>
                            ) : null
                        }
                    </HorizontalView>
                </View>
            </Overlay>
        </Portal>
    );
}

export interface UnsupportedNotificationsNoticeProps {
    variant: 'bodyMedium' | 'labelMedium',
    color: string,
}

// Shown when this browser cannot receive notifications; links to the guide unless installed.
export function UnsupportedNotificationsNotice(props: UnsupportedNotificationsNoticeProps) {
    const theme = useTheme();
    const {installed} = useInstallState();
    const [guideVisible, setGuideVisible] = useState(false);
    if (installed) {
        return (
            <CustomText variant={props.variant} color={props.color}>
                {i18n.t('shared.installApp.notificationsUnsupported')}
            </CustomText>
        );
    }
    const [before, after] = i18n.t('shared.installApp.notificationsInstall').split('{link}');
    return (
        <>
            <CustomText variant={props.variant} color={props.color}>
                {before}
                <CustomText
                    variant={props.variant}
                    color={theme.colors.primary}
                    bold
                    onPress={() => setGuideVisible(true)}
                >
                    {i18n.t('shared.installApp.notificationsInstallLink')}
                </CustomText>
                {after}
            </CustomText>
            <InstallationGuideOverlay visible={guideVisible} setVisible={setGuideVisible}/>
        </>
    );
}

// AppBar button that opens the guide; only rendered inside a browser tab.
export default function InstallationGuide() {
    const theme = useTheme();
    const {installed} = useInstallState();
    const [overlayVisible, setOverlayVisible] = useState(false);

    if (installed) {
        return null;
    }

    return (
        <View>
            <IconButton
                icon={'download-outline'}
                iconColor={theme.colors.onSurface}
                onPress={() => setOverlayVisible(true)}
            />
            <InstallationGuideOverlay visible={overlayVisible} setVisible={setOverlayVisible}/>
        </View>
    );
}
