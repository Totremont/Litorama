import {IconButton, Snackbar,MD3Theme,Icon} from "react-native-paper";
import {appWidth, customColors, iconSize, routes, size, useExtendedTheme} from "@/utils/react";
import {useMemo} from "react";

import {DimensionValue, Platform, StyleSheet} from "react-native";

import CustomText from "@/components/shared/CustomText";
import HorizontalView from "@/components/shared/HorizontalView";
import {usePathname} from "expo-router";

export enum InformationAlertType {
    ERROR,
    WARNING,
    SUCCESS,
    INFO
}
export interface InformationAlertProps {
    visible : boolean,
    setVisible : (visible : boolean) => any,
    type? : InformationAlertType,
    duration? : number,
    message : string,
    iconSrc? : string,
    actionText?: string,
    onActionPress?: () => void,
}
export function InformationAlert(props: InformationAlertProps) {
    const theme = useExtendedTheme();
    const pathname = usePathname();
    const styles = useMemo(() => StyleSheet.create({
        container : {
            bottom : !pathname.includes(routes.LOGIN) ? size.CUSTOM(50) : 0,
            alignSelf : 'center',
            width : '95%' as DimensionValue,
            maxWidth : Platform.OS === 'web' ? size.CUSTOM(appWidth.mobile_inside) : '95%' as DimensionValue
        },
        close : {
            height : iconSize.SMALL,
            width : iconSize.SMALL,
            padding : 0,
            margin : 0
        }
    }), [pathname]);

    const alertColors = useMemo<MD3Theme>(() => {
        const getColor = (info : string, warn : string, success : string, error : string) => {
            return props.type === InformationAlertType.ERROR ? error
                : props.type === InformationAlertType.WARNING ? warn
                    : props.type === InformationAlertType.SUCCESS ? success
                        : info;
        }
        return {
            ...theme,
            colors: {
                ...theme.colors,
                inverseSurface: getColor(
                    theme.colors.inverseSurface,
                    customColors.amber,
                    theme.colors.primaryContainer,
                    theme.colors.errorContainer
                ),
                inverseOnSurface: getColor(
                    theme.colors.inverseOnSurface,
                    customColors.onAmber,
                    theme.colors.onPrimaryContainer,
                    theme.colors.onErrorContainer
                )
            }
        };
    }, [theme, props.type]);

    return (
        <Snackbar
            style={styles.container}
            duration={props.duration ?? 5000}
            visible={props.visible}
            theme={alertColors}
            onDismiss={() => props.setVisible(false)}
            action={
                props.actionText ? {
                    label: props.actionText,
                    textColor: alertColors.colors.inverseOnSurface,
                    onPress: props.onActionPress,
                } : undefined
            }
            contentStyle={{justifyContent: 'center'}}
        >
            <HorizontalView>
                {
                    props.iconSrc ? (
                        <Icon
                            color={alertColors.colors.inverseOnSurface}
                            size={iconSize.SMALL}
                            source={props.iconSrc}
                        />
                    ) : null
                }
                <CustomText
                    style={{flex : 1}}
                    textAlign={'left'}
                    variant={'labelLarge'}
                    color={alertColors.colors.inverseOnSurface}
                >
                    {props.message}
                </CustomText>
                {
                    !props.actionText ? (
                        <IconButton
                            iconColor={alertColors.colors.inverseOnSurface}
                            containerColor={alertColors.colors.inverseSurface}
                            icon={'close'}
                            style={styles.close}
                            size={iconSize.SMALL_EXTRA}
                            onPress={() => props.setVisible(false)}
                        />
                    ) : null
                }
            </HorizontalView>
        </Snackbar>
    )
}