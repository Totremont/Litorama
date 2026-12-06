/**
 * @jest-environment jsdom
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {View} from 'react-native';
import GlobalWrapper from '@/components/shared/GlobalWrapper';
import {ActivityIndicator} from 'react-native-paper';

// Real DOM node backing the mocked ScrollView so real touch listeners are exercised
const mockScrollNode = document.createElement('div');

jest.mock('react-native', () => {
    const React = require('react');
    const actual = jest.requireActual('react-native');
    const ScrollView = React.forwardRef(function MockScrollView(props: any, ref: any) {
        React.useImperativeHandle(ref, () => ({
            getScrollableNode: () => mockScrollNode,
            scrollTo: jest.fn(),
        }), []);
        return React.createElement(actual.View, props, props.children);
    });
    const Platform = Object.create(actual.Platform);
    Object.defineProperty(Platform, 'OS', {get: () => 'web'});
    const mocked = Object.create(actual);
    Object.defineProperty(mocked, 'Platform', {value: Platform, configurable: true});
    Object.defineProperty(mocked, 'ScrollView', {value: ScrollView, configurable: true});
    return mocked;
});

jest.mock('react-native-paper', () => {
    const React = require('react');
    const {View: PaperView} = jest.requireActual('react-native');
    const ActivityIndicator = (props: any) => React.createElement(PaperView, {testID: 'refresh-spinner'});
    ActivityIndicator.displayName = 'ActivityIndicator';
    return {
        useTheme: () => ({colors: {surface: '#ffffff'}}),
        ActivityIndicator,
    };
});

jest.mock('@/components/shared/CustomText', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').Text, null, props.children);
    },
}));

jest.mock('@/utils/react', () => ({
    appWidth: {mobile: 400},
    size: {FULL: '100%', CUSTOM: (n: number) => n},
    spacing: {NORMAL: 8, LONG: 16, SMALL: 4},
}));

jest.mock('@/utils/resources', () => ({
    actionByPlatform: (_android: any, web: any) => web?.(),
}));

jest.mock('@/i18n', () => ({
    __esModule: true,
    default: {t: (key: string) => key},
}));

function touch(type: string, touches: {clientX: number, clientY: number}[], target?: EventTarget) {
    const event = new Event(type, {cancelable: true, bubbles: true});
    Object.defineProperty(event, 'touches', {value: touches});
    if (target) {
        Object.defineProperty(event, 'target', {value: target});
    }
    act(() => {
        (target ?? mockScrollNode).dispatchEvent(event);
    });
}

function pull(endY: number, startY = 100) {
    touch('touchstart', [{clientX: 0, clientY: startY}]);
    touch('touchmove', [{clientX: 0, clientY: startY + 10}]);
    touch('touchmove', [{clientX: 0, clientY: endY}]);
    touch('touchend', []);
}

let mounted: TestRenderer.ReactTestRenderer | null = null;

function renderWrapper(onRefresh = jest.fn(), refreshing = false) {
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
        tree = TestRenderer.create(
            <GlobalWrapper refreshControl={React.createElement(View as any, {refreshing, onRefresh})}>
                <View/>
            </GlobalWrapper>,
        );
    });
    mounted = tree;
    return tree;
}

beforeEach(() => {
    mockScrollNode.scrollTop = 0;
    mockScrollNode.innerHTML = '';
    mockScrollNode.style.overscrollBehaviorY = '';
});

afterEach(() => {
    act(() => mounted?.unmount());
    mounted = null;
});

describe('GlobalWrapper - web pull to refresh', () => {
    it('fires onRefresh exactly once when the pull passes the threshold', () => {
        const onRefresh = jest.fn();
        renderWrapper(onRefresh);
        pull(250); // dy 150 -> pull 75 >= 60
        touch('touchend', []);
        expect(onRefresh).toHaveBeenCalledTimes(1);
    });

    it('does not fire onRefresh below the threshold', () => {
        const onRefresh = jest.fn();
        renderWrapper(onRefresh);
        pull(180); // dy 80 -> pull 40 < 60
        expect(onRefresh).not.toHaveBeenCalled();
    });

    it('does not fire when the scroll is not at the top', () => {
        const onRefresh = jest.fn();
        renderWrapper(onRefresh);
        mockScrollNode.scrollTop = 100;
        pull(300);
        expect(onRefresh).not.toHaveBeenCalled();
    });

    it('ignores horizontal gestures so it does not steal carousel swipes', () => {
        const onRefresh = jest.fn();
        renderWrapper(onRefresh);
        touch('touchstart', [{clientX: 0, clientY: 100}]);
        touch('touchmove', [{clientX: 100, clientY: 120}]);
        touch('touchend', []);
        expect(onRefresh).not.toHaveBeenCalled();
    });

    it('ignores upward gestures', () => {
        const onRefresh = jest.fn();
        renderWrapper(onRefresh);
        touch('touchstart', [{clientX: 0, clientY: 300}]);
        touch('touchmove', [{clientX: 0, clientY: 150}]);
        touch('touchend', []);
        expect(onRefresh).not.toHaveBeenCalled();
    });

    it('ignores multi-touch gestures', () => {
        const onRefresh = jest.fn();
        renderWrapper(onRefresh);
        touch('touchstart', [{clientX: 0, clientY: 100}, {clientX: 0, clientY: 100}]);
        touch('touchmove', [{clientX: 0, clientY: 300}]);
        touch('touchend', []);
        expect(onRefresh).not.toHaveBeenCalled();
    });

    it('prevents the default downward scroll before the lock so iOS cannot claim the gesture', () => {
        const onRefresh = jest.fn();
        renderWrapper(onRefresh);
        touch('touchstart', [{clientX: 0, clientY: 100}]);
        // Below the lock threshold but clearly vertical: still prevented.
        const event = new Event('touchmove', {cancelable: true, bubbles: true});
        Object.defineProperty(event, 'touches', {value: [{clientX: 0, clientY: 104}]});
        let defaultPrevented = false;
        act(() => {
            defaultPrevented = !mockScrollNode.dispatchEvent(event);
        });
        expect(defaultPrevented).toBe(true);
    });

    it('does not prevent default for horizontally dominant moves', () => {
        const onRefresh = jest.fn();
        renderWrapper(onRefresh);
        touch('touchstart', [{clientX: 0, clientY: 100}]);
        const event = new Event('touchmove', {cancelable: true, bubbles: true});
        Object.defineProperty(event, 'touches', {value: [{clientX: 40, clientY: 104}]});
        let defaultPrevented = false;
        act(() => {
            defaultPrevented = !mockScrollNode.dispatchEvent(event);
        });
        expect(defaultPrevented).toBe(false);
    });

    it('does not fire when the gesture is cancelled', () => {
        const onRefresh = jest.fn();
        renderWrapper(onRefresh);
        touch('touchstart', [{clientX: 0, clientY: 100}]);
        touch('touchmove', [{clientX: 0, clientY: 300}]);
        touch('touchcancel', []);
        touch('touchend', []);
        expect(onRefresh).not.toHaveBeenCalled();
    });

    it('does not fire while already refreshing', () => {
        const onRefresh = jest.fn();
        renderWrapper(onRefresh, true);
        pull(300);
        expect(onRefresh).not.toHaveBeenCalled();
    });

    it('does not fire when a nested scroller can consume the gesture', () => {
        const onRefresh = jest.fn();
        renderWrapper(onRefresh);
        const nested = document.createElement('div');
        Object.defineProperty(nested, 'scrollTop', {value: 50});
        Object.defineProperty(nested, 'scrollHeight', {value: 500});
        Object.defineProperty(nested, 'clientHeight', {value: 100});
        mockScrollNode.appendChild(nested);
        touch('touchstart', [{clientX: 0, clientY: 100}], nested);
        touch('touchmove', [{clientX: 0, clientY: 300}], nested);
        touch('touchend', [], nested);
        expect(onRefresh).not.toHaveBeenCalled();
    });

    it('shows the release text past the threshold and removes listeners on unmount', () => {
        const onRefresh = jest.fn();
        const tree = renderWrapper(onRefresh);
        expect(mockScrollNode.style.overscrollBehaviorY).toBe('none');
        touch('touchstart', [{clientX: 0, clientY: 100}]);
        touch('touchmove', [{clientX: 0, clientY: 250}]);
        const {Text} = require('react-native');
        const labels = tree.root.findAllByType(Text as any).map(node => node.props.children);
        expect(labels).toContain('shared.refresh.release');

        act(() => tree.unmount());
        mounted = null;
        expect(mockScrollNode.style.overscrollBehaviorY).toBe('');
        pull(300);
        expect(onRefresh).not.toHaveBeenCalled();
    });

    it('restores a non-empty previous overscrollBehaviorY on unmount', () => {
        mockScrollNode.style.overscrollBehaviorY = 'auto';
        const tree = renderWrapper(jest.fn());
        expect(mockScrollNode.style.overscrollBehaviorY).toBe('none');
        act(() => tree.unmount());
        mounted = null;
        expect(mockScrollNode.style.overscrollBehaviorY).toBe('auto');
    });

    it('shows ActivityIndicator while refreshing', () => {
        const tree = renderWrapper(jest.fn(), true);
        expect(tree.root.findByType(ActivityIndicator as any)).toBeTruthy();
    });

    it('does not render the refresh indicator while idle', () => {
        const tree = renderWrapper(jest.fn());
        const {Text} = require('react-native');
        const labels = tree.root.findAllByType(Text as any).map(node => node.props.children);
        expect(labels).not.toContain('shared.refresh.pull');
        expect(tree.root.findAllByType(ActivityIndicator as any)).toHaveLength(0);
    });
});
