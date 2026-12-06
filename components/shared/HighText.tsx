import {useTheme, Icon} from "react-native-paper";
import {LayoutChangeEvent, StyleSheet, View} from "react-native";
import {borderRadius, borderWidth, customColors, iconSize, spacing} from "@/utils/react";
import {HasParentStyle} from "@/utils/types/shared-types";
import type {IconSource} from "react-native-paper/lib/typescript/components/Icon";
import CustomText from "@/components/shared/CustomText";
import type {VariantProp} from "react-native-paper/lib/typescript/components/Typography/types";
import { useMemo } from "react";

interface HighTextProps {
    text : string,
    color? : string,
    onColor? : string,
    textVariant? : VariantProp<Text>,
    withBorder? : boolean,
    compact? : boolean,
    contrast? : boolean,
    icon? : IconSource,
    onLayout? : (event: LayoutChangeEvent) => void,
}
export default function HighText(props : HighTextProps & HasParentStyle) {
    const theme = useTheme();
    const styles = useMemo(() => StyleSheet.create({
        container: {
            flexDirection : "row",
            alignItems: "center",
            justifyContent : "center",
            borderRadius: borderRadius.SMALL,
            borderWidth : props.withBorder ? borderWidth.SMALL : undefined,
            borderColor : props.withBorder ? props.color : undefined,
            backgroundColor: props.contrast ? (props.color ?? theme.colors.tertiary) : customColors.withOpacity(0.20, props.color ?? theme.colors.tertiary),
            paddingHorizontal: props.compact ? spacing.SMALL : spacing.NORMAL,
            paddingVertical: spacing.SMALL,
            gap : spacing.SMALL,
            flexShrink: 0,
        },
        text : {
            color: props.contrast ? (props.onColor ?? theme.colors.onTertiary) : (props.color ?? theme.colors.tertiary),
        },
    }), [props.withBorder, props.color, props.contrast, props.onColor, props.compact, theme.colors.tertiary, theme.colors.onTertiary]);

    const textVariant = props.textVariant ?? (props.compact ? 'labelSmall' : 'labelMedium');

    return (
        <View style={[styles.container, props.parentStyle]} onLayout={props.onLayout}>
            {
                props.icon ? (
                    <Icon size={iconSize.SMALL_EXTRA} color={props.contrast ? (props.onColor ?? theme.colors.onTertiary) : (props.color ?? theme.colors.tertiary)} source={props.icon}/>
                ) : null
            }
            <CustomText
                bold
                color={props.contrast ? (props.onColor ?? theme.colors.onTertiary) : (props.color ?? theme.colors.tertiary)}
                style={styles.text}
                variant={textVariant}
            >
                {props.text}
            </CustomText>
        </View>
    )
}