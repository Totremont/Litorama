import {StyleSheet, View, ViewStyle} from "react-native";
import {borderRadius, iconSize, spacing} from "@/utils/react";
import {Icon} from "react-native-paper";
import {ReactNode} from "react";
import {CustomIcon} from "@/utils/resources";
import CustomText from "@/components/shared/CustomText";
import {HasParentStyle} from "@/utils/types/shared-types";

export interface ViewIconProps {
    iconSrc : string,
    backgroundColor : string,
    iconColor : string,
    textColor? : string,
    bold? : boolean,
    iconStyle? : ViewStyle,
    customIcon? : boolean
    children? : ReactNode,
}
export default function ViewIcon(props : ViewIconProps & HasParentStyle): ReactNode {
    const styles = StyleSheet.create({
        feat: {
            alignItems: "center",
            gap: spacing.SMALL,
        },
        icon: {
            borderRadius: borderRadius.FULL,
            padding: spacing.SMALL,
        },
        text: {
            color: props.textColor,
            wordWrap: 'wrap',
            textAlign: 'center'
        },
    })
    return (
        <View style={[styles.feat, props.parentStyle]}>
            <View style={[styles.icon, {backgroundColor: props.backgroundColor}, props.iconStyle]}>
                {
                    props.customIcon ? (
                        <CustomIcon src={props.iconSrc} color={props.iconColor} size={iconSize.SMALL}/>
                    ) : (
                        <Icon
                            color={props.iconColor}
                            source={props.iconSrc}
                            size={iconSize.SMALL}
                        />
                    )
                }
            </View>
            <CustomText
                bold={props.bold}
                variant={'labelMedium'}
                color={props.textColor}
                style={styles.text}
            >
                {props.children ?? ''}
            </CustomText>
        </View>
    )
}