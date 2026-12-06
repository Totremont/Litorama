import {DimensionValue, Platform, StyleSheet, View} from "react-native";
import {Icon,ActivityIndicator, Button, Surface, useTheme} from "react-native-paper";
import {appWidth, borderRadius, customColors, fontFamily, iconSize, size, spacing} from "@/utils/react";
import CustomText from "@/components/shared/CustomText";
import CustomDivider from "@/components/shared/CustomDivider";

import {HasParentStyle} from "@/utils/types/shared-types";
import i18n from "@/i18n";

export interface EcoBannerProps {
    analyzing? : boolean,
    onAnalyze : () => any,
    onCancel : () => any,
}
export default function EcoBanner(props : EcoBannerProps & HasParentStyle) {
    const theme = useTheme();
    const styles = StyleSheet.create({
        container: {
            borderRadius : borderRadius.BIG,
            backgroundColor : theme.colors.primaryContainer,
            alignItems : 'center',
            padding : spacing.NORMAL,
            gap : spacing.NORMAL,
            flexDirection : 'row',
            width : '95%',
            maxWidth : Platform.OS === 'web' ? size.CUSTOM(appWidth.mobile) : '95%' as DimensionValue
        },
        icon : {
            padding : spacing.SMALL,
            borderRadius : borderRadius.FULL,
            backgroundColor : theme.colors.primary,
        }
    });

    return (
        <Surface style={[styles.container, props.parentStyle]} elevation={3}>
            <View style={{alignItems : 'center'}}>
                <View style={styles.icon}>
                    {
                        props.analyzing ? (
                            <ActivityIndicator color={theme.colors.onPrimary}/>
                        ) : (
                            <Icon size={iconSize.SMALL} source={'star-four-points'} color={theme.colors.onPrimary}/>
                        )
                    }
                </View>
            </View>
            <View style={{flex : 1, gap : spacing.SMALL_EXTRA}}>
                <CustomText
                    variant={'headlineSmall'}
                    color={theme.colors.onPrimaryContainer}
                    bold
                    fontFamily={fontFamily.ALEX_BRUSH}

                >
                    {i18n.t('assistant.banner.title')}
                </CustomText>
                <CustomDivider
                    color={customColors.withOpacity(0.3, theme.colors.onPrimaryContainer)}
                    style={{marginTop : -spacing.SMALL}}
                />
                <CustomText
                    variant={'titleSmall'}
                    color={theme.colors.onPrimaryContainer}
                    bold
                    textAlign={'left'}
                >
                    {
                        props.analyzing
                            ? i18n.t('assistant.banner.analyzingTitle')
                            : i18n.t('assistant.banner.idleTitle')
                    }
                </CustomText>
                <CustomText
                    variant={'bodySmall'}
                    textAlign={'left'}
                    color={customColors.withOpacity(0.85, theme.colors.onPrimaryContainer)}
                >
                    {
                        props.analyzing
                            ? i18n.t('assistant.banner.analyzingSubtitle')
                            : i18n.t('assistant.banner.idleSubtitle')
                    }
                </CustomText>
            </View>
            <View style={{gap : spacing.SMALL}}>
                <Button
                    mode="contained"
                    icon={props.analyzing ? undefined : 'magnify'}
                    style={{paddingVertical : spacing.SMALL}}
                    disabled={props.analyzing}
                    onPress={props.onAnalyze}
                >
                    {
                        props.analyzing
                            ? i18n.t('assistant.banner.analyzing')
                            : i18n.t('assistant.banner.analyze')
                    }
                </Button>
                {
                    !props.analyzing ? (
                        <Button
                            mode={'contained'}
                            buttonColor={theme.colors.onPrimary}
                            textColor={theme.colors.primary}
                            icon={'close'}
                            disabled={props.analyzing}
                            onPress={props.onCancel}
                        >
                            {i18n.t('assistant.banner.cancel')}
                        </Button>
                    ) : null
                }
            </View>
        </Surface>
    )
}