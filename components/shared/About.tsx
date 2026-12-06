import Overlay from "@/components/shared/Overlay";
import {View, StyleSheet} from "react-native";
import {useState} from "react";
import CustomText from "@/components/shared/CustomText";
import {Button, Divider, IconButton, Portal, useTheme} from "react-native-paper";
import {borderRadius, fontFamily, fontSize, spacing} from "@/utils/react";
import HorizontalView from "@/components/shared/HorizontalView";
import {InformationAlert, InformationAlertType} from "@/components/shared/InformationAlert";
import i18n from "@/i18n";
import { openURL } from "expo-linking";
import {externalWebSites} from "@/utils/resources";
import {openLegalPage} from "@/utils/legal";
import Constants from "expo-constants";

export interface AboutProps {
    visible : boolean,
    setVisible : (visible : boolean) => any
}
export default function About(props : AboutProps) {
    const theme = useTheme();
    const [legalError, setLegalError] = useState(false);
    const styles = StyleSheet.create({
        headline : {
            padding : spacing.SMALL,
            backgroundColor : theme.colors.surfaceVariant,
            borderRadius : borderRadius.NORMAL,
            alignItems : 'center',
        }
    })

    // The about page holds the contact details and the news sources
    const onMoreDetails = async () => {
        try {
            await openLegalPage('about');
            props.setVisible(false);
        } catch {
            setLegalError(true);
        }
    }

    return (
        <>
            <Overlay
                visible={props.visible}
                setVisible={props.setVisible}
                dismissable={true}
                title={i18n.t('shared.about.title')}
                withDismissButton={true}
            >
                <View style={{gap : spacing.NORMAL, alignItems : 'stretch'}}>
                    <View style={styles.headline}>
                        <CustomText
                            style={{fontSize : fontSize.CUSTOM(40)}}
                            fontFamily={fontFamily.GREAT_VIBES}
                            color={theme.colors.onSurfaceVariant}
                        >
                            {i18n.t('shared.appName')}
                        </CustomText>
                        <CustomText variant={'labelLarge'} bold color={theme.colors.onSurfaceVariant}>
                            {i18n.t('shared.about.version', {version: Constants.expoConfig?.version ?? ''})}
                        </CustomText>
                    </View>
                    <View style={{gap : spacing.NORMAL}}>
                        <CustomText variant={'bodyMedium'} color={theme.colors.onSurfaceVariant}>
                            {i18n.t('shared.about.intro')}
                        </CustomText>
                        <CustomText variant={'bodyMedium'} bold color={theme.colors.onSurface}>
                            {i18n.t('shared.about.disclaimer')}
                        </CustomText>
                        <Divider/>
                        <CustomText variant={'bodyMedium'} color={theme.colors.onSurfaceVariant}>
                            {i18n.t('shared.about.aiNote')}
                            {' ' + i18n.t('shared.about.aiDisclaimer')}
                        </CustomText>
                        <CustomText variant={'bodyMedium'} bold color={theme.colors.onBackground}>
                            {i18n.t('shared.about.recommendSources')}
                        </CustomText>
                    </View>
                    <View style={{gap : spacing.SMALL_EXTRA}}>
                        <CustomText variant={'bodyMedium'} color={theme.colors.onSurface}>
                            {i18n.t('shared.about.createdBy')} <CustomText variant={'bodyMedium'} bold color={theme.colors.onBackground}>Ezequiel Izaguirre</CustomText>
                        </CustomText>
                        <HorizontalView>
                            <IconButton
                                icon={'github'}
                                mode={'contained'}
                                onPress={() => openURL(externalWebSites.author.github)}
                            />
                            <IconButton
                                icon={'linkedin'}
                                mode={'contained'}
                                onPress={() => openURL(externalWebSites.author.linkedin)}
                            />
                        </HorizontalView>
                    </View>
                    <Divider/>
                    <HorizontalView>
                        <Button
                            mode={'outlined'}
                            onPress={onMoreDetails}
                            style={{flex : 1}}
                        >
                            {i18n.t('shared.about.moreDetails')}
                        </Button>
                        <Button
                            mode={'contained-tonal'}
                            onPress={() => props.setVisible(false)}
                            style={{flex : 1}}
                        >
                            {i18n.t('shared.about.back')}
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
