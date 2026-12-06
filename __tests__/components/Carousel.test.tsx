/**
 * @jest-environment jsdom
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {FlatList, ScrollView, StyleSheet, View} from 'react-native';
import Carousel from '@/components/shared/Carousel';

const mockOs = {value: 'web' as string};
const mockScrollToOffset = jest.fn();
const mockScrollTo = jest.fn();
const mockScrollNode = document.createElement('div');

// FlatList is stubbed so props can be inspected and scroll calls captured;
// Platform.OS is mutable per test to cover web and native branches.
jest.mock('react-native', () => {
    const React = require('react');
    const actual = jest.requireActual('react-native');
    const FlatList = React.forwardRef(function MockFlatList(props: any, ref: any) {
        React.useImperativeHandle(ref, () => ({
            scrollToOffset: mockScrollToOffset,
            getScrollableNode: () => mockScrollNode,
        }), []);
        return React.createElement(
            actual.View,
            {testID: 'flatlist'},
            (props.data ?? []).map((item: any, index: number) =>
                React.createElement(actual.View, {key: index}, props.renderItem({item, index})),
            ),
        );
    });
    const ScrollView = React.forwardRef(function MockScrollView(props: any, ref: any) {
        React.useImperativeHandle(ref, () => ({
            scrollTo: mockScrollTo,
            getScrollableNode: () => mockScrollNode,
        }), []);
        return React.createElement(
            actual.View,
            {testID: 'scrollview', style: props.style, scrollEnabled: props.scrollEnabled},
            props.children,
        );
    });
    const Platform = Object.create(actual.Platform);
    Object.defineProperty(Platform, 'OS', {get: () => mockOs.value});
    // Prototype delegation keeps RN lazy getters lazy; spreading them eagerly breaks TurboModules
    const mocked = Object.create(actual);
    Object.defineProperty(mocked, 'FlatList', {value: FlatList, configurable: true});
    Object.defineProperty(mocked, 'ScrollView', {value: ScrollView, configurable: true});
    Object.defineProperty(mocked, 'Platform', {value: Platform, configurable: true});
    return mocked;
});

jest.mock('react-native-paper', () => ({
    useTheme: () => ({colors: {tertiary: '#123456'}}),
    Button: (props: any) => {
        const React = require('react');
        return React.createElement(
            jest.requireActual('react-native').View,
            {testID: 'carousel-next'},
            props.children,
        );
    },
}));

jest.mock('@/utils/react', () => ({
    borderRadius: {FULL: 999},
    customColors: {withOpacity: () => 'rgba(0,0,0,0.2)'},
    size: {FULL: '100%', SMALL: 8},
    spacing: {NORMAL: 8, SMALL: 4},
}));

jest.mock('@/components/shared/RichHeader', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/HorizontalView', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').View, props, props.children);
    },
}));

const ITEMS = [{id: 'a'}, {id: 'b'}, {id: 'c'}];
const ITEM_SIZE = 300 + 8; // container width + spacing.NORMAL

let mounted: TestRenderer.ReactTestRenderer | null = null;

function installMatchMedia(coarse: boolean, fine: boolean) {
    const make = (matches: boolean) => ({
        matches,
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
    });
    const coarseMql = make(coarse);
    const fineMql = make(fine);
    (window as any).matchMedia = jest.fn((query: string) =>
        query === '(pointer: coarse)' ? coarseMql : fineMql);
}

function renderCarousel(onViewableItemChanged = jest.fn(), items = ITEMS) {
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
        tree = TestRenderer.create(
            <Carousel
                items={items}
                renderItem={() => <View/>}
                idProvider={item => item.id}
                onViewableItemChanged={onViewableItemChanged}
            />,
        );
    });
    const container = tree.root.findAllByType(View as any).find(node => node.props.onLayout);
    act(() => {
        container!.props.onLayout({nativeEvent: {layout: {width: 300, height: 100}}});
    });
    act(() => {
        jest.runAllTimers();
    });
    mockScrollToOffset.mockClear();
    mockScrollTo.mockClear();
    mounted = tree;
    return tree;
}

function fireScrollEvent(type: string, offset: number) {
    mockScrollNode.scrollLeft = offset;
    act(() => {
        mockScrollNode.dispatchEvent(new Event(type));
    });
}

function activeDotIndex(tree: TestRenderer.ReactTestRenderer) {
    const dots = tree.root.findAllByType(View as any).filter(node => {
        const style = StyleSheet.flatten(node.props.style);
        return style && style.borderRadius === 999 && style.width === 8;
    });
    return dots.findIndex(node => StyleSheet.flatten(node.props.style).backgroundColor === '#123456');
}

beforeEach(() => {
    jest.useFakeTimers();
    mockOs.value = 'web';
    mockScrollNode.scrollLeft = 0;
    mockScrollToOffset.mockClear();
    mockScrollTo.mockClear();
    delete (window as any).matchMedia;
    // Pretend scrollend is supported so the native event path is testable in jsdom
    Object.defineProperty(mockScrollNode, 'onscrollend', {value: null, configurable: true});
});

afterEach(() => {
    act(() => mounted?.unmount());
    mounted = null;
    delete (window as any).matchMedia;
    jest.useRealTimers();
});

describe('Carousel - web scroll snap styles', () => {
    it('applies scrollSnapType on the viewport and scrollSnapAlign/Stop on items for web', () => {
        const tree = renderCarousel();
        const list = tree.root.findByType(ScrollView as any);
        const listStyles = StyleSheet.flatten(list.props.style);
        expect(listStyles.scrollSnapType).toBe('x mandatory');
        expect(list.props.onMomentumScrollEnd).toBeUndefined();

        const itemView = tree.root.findAllByType(View as any).find(node => {
            const style = StyleSheet.flatten(node.props.style);
            return style && 'scrollSnapAlign' in style;
        });
        expect(itemView).toBeTruthy();
        const itemStyle = StyleSheet.flatten(itemView!.props.style);
        expect(itemStyle.scrollSnapAlign).toBe('start');
        expect(itemStyle.scrollSnapStop).toBe('always');
    });

    it('does not apply CSS snap styles on native and keeps the momentum handler', () => {
        mockOs.value = 'ios';
        const tree = renderCarousel();
        const list = tree.root.findByType(FlatList as any);
        const listStyles = StyleSheet.flatten(list.props.style);
        expect(listStyles.scrollSnapType).toBeUndefined();
        expect(list.props.snapToInterval).toBe(ITEM_SIZE);
        expect(list.props.onMomentumScrollEnd).toBeInstanceOf(Function);

        const snapped = tree.root.findAllByType(View as any).some(node => {
            const style = StyleSheet.flatten(node.props.style);
            return style && 'scrollSnapAlign' in style;
        });
        expect(snapped).toBe(false);
    });
});

describe('Carousel - web DOM scroll settlement', () => {
    it('wraps the leading sentinel to the last real item on scrollend', () => {
        const onChanged = jest.fn();
        renderCarousel(onChanged);
        fireScrollEvent('scrollend', 0);
        expect(mockScrollTo).toHaveBeenLastCalledWith({x: 3 * ITEM_SIZE, animated: false});
        expect(onChanged).toHaveBeenCalledWith(ITEMS[2], 2);
    });

    it('wraps the trailing sentinel to the first real item on scrollend', () => {
        const onChanged = jest.fn();
        renderCarousel(onChanged);
        fireScrollEvent('scrollend', 4 * ITEM_SIZE);
        expect(mockScrollTo).toHaveBeenLastCalledWith({x: ITEM_SIZE, animated: false});
        expect(onChanged).toHaveBeenCalledWith(ITEMS[0], 0);
    });

    it('renders all items plus sentinels in the web ScrollView and wraps 15-item repro offsets', () => {
        const many = Array.from({length: 15}, (_, i) => ({id: `item-${i}`}));
        const onChanged = jest.fn();
        const tree = renderCarousel(onChanged, many);
        const list = tree.root.findByType(ScrollView as any);
        const children = list.props.children as React.ReactElement[];
        expect(children).toHaveLength(17);
        expect(children[0].key).toBe('duplicate_first_item-14');
        expect(children[16].key).toBe('duplicate_last_item-0');

        fireScrollEvent('scrollend', 16 * ITEM_SIZE);
        expect(mockScrollTo).toHaveBeenLastCalledWith({x: ITEM_SIZE, animated: false});
        expect(onChanged).toHaveBeenCalledWith(many[0], 0);

        fireScrollEvent('scrollend', 0);
        expect(mockScrollTo).toHaveBeenLastCalledWith({x: 15 * ITEM_SIZE, animated: false});
        expect(onChanged).toHaveBeenCalledWith(many[14], 14);
    });

    it('settles through the idle fallback timer when scrollend is not supported', () => {
        delete (mockScrollNode as any).onscrollend;
        const onChanged = jest.fn();
        renderCarousel(onChanged);
        fireScrollEvent('scroll', 2 * ITEM_SIZE);
        expect(onChanged).not.toHaveBeenCalled();
        act(() => {
            jest.advanceTimersByTime(130);
        });
        expect(onChanged).toHaveBeenCalledWith(ITEMS[1], 1);
    });

    it('does not settle while a touch is held; settles after release', () => {
        const onChanged = jest.fn();
        renderCarousel(onChanged);
        act(() => {
            mockScrollNode.dispatchEvent(new Event('touchstart'));
        });
        fireScrollEvent('scroll', 4 * ITEM_SIZE);
        act(() => {
            jest.advanceTimersByTime(500);
        });
        expect(mockScrollTo).not.toHaveBeenCalled();
        expect(onChanged).not.toHaveBeenCalled();

        act(() => {
            mockScrollNode.dispatchEvent(new Event('touchend'));
            jest.advanceTimersByTime(130);
        });
        expect(mockScrollTo).toHaveBeenLastCalledWith({x: ITEM_SIZE, animated: false});
        expect(onChanged).toHaveBeenCalledWith(ITEMS[0], 0);
    });

    it('realigns to the nearest boundary when scroll ends mid-item', () => {
        const onChanged = jest.fn();
        renderCarousel(onChanged);
        fireScrollEvent('scrollend', ITEM_SIZE * 1.4);
        expect(mockScrollTo).toHaveBeenLastCalledWith({x: ITEM_SIZE, animated: false});
        expect(onChanged).toHaveBeenCalledWith(ITEMS[0], 0);
    });

    it('does not settle twice for the same offset', () => {
        const onChanged = jest.fn();
        renderCarousel(onChanged);
        fireScrollEvent('scrollend', ITEM_SIZE);
        fireScrollEvent('scrollend', ITEM_SIZE);
        expect(onChanged).toHaveBeenCalledTimes(1);
    });

    it('updates the active dot during web scroll before the scroll settles', () => {
        const onChanged = jest.fn();
        const tree = renderCarousel(onChanged);
        expect(activeDotIndex(tree)).toBe(0);
        fireScrollEvent('scroll', 2 * ITEM_SIZE);
        expect(activeDotIndex(tree)).toBe(1);
        expect(onChanged).not.toHaveBeenCalled();
        act(() => {
            jest.advanceTimersByTime(130);
        });
        expect(onChanged).toHaveBeenCalledWith(ITEMS[1], 1);
    });

    it('maps the leading sentinel onto the last dot during web scroll', () => {
        const onChanged = jest.fn();
        const tree = renderCarousel(onChanged);
        fireScrollEvent('scroll', 0);
        expect(activeDotIndex(tree)).toBe(2);
        expect(onChanged).not.toHaveBeenCalled();
        act(() => {
            jest.advanceTimersByTime(130);
        });
        expect(mockScrollTo).toHaveBeenLastCalledWith({x: 3 * ITEM_SIZE, animated: false});
        expect(onChanged).toHaveBeenCalledWith(ITEMS[2], 2);
    });

    it('removes listeners and clears the timer on unmount', () => {
        const onChanged = jest.fn();
        const tree = renderCarousel(onChanged);
        act(() => {
            tree.unmount();
        });
        mounted = null;
        fireScrollEvent('scroll', 4 * ITEM_SIZE);
        act(() => {
            jest.advanceTimersByTime(500);
        });
        expect(onChanged).not.toHaveBeenCalled();
    });
});

describe('Carousel - desktop scroll controls gate the next button', () => {
    it('shows the next button on desktop/fine-pointer web with multiple items', () => {
        const tree = renderCarousel();
        expect(tree.root.findAllByProps({testID: 'carousel-next'}).length).toBeGreaterThanOrEqual(1);
    });

    it('hides the next button on touch-primary devices without a fine pointer', () => {
        installMatchMedia(true, false);
        const tree = renderCarousel();
        expect(tree.root.findAllByProps({testID: 'carousel-next'})).toHaveLength(0);
    });

    it('shows the next button on hybrid devices with coarse and fine pointers', () => {
        installMatchMedia(true, true);
        const tree = renderCarousel();
        expect(tree.root.findAllByProps({testID: 'carousel-next'}).length).toBeGreaterThanOrEqual(1);
    });

    it('hides the next button for a single item regardless of pointer', () => {
        const tree = renderCarousel(jest.fn(), [{id: 'only'}]);
        expect(tree.root.findAllByProps({testID: 'carousel-next'})).toHaveLength(0);
    });

    it('never shows the next button on native', () => {
        mockOs.value = 'ios';
        const tree = renderCarousel();
        expect(tree.root.findAllByProps({testID: 'carousel-next'})).toHaveLength(0);
    });
});

describe('Carousel - native momentum end', () => {
    it('normalizes the leading sentinel through onMomentumScrollEnd on native', () => {
        mockOs.value = 'ios';
        const onChanged = jest.fn();
        const tree = renderCarousel(onChanged);
        const list = tree.root.findByType(FlatList as any);
        act(() => {
            list.props.onMomentumScrollEnd({nativeEvent: {contentOffset: {x: 0, y: 0}}});
        });
        expect(mockScrollToOffset).toHaveBeenLastCalledWith({offset: 3 * ITEM_SIZE, animated: false});
        expect(onChanged).toHaveBeenCalledWith(ITEMS[2], 2);
    });

    it('updates the active dot immediately on native scroll events', () => {
        mockOs.value = 'ios';
        const onChanged = jest.fn();
        const tree = renderCarousel(onChanged);
        const list = tree.root.findByType(FlatList as any);
        expect(list.props.scrollEventThrottle).toBe(16);
        act(() => {
            list.props.onScroll({nativeEvent: {contentOffset: {x: 2 * ITEM_SIZE, y: 0}}});
        });
        expect(activeDotIndex(tree)).toBe(1);
        expect(onChanged).not.toHaveBeenCalled();
        act(() => {
            list.props.onMomentumScrollEnd({nativeEvent: {contentOffset: {x: 2 * ITEM_SIZE, y: 0}}});
        });
        expect(onChanged).toHaveBeenCalledWith(ITEMS[1], 1);
    });

    it('maps the leading sentinel onto the last dot on native scroll before momentum end', () => {
        mockOs.value = 'ios';
        const onChanged = jest.fn();
        const tree = renderCarousel(onChanged);
        const list = tree.root.findByType(FlatList as any);
        act(() => {
            list.props.onScroll({nativeEvent: {contentOffset: {x: 0, y: 0}}});
        });
        expect(activeDotIndex(tree)).toBe(2);
        expect(onChanged).not.toHaveBeenCalled();
        act(() => {
            list.props.onMomentumScrollEnd({nativeEvent: {contentOffset: {x: 0, y: 0}}});
        });
        expect(mockScrollToOffset).toHaveBeenLastCalledWith({offset: 3 * ITEM_SIZE, animated: false});
        expect(onChanged).toHaveBeenCalledWith(ITEMS[2], 2);
    });

    it('does not realign manually on native (snapToInterval handles it)', () => {
        mockOs.value = 'ios';
        const tree = renderCarousel();
        const list = tree.root.findByType(FlatList as any);
        act(() => {
            list.props.onMomentumScrollEnd({nativeEvent: {contentOffset: {x: ITEM_SIZE * 1.4, y: 0}}});
        });
        expect(mockScrollToOffset).not.toHaveBeenCalled();
    });
});
