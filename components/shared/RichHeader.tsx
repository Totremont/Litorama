import {ReactNode} from "react";
import {HasParentStyle} from "@/utils/types/shared-types";
import {Badge, Icon, useTheme} from "react-native-paper";
import {FlexAlignType, StyleSheet, View} from "react-native";
import {borderRadius, iconSize, size, spacing, components} from "@/utils/react";
import {ThemeProp} from "react-native-paper/lib/typescript/types";
import {CustomIcon, thisOrThat} from "@/utils/resources";
import CustomText from "@/components/shared/CustomText";
import HorizontalView from "@/components/shared/HorizontalView";

export interface RichHeaderProps {
    title: string,
    subtitle?: string,
    titleColor?: string,
    titleBold?: boolean,
    subtitleColor?: string,
    titleFontFamily?: string,
    subtitleFontFamily?: string,
    titleVariant?: string,
    subtitleVariant?: string,
    iconSrc?: string,
    customIcon?: boolean,
    iconSize?: number,
    iconColor?: string,
    iconBackgroundColor?: string,
    titleAlignedIcon?: boolean,
    badgeText?: string,
    badgePrimary?: boolean,
    itemAlign?: FlexAlignType,
    children?: ReactNode,
    maxTitleLines? : number
}

export default function RichHeader(props: RichHeaderProps & HasParentStyle) {
    const theme = useTheme();
    const styles = StyleSheet.create({
        container: {
            flexDirection: 'row',
            width: size.FULL,
            gap: spacing.SMALL,
            alignItems: thisOrThat(props.itemAlign, 'center')
        },
        textContainer: {
            flexDirection: 'row',
            gap: spacing.SMALL,
            alignItems: 'center'
        },
        badge: {
            position: 'relative',
            bottom: spacing.SMALL,
            paddingHorizontal: spacing.SMALL,
        },
        title: {
            fontFamily: thisOrThat(props.titleFontFamily, undefined),
            ...components.textWrap
        },
        subtitle: {
            fontFamily: thisOrThat(props.subtitleFontFamily, undefined),
            ...components.textWrap
        },
        icon: {
            backgroundColor: thisOrThat(props.iconBackgroundColor, undefined),
            borderRadius: borderRadius.FULL,
            padding: spacing.SMALL_EXTRA,
            boxSizing: 'content-box',
            alignItems: 'center',
            justifyContent: 'center',
        }
    });

    const badgeTheme: ThemeProp = {
        colors: {
            error: props.badgePrimary ? theme.colors.primary : theme.colors.surfaceVariant,
            onError: props.badgePrimary ? theme.colors.onPrimary : theme.colors.onSurfaceVariant,
        }
    }

    const IconView = () => props.iconSrc ? (
        <View style={styles.icon}>
            {
                props.customIcon
                    ? <CustomIcon
                        src={props.iconSrc}
                        color={props.iconColor!}
                        size={iconSize.NORMAL}
                    />
                    : <Icon
                        size={thisOrThat(props.iconSize, iconSize.NORMAL)}
                        source={props.iconSrc}
                        color={thisOrThat(props.iconColor, theme.colors.outline)}
                    />
            }
        </View>
    ) : null;

    const TextView = () => (
        <View style={{flex: 1, flexShrink: 1, gap : spacing.SMALL_EXTRA}}>
            {
                props.titleAlignedIcon ? (
                    <HorizontalView>
                        {IconView()}
                        <View style={styles.textContainer}>
                            <CustomText
                                variant={thisOrThat(props.titleVariant, 'headlineSmall')}
                                style={styles.title}
                                color={thisOrThat(props.titleColor, theme.colors.onSurface)}
                                bold={props.titleBold}
                                numberOfLines={props.maxTitleLines}
                            >
                                {props.title}
                            </CustomText>
                            {
                                props.badgeText ? <Badge theme={badgeTheme} style={styles.badge}>{props.badgeText}</Badge> : null
                            }
                        </View>
                    </HorizontalView>
                ) : (
                    <View style={styles.textContainer}>
                        <CustomText
                            variant={thisOrThat(props.titleVariant, 'headlineSmall')}
                            style={styles.title}
                            color={thisOrThat(props.titleColor, theme.colors.onSurface)}
                            bold={props.titleBold}
                            numberOfLines={props.maxTitleLines}
                        >
                            {props.title}
                        </CustomText>
                        {
                            props.badgeText ? <Badge theme={badgeTheme} style={styles.badge}>{props.badgeText}</Badge> : null
                        }
                    </View>
                )
            }
            {
                props.subtitle ? (
                    <CustomText
                        variant={thisOrThat(props.subtitleVariant, 'bodyMedium')}
                        style={styles.subtitle}
                        color={thisOrThat(props.subtitleColor, theme.colors.onSurfaceVariant)}
                    >
                        {props.subtitle}
                    </CustomText>
                ) : null
            }
        </View>
    )

    return (
        <View style={[styles.container, props.parentStyle]}>
            {props.titleAlignedIcon ? null : IconView()}
            {TextView()}
            <View>
                {props.children}
            </View>
        </View>
    )
}