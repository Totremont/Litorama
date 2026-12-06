import React, { ReactElement, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    FlatList,
    ListRenderItemInfo,
    ScrollView,
    StyleSheet,
    View,
    ViewStyle,
    NativeScrollEvent,
    NativeSyntheticEvent,
    Platform, Pressable
} from "react-native";
import { Button, useTheme } from "react-native-paper";
import { borderRadius, customColors, size, spacing } from "@/utils/react";
import RichHeader from "@/components/shared/RichHeader";
import HorizontalView from "@/components/shared/HorizontalView";
import useDesktopScrollControls from "@/utils/useDesktopScrollControls";
import i18n from "@/i18n";

export interface CarouselProps<T> {
    style?: ViewStyle,
    items: T[],
    renderItem: (item: T) => ReactElement,
    idProvider: (item: T) => string,
    titleProvider?: (item: T) => string,
    onViewableItemChanged?: (item: T, index: number) => void,
    maxItems?: number
}

// A horizontal carousel component with infinite scroll and snap-to-item functionality
export default function Carousel<T extends object>(props: CarouselProps<T>) {
    const theme = useTheme();
    const { style, items: rawItems, renderItem: renderCarouselItem, idProvider, titleProvider, onViewableItemChanged, maxItems } = props;

    const items = useMemo(() => maxItems ? rawItems.slice(0, maxItems) : rawItems, [rawItems, maxItems]);
    const showDesktopScrollControls = useDesktopScrollControls();
    const canScroll = items.length > 1;
    const initialIndex = canScroll ? 1 : 0;
    const [currentIndex, setCurrentIndex] = useState(initialIndex);
    const [containerWidth, setContainerWidth] = useState(0);
    const flatListRef = useRef<FlatList<T>>(null);
    const scrollViewRef = useRef<ScrollView>(null);

    const infiniteItems = useMemo(() => {
        if (items.length === 0) {
            return [];
        }

        if (!canScroll) {
            return items;
        }

        return [
            items[items.length - 1],
            ...items,
            items[0]
        ];
    }, [canScroll, items]);

    const getActualIndex = useCallback((index: number) => {
        if (items.length === 0) {
            return -1;
        }

        if (!canScroll) {
            return 0;
        }

        if (index === 0) {
            return items.length - 1;
        }

        if (index === infiniteItems.length - 1) {
            return 0;
        }

        return index - 1;
    }, [canScroll, infiniteItems.length, items.length]);

    const actualIndex = getActualIndex(currentIndex);

    const styles = useMemo(() => StyleSheet.create({
        container: {
            width: size.FULL,
            gap: spacing.NORMAL,
            flex: 1,
            alignItems: 'stretch',
        },
        scroller: {
            flex: 1,
        },
        itemContainer: {
            alignItems: 'stretch',
            width: containerWidth > 0 ? containerWidth : size.FULL,
            marginRight: spacing.NORMAL,
            ...(Platform.OS === 'web'
                ? { scrollSnapAlign: 'start', scrollSnapStop: 'always' } as ViewStyle & React.CSSProperties
                : {}),
        },
        dots: {
            justifyContent: 'flex-end',
            gap: spacing.SMALL,
        },
        dot: {
            width: size.SMALL,
            height: size.SMALL,
            borderRadius: borderRadius.FULL,
        }
    }), [containerWidth]);

    const scrollToListIndex = useCallback((index: number, animated = false) => {
        if (!containerWidth) {
            return;
        }
        const offset = index * (containerWidth + spacing.NORMAL);
        if (Platform.OS === 'web') {
            scrollViewRef.current?.scrollTo({x: offset, animated});
        } else {
            flatListRef.current?.scrollToOffset({offset, animated});
        }
    }, [containerWidth]);

    const indexAtOffset = useCallback((offset: number) => {
        if (!containerWidth || infiniteItems.length === 0) {
            return 0;
        }
        const rawIndex = Math.round(offset / (containerWidth + spacing.NORMAL));
        return Math.max(0, Math.min(rawIndex, infiniteItems.length - 1));
    }, [containerWidth, infiniteItems.length]);

    const handleScroll = useCallback((offset: number) => {
        const nextIndex = indexAtOffset(offset);
        setCurrentIndex(prev => (prev === nextIndex ? prev : nextIndex));
    }, [indexAtOffset]);

    const handleNativeScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
        handleScroll(event.nativeEvent.contentOffset.x);
    }, [handleScroll]);

    const settleOffset = useCallback((offset: number) => {
        const scroller = Platform.OS === 'web' ? scrollViewRef.current : flatListRef.current;
        if (!scroller || !containerWidth || infiniteItems.length === 0) {
            return;
        }

        const itemSize = containerWidth + spacing.NORMAL;
        let nextIndex = indexAtOffset(offset);

        if (canScroll && nextIndex === 0) {
            nextIndex = infiniteItems.length - 2;
            scrollToListIndex(nextIndex);
        } else if (canScroll && nextIndex === infiniteItems.length - 1) {
            nextIndex = 1;
            scrollToListIndex(nextIndex);
        } else if (Platform.OS === 'web') {
            const alignedOffset = nextIndex * itemSize;
            if (Math.abs(offset - alignedOffset) > 1) {
                scrollToListIndex(nextIndex);
            }
        }

        if (nextIndex !== currentIndex) {
            setCurrentIndex(nextIndex);
        }

        const nextActualIndex = getActualIndex(nextIndex);
        if (onViewableItemChanged && nextActualIndex >= 0 && nextActualIndex < items.length) {
            onViewableItemChanged(items[nextActualIndex], nextActualIndex);
        }
    }, [canScroll, containerWidth, currentIndex, getActualIndex, indexAtOffset, infiniteItems.length, items, onViewableItemChanged, scrollToListIndex]);

    const handleMomentumScrollEnd = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
        settleOffset(event.nativeEvent.contentOffset.x);
    }, [settleOffset]);

    const settleOffsetRef = useRef(settleOffset);
    const handleScrollRef = useRef(handleScroll);
    useEffect(() => {
        settleOffsetRef.current = settleOffset;
        handleScrollRef.current = handleScroll;
    }, [settleOffset, handleScroll]);

    // RNW never dispatches onMomentumScrollEnd; settle via scrollend/idle timer instead
    useEffect(() => {
        if (Platform.OS !== 'web' || !containerWidth) {
            return;
        }
        const node = (scrollViewRef.current as unknown as { getScrollableNode?: () => HTMLElement } | null)
            ?.getScrollableNode?.();
        if (!node) {
            return;
        }

        let touching = false;
        let lastSettled = -1;
        let fallbackTimer: ReturnType<typeof setTimeout> | undefined;

        const settle = () => {
            if (touching) {
                return;
            }
            const offset = node.scrollLeft;
            if (offset === lastSettled) {
                return;
            }
            lastSettled = offset;
            settleOffsetRef.current(offset);
        };

        const clearFallback = () => {
            if (fallbackTimer !== undefined) {
                clearTimeout(fallbackTimer);
                fallbackTimer = undefined;
            }
        };
        const scheduleFallback = () => {
            clearFallback();
            fallbackTimer = setTimeout(settle, 120);
        };

        const onScroll = () => {
            handleScrollRef.current(node.scrollLeft);
            scheduleFallback();
        };
        const onScrollEnd = () => settle();
        const onTouchDown = () => {
            touching = true;
            clearFallback();
        };
        const onTouchUp = () => {
            touching = false;
            scheduleFallback();
        };

        const supportsScrollEnd = 'onscrollend' in node;
        node.addEventListener('scroll', onScroll, { passive: true });
        node.addEventListener('touchstart', onTouchDown, { passive: true });
        node.addEventListener('touchend', onTouchUp);
        node.addEventListener('touchcancel', onTouchUp);
        node.addEventListener('pointerdown', onTouchDown);
        node.addEventListener('pointerup', onTouchUp);
        node.addEventListener('pointercancel', onTouchUp);
        if (supportsScrollEnd) {
            node.addEventListener('scrollend', onScrollEnd);
        }
        return () => {
            clearFallback();
            node.removeEventListener('scroll', onScroll);
            node.removeEventListener('touchstart', onTouchDown);
            node.removeEventListener('touchend', onTouchUp);
            node.removeEventListener('touchcancel', onTouchUp);
            node.removeEventListener('pointerdown', onTouchDown);
            node.removeEventListener('pointerup', onTouchUp);
            node.removeEventListener('pointercancel', onTouchUp);
            if (supportsScrollEnd) {
                node.removeEventListener('scrollend', onScrollEnd);
            }
        };
    }, [containerWidth]);

    const renderItem = useCallback((info: ListRenderItemInfo<T>) => {
        return (
            <View style={styles.itemContainer}>
                {renderCarouselItem(info.item)}
            </View>
        );
    }, [renderCarouselItem, styles.itemContainer]);

    const getItemLayout = useCallback((_data: any, index: number) => {
        return {
            length: containerWidth + spacing.NORMAL,
            offset: index * (containerWidth + spacing.NORMAL),
            index,
        };
    }, [containerWidth]);

    // Reset to initial item when dimensions or data change
    useEffect(() => {
        const scroller = Platform.OS === 'web' ? scrollViewRef.current : flatListRef.current;
        if (scroller && containerWidth > 0 && infiniteItems.length > 0) {
            const frame = requestAnimationFrame(() => {
                scrollToListIndex(initialIndex);
                setCurrentIndex(initialIndex);
            });

            return () => cancelAnimationFrame(frame);
        }
    }, [containerWidth, infiniteItems.length, initialIndex, items, scrollToListIndex]);

    // Modified key extractor to handle duplicate items
    const keyExtractor = useCallback((item: T, index: number) => {
        if (!canScroll) {
            return idProvider(item);
        }

        if (index === 0) {
            // First duplicate item (last item of original array)
            return `duplicate_first_${idProvider(item)}`;
        } else if (index === infiniteItems.length - 1) {
            // Last duplicate item (first item of original array)
            return `duplicate_last_${idProvider(item)}`;
        } else {
            // Original items
            return idProvider(item);
        }
    }, [canScroll, idProvider, infiniteItems.length]);

    const onAutomaticScroll = useCallback((item: T) => {
        const itemIndex = items.indexOf(item);
        if (itemIndex < 0) {
            return;
        }

        const index = canScroll ? itemIndex + 1 : itemIndex;
        scrollToListIndex(index);
        setCurrentIndex(index);
    }, [canScroll, items, scrollToListIndex]);

    const currentItem = actualIndex >= 0 ? (items[actualIndex] || items[0]) : undefined;

    return (
        <View
            style={[styles.container, style]}
            onLayout={ev => setContainerWidth(ev.nativeEvent.layout.width)}
        >
            {titleProvider && currentItem ? (
                <RichHeader title={titleProvider(currentItem)} />
            ) : null}
            <View style={styles.scroller}>
                {Platform.OS === 'web' ? (
                <ScrollView
                    style={[{ flex: 1 }, { scrollSnapType: 'x mandatory' } as ViewStyle & React.CSSProperties]}
                    ref={scrollViewRef}
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    decelerationRate="fast"
                    scrollEnabled={canScroll}
                >
                    {infiniteItems.map((item, index) => (
                        <View key={keyExtractor(item, index)} style={styles.itemContainer}>
                            {renderCarouselItem(item)}
                        </View>
                    ))}
                </ScrollView>
                ) : (
                <FlatList
                    style={{ flex: 1 }}
                    ref={flatListRef}
                    data={infiniteItems}
                    keyExtractor={keyExtractor}
                    renderItem={renderItem}
                    getItemLayout={getItemLayout}
                    horizontal
                    initialScrollIndex={infiniteItems.length > 0 ? initialIndex : undefined}
                    showsHorizontalScrollIndicator={false}
                    onScroll={handleNativeScroll}
                    scrollEventThrottle={16}
                    onMomentumScrollEnd={handleMomentumScrollEnd}
                    decelerationRate="fast"
                    snapToInterval={containerWidth + spacing.NORMAL}
                    snapToAlignment="start"
                    disableIntervalMomentum={true}
                    removeClippedSubviews={false}
                    scrollEnabled={canScroll}
                />
                )}
            </View>
            <HorizontalView style={styles.dots}>
                {
                    showDesktopScrollControls && items.length > 1 ? (
                        <Button
                            onPress={() => onAutomaticScroll(items[(actualIndex + 1) % items.length])}
                        >
                            {i18n.t('common.actions.next')}
                        </Button>
                    ) : null
                }
                {
                    items.map((item, index) => (
                        <Pressable
                            key={idProvider(item)}
                            onPress={() => onAutomaticScroll(item)}
                        >
                            <View style={[
                                styles.dot,
                                {
                                    backgroundColor: index === actualIndex
                                        ? theme.colors.tertiary
                                        : customColors.withOpacity(0.2, theme.colors.tertiary)
                                }
                            ]} />
                        </Pressable>
                    ))}
            </HorizontalView>
        </View>
    )
}
