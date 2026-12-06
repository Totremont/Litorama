
import {useCallback, useEffect, useRef, useState } from "react";
import HorizontalView from "./HorizontalView";
import HighText from "./HighText";
import {Platform, StyleSheet, LayoutChangeEvent, Pressable } from "react-native";
import { HasParentStyle } from "@/utils/types/shared-types";
import { borderRadius, size, spacing } from "@/utils/react";
import DeferredMenu from "@/components/shared/DeferredMenu";
import { IconSource } from "react-native-paper/lib/typescript/components/Icon";

interface BadgeListProps {
    names: string[],
    color: string,
    icons?: IconSource[],
}
const styles = StyleSheet.create({
    container: {
        overflow: 'hidden',
    },
    list : {
        paddingHorizontal : spacing.SMALL,
        borderRadius : borderRadius.SMALL,
        maxWidth : size.CUSTOM(200),
        flexWrap : 'wrap',
    }
});

export default function BadgeList(props: BadgeListProps & HasParentStyle) {


    const parentWidth = useRef<number>(0);

    const sizes = useRef<number[]>([]);

    const groupSize = useRef<number>(0);

    const [overflown, setOverflown] = useState<number>(0);

    const [listVisible, setListVisible] = useState<boolean>(false);

    const checkOverflow = useCallback(() => {
        const padding = spacing.SMALL * (props.names.length - 1);
        let overflownCount = 0;

        if(sizes.current.length > props.names.length) {
            sizes.current = sizes.current.slice(0, props.names.length);
        }

        if (parentWidth.current && groupSize.current && sizes.current.length === props.names.length) {
            let combinedWidth = sizes.current.reduce((acc, curr) => acc + curr, 0) + padding;
            let freeSpace = parentWidth.current - combinedWidth;

            while (freeSpace <= 0 && overflownCount < (props.names.length - 1)) {
                overflownCount++;
                combinedWidth -= sizes.current[props.names.length - overflownCount];
                freeSpace = parentWidth.current - (combinedWidth + groupSize.current);
            }
        }
        setOverflown(overflownCount);
    }, [props.names]);

    const onParentLayout = useCallback((event: LayoutChangeEvent) => {
        parentWidth.current = event.nativeEvent.layout.width;
        checkOverflow();
    }, [checkOverflow]);

    const onLayout = useCallback((event: LayoutChangeEvent, index : number = -1 ) => {
        if(index >= 0) {
            sizes.current[index] = event.nativeEvent.layout.width;
        }
        else {
            groupSize.current = event.nativeEvent.layout.width;
        }
        checkOverflow();
    }, [checkOverflow]);

    useEffect(() => {
        checkOverflow();
    }, [checkOverflow]);

    return (
        <HorizontalView style={[styles.container, props.parentStyle]} onLayout={onParentLayout}>
            {
                props.names.map((c, index) => {
                    const until = props.names.length - overflown;
                    if(index >= until) return null;
                    return (
                        <HighText
                            onLayout={(event) => onLayout(event, index)}
                            icon={props.icons?.[index]}
                            key={c}
                            compact={true}
                            text={c.toString()}
                            color={props.color}
                        />
                    )
                })
            }
            <DeferredMenu
                mode={'elevated'}
                visible={listVisible && overflown > 0}
                style={{pointerEvents: overflown > 0 ? 'auto' : 'none'}}
                elevation={2}
                onDismiss={() => setListVisible(false)}
                contentStyle={{borderRadius : borderRadius.SMALL}}
                anchor={
                    <Pressable
                        onPress={() => setListVisible(!listVisible)}
                        pointerEvents={overflown > 0 ? 'auto' : 'none'}
                        disabled={overflown === 0}
                        focusable={overflown > 0}
                        accessible={overflown > 0}
                        accessibilityElementsHidden={overflown === 0}
                        importantForAccessibility={overflown > 0 ? 'auto' : 'no-hide-descendants'}
                        accessibilityRole="button"
                        {...(Platform.OS === 'web' ? {tabIndex: overflown > 0 ? 0 : -1} : {})}
                    >
                        <HighText
                            parentStyle={{ opacity: overflown > 0 ? 1 : 0 }}
                            onLayout={(event) => onLayout(event)}
                            key={"more"}
                            compact={true}
                            text={'+' + overflown.toString()}
                            color={props.color}
                        />
                    </Pressable>
                }
                anchorPosition={'top'}
            >
                <HorizontalView style={styles.list}>
                    {
                        props.names.slice(props.names.length - overflown).map((c, index) => {
                            return (
                                <HighText
                                    key={c}
                                    compact={true}
                                    text={c.toString()}
                                    color={props.color}
                                    icon={props.icons?.[index]}
                                />
                            )
                        })
                    }
                </HorizontalView>
            </DeferredMenu>
        </HorizontalView>
    )
};
