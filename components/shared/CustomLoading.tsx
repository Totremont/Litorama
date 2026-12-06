import {View, StyleSheet, DimensionValue, Platform} from "react-native";
import {appWidth, borderRadius, size, spacing} from "@/utils/react";
import {ActivityIndicator, Modal, useTheme} from "react-native-paper";
import CustomText from "@/components/shared/CustomText";

export interface CustomLoadingProps {
    title: string;
    description: string;
    visible: boolean;
}
export default function CustomLoading(props : CustomLoadingProps) {
    const theme = useTheme();
    const styles = StyleSheet.create({
        text : {
            backgroundColor : theme.colors.surfaceVariant,
            padding : spacing.NORMAL,
            borderRadius : borderRadius.SMALL,
            alignItems : 'center',
            alignSelf : 'center',
            gap : spacing.SMALL,
            margin : spacing.NORMAL,
            width : '95%' as DimensionValue,
            maxWidth : Platform.OS === 'web' ? size.CUSTOM(appWidth.mobile_inside) : '95%' as DimensionValue
        },
        content : {
            height : size.FULL,
            width : size.FULL,
        }
    });

    return (
        <Modal
            contentContainerStyle={styles.content}
            visible={props.visible}
            dismissable={false}
        >
            <View style={styles.text}>
                <ActivityIndicator
                    animating={true}
                    color={theme.colors.primary}
                    size={'large'}
                />
                <CustomText variant={'titleSmall'} bold color={theme.colors.onSurfaceVariant}>
                    {props.title}
                </CustomText>
                <CustomText variant={'labelMedium'} color={theme.colors.onSurfaceVariant}>
                    {props.description}
                </CustomText>
            </View>
        </Modal>
    )
}