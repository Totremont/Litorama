import i18n from "@/i18n";
import {View} from "react-native";
import {fontFamily, spacing} from "@/utils/react";
import CustomText from "@/components/shared/CustomText";
import {Button, Divider, Portal, useTheme} from "react-native-paper";
import KeyRow from "@/components/shared/KeyRow";
import Overlay from "@/components/shared/Overlay";
import HorizontalView from "@/components/shared/HorizontalView";
import {InformationAlert, InformationAlertType} from "@/components/shared/InformationAlert";
import {openLegalPage} from "@/utils/legal";
import {useState} from "react";

export interface PrivacyDisclaimerProps {
    visible: boolean,
    setVisible: (visible: boolean) => any,
}

export default function PrivacyDisclaimer(props: PrivacyDisclaimerProps) {
    const theme = useTheme();
    const [legalError, setLegalError] = useState(false);

    const onMoreDetails = async () => {
        try {
            await openLegalPage('privacy');
            props.setVisible(false);
        } catch {
            setLegalError(true);
        }
    }

    return (
        <>
            <Overlay
                title={i18n.t('login.privacy.title')}
                titleFontFamily={fontFamily.KANIT}
                visible={props.visible}
                setVisible={props.setVisible}
                dismissable={true}
            >
                <View style={{gap: spacing.SMALL}}>
                    <CustomText
                        variant={'bodyMedium'}
                        color={theme.colors.onSurfaceVariant}
                    >
                        {i18n.t('login.privacy.description')}
                    </CustomText>
                    <Divider/>
                    <KeyRow
                        title={i18n.t('login.privacy.identityTitle')}
                        titleVariant={'labelLarge'} icon={'account'}
                        titleColor={theme.colors.onSurfaceVariant}
                    >
                        {i18n.t('login.privacy.identityDescription')}
                    </KeyRow>
                    <Divider/>
                    <KeyRow
                        title={i18n.t('login.privacy.locationTitle')}
                        titleVariant={'labelLarge'}
                        icon={'map-marker'}
                        titleColor={theme.colors.onSurfaceVariant}
                    >
                        {i18n.t('login.privacy.locationDescription')}
                    </KeyRow>
                    <Divider/>
                    <KeyRow
                        title={i18n.t('login.privacy.imagesTitle')}
                        titleVariant={'labelLarge'} icon={'camera'}
                        titleColor={theme.colors.onSurfaceVariant}
                    >
                        {i18n.t('login.privacy.imagesDescription')}
                    </KeyRow>
                    <Divider/>
                    <KeyRow
                        title={i18n.t('login.privacy.nonProfitTitle')}
                        titleVariant={'labelLarge'}
                        icon={'currency-usd-off'}
                        titleColor={theme.colors.onSurfaceVariant}
                    >
                        {i18n.t('login.privacy.nonProfitDescription')}
                    </KeyRow>
                    <Divider/>
                    <HorizontalView style={{marginTop: spacing.NORMAL}}>
                        <Button
                            mode={'outlined'}
                            style={{flex: 1}}
                            onPress={onMoreDetails}
                        >
                            {i18n.t('login.privacy.moreDetails')}
                        </Button>
                        <Button
                            mode={'contained-tonal'}
                            style={{flex: 1}}
                            onPress={() => props.setVisible(false)}
                        >
                            {i18n.t('common.actions.understood')}
                        </Button>
                    </HorizontalView>
                </View>
            </Overlay>
            <Portal>
                <InformationAlert
                    visible={legalError}
                    setVisible={setLegalError}
                    message={i18n.t('common.errors.generic')}
                    type={InformationAlertType.ERROR}
                />
            </Portal>
        </>
    )
}
