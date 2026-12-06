import {size, spacing} from "@/utils/react";
import {ScrollView, StyleSheet, View} from "react-native";
import {ReactNode} from "react";
import {Icon} from "react-native-paper";
import CustomText from "@/components/shared/CustomText";
import type {VariantProp} from "react-native-paper/lib/typescript/components/Typography/types";
import HorizontalView from "@/components/shared/HorizontalView";
import {HasParentStyle} from "@/utils/types/shared-types";

export interface KeyRowProps {
    title? : string,
    titleVariant? : VariantProp<string>,
    collapsed? : boolean,
    titleColor? : string,
    labelColor? : string,
    titleBold? : boolean,
    labelBold? : boolean,
    icon? : string,
    iconColor? : string,
    iconCentered? : boolean,
    iconSize? : number,
    children: ReactNode[] | ReactNode | string,
    scrollable?: boolean,
}
export default function KeyRow(props: KeyRowProps & HasParentStyle) {
    const styles = StyleSheet.create({
        container: {
            paddingVertical: spacing.SMALL_EXTRA,
        },
        scroller: {
            flexDirection: "row",
            alignItems: "center",
            flex: 1,
            gap: spacing.SMALL,
        },
        title : {
            minWidth: props.collapsed ? undefined : size.CUSTOM(90),
            maxWidth: props.collapsed ? undefined :size.CUSTOM(90),
            textAlign : 'left'
        },
        head : {
            gap : spacing.SMALL,
            flexDirection : props.iconCentered ? 'row' : 'column',
            alignItems : props.iconCentered ? 'center' : 'flex-start'
        }
    })

    const TextNode = () => {
        return typeof props.children === 'string'
            ? (
                <CustomText
                    variant={props.titleVariant ?? 'labelMedium'} style={{textAlign : 'left'}}
                    color={props.labelColor}
                    bold={props.labelBold}
                >
                    {props.children}
                </CustomText>
            )
            : props.children
    };

    return (
        <HorizontalView style={[styles.container, props.parentStyle]}>
            <View style={styles.head}>
                {
                    props.icon ? (
                        <Icon source={props.icon}
                              size={props.iconSize ?? size.NORMAL}
                              color={props.iconColor ?? props.titleColor}
                        />
                    ) : null
                }
                <CustomText
                    variant={props.titleVariant ?? 'labelMedium'}
                    bold={props.titleBold !== false}
                    color={props.titleColor}
                    style={styles.title}
                >
                    {props.title}
                </CustomText>
            </View>
            {
                props.scrollable ? (
                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.scroller}
                    >
                        {TextNode()}
                    </ScrollView>
                ) : TextNode()
            }
        </HorizontalView>
    )
}