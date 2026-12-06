import {View, ViewStyle, StyleSheet, StyleProp, LayoutChangeEvent} from "react-native";
import React from "react";
import {spacing} from "@/utils/react";

interface HorizontalViewProps {
    style? : StyleProp<ViewStyle> | StyleProp<ViewStyle>[],
    children? : React.ReactNode[] | React.ReactNode,
    onLayout? : (event: LayoutChangeEvent) => void,
}
export default function HorizontalView(props : HorizontalViewProps) {
    const styles = StyleSheet.create({
        container: {
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.SMALL
        }
    })
    return (
        <View style={[styles.container, props.style]} onLayout={props.onLayout}>
            {props.children}
        </View>
    )
}