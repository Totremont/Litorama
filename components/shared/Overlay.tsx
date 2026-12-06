import {Dialog, Button, useTheme, IconButton} from "react-native-paper";
import {ReactNode, useCallback, useEffect, useMemo} from "react";
import {DimensionValue, Platform, StyleSheet} from "react-native";
import {appWidth, iconSize, size} from "@/utils/react";
import {thisOrThat} from "@/utils/resources";
import HorizontalView from "@/components/shared/HorizontalView";
import CustomText from "@/components/shared/CustomText";
import type {IconSource} from "react-native-paper/lib/typescript/components/Icon";
import {ColorPair} from "@/utils/types/shared-types";
import i18n from "@/i18n";

export interface OverlayProps {
    visible : boolean,
    setVisible : (visible: boolean) => void,
    title? : string,
    desc? : string,
    titleFontFamily? : string,
    textAlignment? : "auto" | "center" | "left" | "right" | "justify" | undefined
    backgroundColor? : string,
    onBackgroundColor? : string,
    isErrorMessage? : boolean,
    children? : ReactNode | ReactNode[],
    iconSrc? : string,
    dismissable : boolean,
    duration? : number,
    withDismissButton? : boolean,
    confirmColors? : ColorPair,
    confirmIcon? : IconSource
    cancelColors? : ColorPair,
    confirmMode? : string,
    cancelMode? : string,
    onDismiss ?: () => void,
    onConfirm? : () => any,
    onCancel? : () => any,
    onConfirmText? : string,
    onCancelText? : string,
    confirmDisabled? : boolean,
}
export default function Overlay(props : OverlayProps) {
    const theme = useTheme();
    const {visible, duration, setVisible, onDismiss: onDismissProp} = props;
    const styles = useMemo(() => StyleSheet.create({
        container: {
            backgroundColor : props.isErrorMessage
                ? theme.colors.errorContainer
                : thisOrThat(props.backgroundColor, theme.colors.background),
            color : props.isErrorMessage
                ? theme.colors.onErrorContainer
                : thisOrThat(props.onBackgroundColor, theme.colors.onBackground),
            alignSelf : 'center',
            width : '95%' as DimensionValue,
            maxWidth : Platform.OS === 'web' ? size.CUSTOM(appWidth.mobile_inside) : '95%' as DimensionValue
        },
        title : {
            textAlign: props.iconSrc ? "center" : undefined,
            flex : 1,
        },
        desc : {
            textAlign : props.textAlignment
        }
    }), [props.isErrorMessage, props.backgroundColor, props.onBackgroundColor, props.iconSrc, props.textAlignment, theme.colors.errorContainer, theme.colors.background, theme.colors.onErrorContainer, theme.colors.onBackground]);
    const buttons : ReactNode[] = [];

    const onDismiss = useCallback(() => {
        setVisible(false);
        if(onDismissProp) onDismissProp();
    }, [setVisible, onDismissProp]);

    if(props.onCancel) {
        buttons.push(
            <Button
                mode={thisOrThat(props.cancelMode, undefined)}
                disabled={props.confirmDisabled !== undefined && props.confirmDisabled}
                buttonColor={props.cancelColors?.color}
                textColor={props.cancelColors?.onColor}
                key={'dialog-cancel'}
                onPress={props.onCancel}>
                {thisOrThat(props.onCancelText, i18n.t('shared.overlay.cancel'))}
            </Button>
        )
    }

    if(props.onConfirm) {
        buttons.push(
            <Button
                disabled={props.confirmDisabled !== undefined && props.confirmDisabled}
                icon={props.confirmIcon}
                mode={thisOrThat(props.confirmMode, undefined)}
                buttonColor={props.confirmColors?.color}
                textColor={props.confirmColors?.onColor}
                key={'dialog-confirm'}
                onPress={props.onConfirm}>{thisOrThat(props.onConfirmText, i18n.t('shared.overlay.confirm'))}
            </Button>
        )
    }

    useEffect(() => {
        if(visible && duration) {
            const t = setTimeout(() => setVisible(false), duration);
            return () => clearTimeout(t);
        }
    }, [visible, duration, setVisible]);

    return (
        <Dialog
            style={styles.container}
            visible={visible}
            onDismiss={onDismiss}
            dismissable={props.dismissable}
        >
            {
                props.iconSrc
                    ? <Dialog.Icon size={iconSize.SMALL} icon={props.iconSrc}/>
                    : null
            }
            <Dialog.Title>
                <HorizontalView style={{width : size.FULL}}>
                    <CustomText
                        color={styles.container.color}
                        variant={'titleLarge'}
                        fontFamily={props.titleFontFamily}
                        bold
                        style={styles.title}
                    >
                        {props.title ?? ''}
                    </CustomText>
                    {
                        props.withDismissButton ? (
                            <IconButton
                                icon={'close'}
                                iconColor={styles.container.color}
                                size={iconSize.SMALL}
                                onPress={onDismiss}
                            />
                        ) : null
                    }
                </HorizontalView>
            </Dialog.Title>
            <Dialog.Content>
                {
                    props.children
                        ? props.children
                        : (
                            <CustomText
                                color={styles.container.color}
                                variant="bodyMedium"
                                style={styles.desc}
                            >
                                {props.desc}
                            </CustomText>
                        )
                }
            </Dialog.Content>
            {
                buttons.length
                    ? <Dialog.Actions>{buttons}</Dialog.Actions>
                    : null
            }
        </Dialog>
    )
}