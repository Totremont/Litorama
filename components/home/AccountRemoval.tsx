import {useContext, useRef, useState} from "react";
import {View} from "react-native";
import {Button, Portal} from "react-native-paper";
import {useRouter} from "expo-router";
import {AppGlobalContext, routes, spacing, useExtendedTheme} from "@/utils/react";
import Overlay from "@/components/shared/Overlay";
import CustomText from "@/components/shared/CustomText";
import {InformationAlert, InformationAlertType} from "@/components/shared/InformationAlert";
import {requestAccountRemoval} from "@/services/account-removal-service";
import i18n from "@/i18n";

const REQUIRED_CONFIRMATIONS = 3;

export default function AccountRemoval() {
    const theme = useExtendedTheme();
    const router = useRouter();
    const {
        assistantProcessing,
        setLoginNotice,
        setPushGranted,
        setAppBarMenuVisible,
        setAuthenticationState,
    } = useContext(AppGlobalContext);

    const [visible, setVisible] = useState(false);
    const [remaining, setRemaining] = useState(REQUIRED_CONFIRMATIONS);
    const [sending, setSending] = useState(false);
    const [alert, setAlert] = useState<{type: InformationAlertType, message: string}>();
    const remainingRef = useRef(REQUIRED_CONFIRMATIONS);
    const sendingRef = useRef(false);

    const reset = () => {
        remainingRef.current = REQUIRED_CONFIRMATIONS;
        sendingRef.current = false;
        setRemaining(REQUIRED_CONFIRMATIONS);
        setSending(false);
        setAlert(undefined);
    };

    const close = () => {
        setVisible(false);
        reset();
    };

    const onConfirm = () => {
        if (sendingRef.current) {
            return;
        }
        if (remainingRef.current > 1) {
            remainingRef.current -= 1;
            setRemaining(remainingRef.current);
            setAlert({
                type: InformationAlertType.WARNING,
                message: remainingRef.current === 1
                    ? i18n.t('home.accountRemoval.remainingSingular')
                    : i18n.t('home.accountRemoval.remainingPlural', {count: remainingRef.current}),
            });
            return;
        }
        sendingRef.current = true;
        setSending(true);
        requestAccountRemoval().then(closed => {
            setLoginNotice(closed ? 'removalRequested' : 'removalRequestedSessionError');
            setPushGranted(false);
            setAppBarMenuVisible(false);
            setAuthenticationState('unauthenticated');
            router.replace(routes.LOGIN);
        }).catch(() => {
            sendingRef.current = false;
            setSending(false);
            setAlert({
                type: InformationAlertType.ERROR,
                message: i18n.t('home.accountRemoval.requestError'),
            });
        });
    };

    return (
        <>
            <Button
                mode={'contained'}
                buttonColor={theme.colors.error}
                textColor={theme.colors.onError}
                icon={'delete'}
                disabled={assistantProcessing}
                onPress={() => setVisible(true)}
            >
                {i18n.t('home.accountRemoval.button')}
            </Button>
            <Portal>
                <Overlay
                    visible={visible}
                    setVisible={setVisible}
                    title={i18n.t('home.accountRemoval.title')}
                    dismissable={!sending}
                    withDismissButton={!sending}
                    onDismiss={reset}
                    onCancel={close}
                    onConfirm={onConfirm}
                    onConfirmText={remaining === 1
                        ? i18n.t('home.accountRemoval.confirmFinal')
                        : i18n.t('home.accountRemoval.confirm', {count: remaining})}
                    confirmColors={{color: theme.colors.error, onColor: theme.colors.onError}}
                    confirmDisabled={sending}
                >
                    <View style={{gap: spacing.NORMAL}}>
                        <CustomText variant={'bodyMedium'}>
                            {i18n.t('home.accountRemoval.description')}
                        </CustomText>
                        <CustomText variant={'bodyMedium'} bold>
                            {i18n.t('home.accountRemoval.irreversible')}
                        </CustomText>
                    </View>
                </Overlay>
                <InformationAlert
                    visible={!!alert}
                    setVisible={(next) => { if (!next) setAlert(undefined); }}
                    type={alert?.type}
                    iconSrc="information"
                    message={alert?.message ?? ''}
                />
            </Portal>
        </>
    );
}
