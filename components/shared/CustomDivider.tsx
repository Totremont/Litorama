import {Divider, useTheme} from "react-native-paper";
import {StyleSheet, ViewStyle} from 'react-native';
import {customColors} from "@/utils/react";
import { useMemo } from "react";

export interface CustomDividerProps {
    color? : string,
    style? : ViewStyle,
    vertical?: boolean
}
export default function CustomDivider(props : CustomDividerProps) {
    const theme = useTheme();
    const styles = useMemo(() => StyleSheet.create({
        divider : {
            height: props.vertical ? 'auto' : 1,
            width: props.vertical ? 1 : 'auto',
            minHeight: props.vertical ? 20 : undefined,
        }
    }), [props.vertical]);
    const colors = useMemo(() => {
        return {
            outlineVariant: props.color ? props.color : customColors.withOpacity(0.5, theme.colors.outlineVariant)
        }
    }, [props.color, theme.colors.outlineVariant]);

    return (
        <Divider
            style={[styles.divider, props.style]}
            theme={{colors}}
        />
    )
}