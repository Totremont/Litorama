import {ScrollView, StyleSheet, RefreshControlProps, View, Platform, LayoutChangeEvent} from "react-native";
import {actionByPlatform} from "@/utils/resources";
import {appWidth, size, spacing} from "@/utils/react";
import React, {ReactElement, ReactNode, RefObject, useCallback, useEffect, useMemo, useRef, useState} from "react";
import {ActivityIndicator, useTheme} from "react-native-paper";
import CustomText from "@/components/shared/CustomText";
import i18n from "@/i18n";

const PULL_LOCK_DISTANCE = 8;
const PULL_REFRESH_DISTANCE = 60;
const PULL_MAX_DISTANCE = 90;

interface GlobalWrapperProps {
    // Children position is taken from their index position but can be overridden by movedChildren
    children: ReactNode,
    movedChildren? : MovedChildrenProps[],
    ref? : RefObject<ScrollView | null>,
    refreshControl? : ReactElement<RefreshControlProps>
    onLayout? : (e : LayoutChangeEvent) => void
}
// A moved child is a child that is not width constrained and can be moved to a specific position
interface MovedChildrenProps {
    child: ReactElement,
    position : number,
}
export default function GlobalWrapper(props: GlobalWrapperProps) {
    const theme = useTheme();
    const {ref, onLayout, refreshControl} = props;
    const [pullDistance, setPullDistance] = useState(0);
    const scrollRef = useRef<ScrollView | null>(null);
    const setScrollRef = useCallback((node: ScrollView | null) => {
        scrollRef.current = node;
        if (ref) {
            ref.current = node;
        }
    }, [ref]);

    const refreshProps = refreshControl?.props;
    const onRefresh = refreshProps?.onRefresh;
    const refreshing = !!refreshProps?.refreshing;
    const refreshEnabled = !!onRefresh && refreshProps?.enabled !== false;
    const webRefresh = Platform.OS === 'web' && refreshEnabled;

    // Web-only pull to refresh: RNW renders RefreshControl as an inert View
    useEffect(() => {
        if (!webRefresh || !onRefresh) {
            return;
        }
        const node = (scrollRef.current as {getScrollableNode?: () => HTMLElement} | null)?.getScrollableNode?.();
        if (!node) {
            return;
        }

        let tracking = false;
        let locked = false;
        let cancelled = false;
        let pull = 0;
        let startX = 0;
        let startY = 0;

        const nestedCanScrollUp = (target: EventTarget | null) => {
            let el = target instanceof HTMLElement ? target : null;
            while (el && el !== node) {
                if (el.scrollHeight > el.clientHeight && el.scrollTop > 0) {
                    return true;
                }
                el = el.parentElement;
            }
            return false;
        };

        const onTouchStart = (event: TouchEvent) => {
            if (event.touches.length !== 1 || refreshing) {
                tracking = false;
                return;
            }
            setPullDistance(0);
            tracking = true;
            locked = false;
            pull = 0;
            cancelled = node.scrollTop > 0 || nestedCanScrollUp(event.target);
            startX = event.touches[0].clientX;
            startY = event.touches[0].clientY;
        };

        const onTouchMove = (event: TouchEvent) => {
            if (!tracking) {
                return;
            }
            if (cancelled || event.touches.length !== 1) {
                cancelled = true;
                return;
            }
            const touch = event.touches[0];
            const dx = touch.clientX - startX;
            const dy = touch.clientY - startY;
            // iOS claims downward pans at the top and cancels the touch, so the pull
            // must be prevented before the lock threshold.
            if (dy > 0 && dy > Math.abs(dx) && node.scrollTop <= 0 &&
                !nestedCanScrollUp(event.target) && event.cancelable) {
                event.preventDefault();
            }
            if (!locked) {
                if (Math.abs(dx) < PULL_LOCK_DISTANCE && Math.abs(dy) < PULL_LOCK_DISTANCE) {
                    return;
                }
                if (Math.abs(dx) >= Math.abs(dy) || dy <= 0 || node.scrollTop > 0 || nestedCanScrollUp(event.target)) {
                    cancelled = true;
                    return;
                }
                locked = true;
            }
            if (dy <= 0) {
                pull = 0;
                setPullDistance(0);
                return;
            }
            if (event.cancelable) {
                event.preventDefault();
            }
            pull = Math.min(dy * 0.5, PULL_MAX_DISTANCE);
            setPullDistance(pull);
        };

        const onTouchEnd = () => {
            if (tracking && locked && !cancelled && pull >= PULL_REFRESH_DISTANCE) {
                tracking = false;
                onRefresh();
                // Hold the indicator pinned; the effect cleanup resets it
                // once the parent flips `refreshing`.
                pull = 0;
                locked = false;
                setPullDistance(PULL_REFRESH_DISTANCE);
                return;
            }
            tracking = false;
            locked = false;
            pull = 0;
            setPullDistance(0);
        };

        const onTouchCancel = () => {
            tracking = false;
            locked = false;
            cancelled = true;
            pull = 0;
            setPullDistance(0);
        };

        const previousOverscroll = node.style.overscrollBehaviorY;
        node.style.overscrollBehaviorY = 'none';
        node.addEventListener('touchstart', onTouchStart, {passive: true});
        node.addEventListener('touchmove', onTouchMove, {passive: false});
        node.addEventListener('touchend', onTouchEnd);
        node.addEventListener('touchcancel', onTouchCancel);
        return () => {
            node.removeEventListener('touchstart', onTouchStart);
            node.removeEventListener('touchmove', onTouchMove);
            node.removeEventListener('touchend', onTouchEnd);
            node.removeEventListener('touchcancel', onTouchCancel);
            node.style.overscrollBehaviorY = previousOverscroll;
            setPullDistance(0);
        };
    }, [webRefresh, refreshing, onRefresh]);

    const styles = useMemo(() => StyleSheet.create({
        root : {
            backgroundColor: theme.colors.surface,
            position : 'relative',
            height : size.FULL,
        },
        refreshBar : {
            position : 'absolute',
            top : 0,
            left : 0,
            right : 0,
            flexDirection : 'row',
            alignItems : 'center',
            justifyContent : 'center',
            gap : spacing.SMALL,
        },
        content : {
            width : size.FULL,
            gap : spacing.LONG,
            alignSelf : 'center',
            alignItems : 'stretch',
            overflow: Platform.OS === 'web' ? 'hidden' : 'visible',
            padding : spacing.NORMAL,
            position : 'relative',
        },
    }), [theme.colors.surface]);
    const globalWidth = useMemo(() => actionByPlatform(
        () => size.FULL,
        () => size.CUSTOM(appWidth.mobile)
    ), []);

    // Keep the indicator revealed at a fixed offset while the refresh runs.
    const revealDistance = pullDistance > 0
        ? pullDistance
        : (webRefresh && refreshing ? PULL_REFRESH_DISTANCE : 0);

    const children = useMemo(() => {
        const children = React.Children.toArray(props.children);
        const movChildren = props.movedChildren || [];
        const total = children.length + movChildren.length;
        let childrenIndex = 0;
        let finalChildren = [];
        let finalIndex = 0;
        while(finalChildren.length < total) {
            const movedChild = movChildren.find((child) => (child.position === finalIndex) || childrenIndex >= children.length);
            if (movedChild) {
                finalChildren.push(
                    <View style={styles.content} key={finalIndex}>
                        {movedChild.child}
                    </View>
                );
            } else {
                finalChildren.push(
                    <View style={[styles.content, {maxWidth : globalWidth}]} key={finalIndex}>
                        {children[childrenIndex]}
                    </View>
                );
                childrenIndex++;
            }
            finalIndex++;
        }
        return finalChildren;
    }, [props.children, props.movedChildren, globalWidth, styles.content]);

    return (
        <ScrollView
            onLayout={onLayout}
            style={styles.root}
            ref={setScrollRef}
            refreshControl={Platform.OS === 'web' ? undefined : refreshControl}
            showsVerticalScrollIndicator={Platform.OS === 'web'}
        >
            {webRefresh && revealDistance > 0 ? (
                <View style={[styles.refreshBar, {height: revealDistance}]} pointerEvents={'none'}>
                    {refreshing ? (
                        <>
                            <ActivityIndicator size={'small'}/>
                            <CustomText variant={'labelLarge'}>{i18n.t('shared.refresh.refreshing')}</CustomText>
                        </>
                    ) : (
                        <CustomText variant={'labelLarge'}>
                            {i18n.t(pullDistance >= PULL_REFRESH_DISTANCE ? 'shared.refresh.release' : 'shared.refresh.pull')}
                        </CustomText>
                    )}
                </View>
            ) : null}
            <View style={revealDistance ? {transform: [{translateY: revealDistance}]} : undefined}>
                {children}
            </View>
        </ScrollView>
    )
}
