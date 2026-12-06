import {useTheme,Text} from "react-native-paper";
import {ReactNode} from "react";
import {StyleProp, TextStyle, StyleSheet} from "react-native";

import {components, fontWeight} from "@/utils/react";
import type {VariantProp} from "react-native-paper/lib/typescript/components/Typography/types";

export interface CustomTextProps {
    children: ReactNode,
    bold?: boolean,
    bolder?: boolean,
    contrast? : boolean,
    textAlign? : TextStyle['textAlign'],
    style? : StyleProp<TextStyle>
    variant? : VariantProp<Text>,
    fontFamily? : string,
    color? : string,
    numberOfLines? : number,
    // Makes the text pressable, e.g. an inline text button inside a sentence
    onPress? : () => void,
}
export default function CustomText(props : CustomTextProps) {
    const theme = useTheme();
    const styles = StyleSheet.create({
        text : {
            color : props.contrast ? theme.colors.inverseOnSurface
                : props.color ? props.color : theme.colors.onSurface,
            textAlign : props.textAlign ?? 'left',
            fontWeight : props.bolder ? fontWeight.BOLDER : props.bold ? fontWeight.BOLD : undefined,
            fontFamily : props.fontFamily ? props.fontFamily : undefined,
        }
    })
    return (
        <Text
            numberOfLines={props.numberOfLines}
            variant={props.variant}
            onPress={props.onPress}
            accessibilityRole={props.onPress ? 'button' : undefined}
            style={[styles.text, props.style, components.textWrap]}
        >
            {props.children}
        </Text>
    )
}