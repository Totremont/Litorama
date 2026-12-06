import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {LayoutChangeEvent, Platform} from 'react-native';
import BadgeList from '@/components/shared/BadgeList';
import HorizontalView from '@/components/shared/HorizontalView';

jest.mock('@/components/shared/DeferredMenu', () => {
    const React = require('react');
    const {View} = jest.requireActual('react-native');
    const captured: {props: any} = {props: null};
    return {
        __esModule: true,
        __captured: captured,
        default: (props: any) => {
            captured.props = props;
            return React.createElement(
                View,
                {testID: 'deferred-menu'},
                props.anchor,
                props.children,
            );
        },
    };
});

jest.mock('@/components/shared/HighText', () => {
    const React = require('react');
    const {View} = jest.requireActual('react-native');
    return {
        __esModule: true,
        default: (props: any) =>
            React.createElement(View, {
                testID: 'hightext-' + props.text,
                onLayout: props.onLayout,
                style: props.parentStyle,
            }),
    };
});

jest.mock('@/components/shared/HorizontalView', () => {
    const React = require('react');
    const {View} = jest.requireActual('react-native');
    return {
        __esModule: true,
        default: (props: any) =>
            React.createElement(View, {
                testID: 'horizontal-view',
                onLayout: props.onLayout,
                style: props.style,
            }, props.children),
    };
});

jest.mock('@/utils/react', () => ({
    borderRadius: {SMALL: 4, MEDIUM: 6, LARGE: 8, FULL: 100},
    size: {SMALL: 12, NORMAL: 16, CUSTOM: (v: number) => v, FULL: '100%'},
    spacing: {SMALL: 4, NORMAL: 8, LARGE: 12, LONG: 16},
    routes: {},
}));

const captured = (require('@/components/shared/DeferredMenu') as any).__captured as {props: any};

const realOS = Platform.OS;
const mounted: TestRenderer.ReactTestRenderer[] = [];

function render(element: any) {
    let renderer!: TestRenderer.ReactTestRenderer;
    act(() => {
        renderer = TestRenderer.create(element);
    });
    mounted.push(renderer);
    return renderer;
}

function layout(width: number): LayoutChangeEvent {
    return {nativeEvent: {layout: {x: 0, y: 0, width, height: 10}}} as LayoutChangeEvent;
}

function findAnchorPressable(renderer: TestRenderer.ReactTestRenderer) {
    const node = renderer.root
        .findAllByProps({accessibilityRole: 'button'})
        .find((n) => 'disabled' in n.props);
    if (!node) throw new Error('anchor Pressable not found');
    return node;
}

function findBadge(renderer: TestRenderer.ReactTestRenderer, text: string) {
    return renderer.root.findAllByProps({testID: 'hightext-' + text})[0];
}

beforeEach(() => {
    (Platform as any).OS = 'web';
    captured.props = null;
});

afterEach(() => {
    (Platform as any).OS = realOS;
    for (const renderer of mounted.splice(0)) {
        act(() => renderer.unmount());
    }
});

describe('BadgeList without overflow', () => {
    it('keeps the hidden anchor Pressable disabled and out of focus/accessibility trees', () => {
        const renderer = render(<BadgeList names={['a', 'b']} color="#fff"/>);
        const pressable = findAnchorPressable(renderer);
        expect(pressable.props.disabled).toBe(true);
        expect(pressable.props.focusable).toBe(false);
        expect(pressable.props.accessible).toBe(false);
        expect(pressable.props.accessibilityElementsHidden).toBe(true);
        expect(pressable.props.importantForAccessibility).toBe('no-hide-descendants');
        expect(pressable.props.accessibilityRole).toBe('button');
        expect(pressable.props.tabIndex).toBe(-1);
        expect(pressable.props.pointerEvents).toBe('none');
    });

    it('keeps the measurement HighText mounted and still reports its layout', () => {
        const renderer = render(<BadgeList names={['a', 'b']} color="#fff"/>);
        const groupBadge = findBadge(renderer, '+0');
        expect(groupBadge).toBeTruthy();
        act(() => {
            groupBadge.props.onLayout(layout(20));
        });
        expect(captured.props.visible).toBe(false);
    });
});

describe('BadgeList with simulated overflow', () => {
    it('enables the anchor and opens the menu on press', () => {
        const renderer = render(<BadgeList names={['a', 'b', 'c']} color="#fff"/>);
        const list = renderer.root
            .findAllByType(HorizontalView)
            .find((node) => node.props.onLayout);
        act(() => {
            list!.props.onLayout(layout(100));
        });
        for (const name of ['a', 'b', 'c']) {
            const badge = findBadge(renderer, name);
            act(() => {
                badge.props.onLayout(layout(60));
            });
        }
        act(() => {
            findBadge(renderer, '+0').props.onLayout(layout(20));
        });
        const pressable = findAnchorPressable(renderer);
        expect(pressable.props.disabled).toBe(false);
        expect(pressable.props.focusable).toBe(true);
        expect(pressable.props.accessible).toBe(true);
        expect(pressable.props.accessibilityElementsHidden).toBe(false);
        expect(pressable.props.importantForAccessibility).toBe('auto');
        expect(pressable.props.tabIndex).toBe(0);
        expect(captured.props.visible).toBe(false);
        act(() => {
            pressable.props.onPress();
        });
        expect(captured.props.visible).toBe(true);
    });
});
