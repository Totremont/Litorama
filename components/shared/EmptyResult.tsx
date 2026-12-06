import {Icon, useTheme} from 'react-native-paper'
import {StyleSheet, View} from "react-native";
import {iconSize, spacing} from "@/utils/react";
import {HasParentStyle} from "@/utils/types/shared-types";
import {thisOrThat} from "@/utils/resources";
import CustomText from "@/components/shared/CustomText";
import i18n from "@/i18n";

interface NoItemsViewProps {
    title? : string,
    subtitle? : string,
    icon? : string,
    iconColor? : string,
    contrast?: boolean,
}
export default function EmptyResult(props : NoItemsViewProps & HasParentStyle) {
    const theme = useTheme();
    const styles = StyleSheet.create({
        container: {
            flexDirection: 'row',
            alignItems: 'center',
            gap : spacing.NORMAL,
        }
    })
    return (
        <View style={[styles.container, props.parentStyle]}>
            <Icon
                size={iconSize.NORMAL}
                source={thisOrThat(props.icon, 'leaf-off')}
                color={props.iconColor ? props.iconColor : theme.colors.primary}
            />
            <View style={{gap : spacing.SMALL_EXTRA}}>
                <CustomText
                    contrast={props.contrast}
                    color={props.contrast ? theme.colors.inverseOnSurface : theme.colors.onSurface}
                    variant={'titleSmall'}
                    bold
                >
                    {
                        thisOrThat(props.title, i18n.t('shared.emptyResult.title'))
                    }
                </CustomText>
                <CustomText variant={'bodyMedium'} contrast={props.contrast} color={props.contrast ? theme.colors.inverseOnSurface : theme.colors.onSurface}>
                    {
                        thisOrThat(props.subtitle, i18n.t('shared.emptyResult.description'))
                    }
                </CustomText>
            </View>
        </View>
    )
}