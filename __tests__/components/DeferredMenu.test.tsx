import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {Platform, View} from 'react-native';
import DeferredMenu from '@/components/shared/DeferredMenu';

jest.mock('react-native-paper', () => {
    const React = require('react');
    const {View} = jest.requireActual('react-native');
    const registry = {mounts: 0, renders: [] as {id: number, visible: boolean}[]};
    const Menu = (props: any) => {
        const [id] = React.useState(() => {
            registry.mounts++;
            return registry.mounts;
        });
        registry.renders.push({id, visible: props.visible});
        return React.createElement(View, {testID: 'paper-menu'}, props.anchor, props.children);
    };
    return {__esModule: true, __registry: registry, Menu};
});

const registry = (require('react-native-paper') as any).__registry as {
    mounts: number,
    renders: {id: number, visible: boolean}[],
};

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

const anchor = <View testID="menu-anchor"/>;

beforeEach(() => {
    (Platform as any).OS = 'web';
    registry.mounts = 0;
    registry.renders.length = 0;
});

afterEach(() => {
    (Platform as any).OS = realOS;
    for (const renderer of mounted.splice(0)) {
        act(() => renderer.unmount());
    }
});

describe('DeferredMenu', () => {
    it('does not mount Paper Menu on web while initially closed and still renders the anchor', () => {
        const renderer = render(
            <DeferredMenu visible={false} anchor={anchor} onDismiss={jest.fn()}>
                <View/>
            </DeferredMenu>,
        );
        expect(registry.mounts).toBe(0);
        expect(renderer.root.findAllByProps({testID: 'paper-menu'})).toHaveLength(0);
        expect(
            renderer.root.findAllByProps({testID: 'menu-anchor'}).length,
        ).toBeGreaterThanOrEqual(1);
    });

    it('mounts Paper Menu on the first open and keeps the same instance across close and reopen', () => {
        const element = (visible: boolean) => (
            <DeferredMenu visible={visible} anchor={anchor} onDismiss={jest.fn()}>
                <View/>
            </DeferredMenu>
        );
        const renderer = render(element(false));
        expect(registry.mounts).toBe(0);
        act(() => {
            renderer.update(element(true));
        });
        expect(registry.mounts).toBe(1);
        expect(registry.renders[0].visible).toBe(true);
        act(() => {
            renderer.update(element(false));
        });
        expect(registry.mounts).toBe(1);
        expect(registry.renders[registry.renders.length - 1].visible).toBe(false);
        act(() => {
            renderer.update(element(true));
        });
        expect(registry.mounts).toBe(1);
        expect(registry.renders[registry.renders.length - 1]).toEqual({id: 1, visible: true});
    });

    it('renders Paper Menu directly on native even when closed', () => {
        (Platform as any).OS = 'ios';
        const renderer = render(
            <DeferredMenu visible={false} anchor={anchor} onDismiss={jest.fn()}>
                <View/>
            </DeferredMenu>,
        );
        expect(registry.mounts).toBe(1);
        expect(registry.renders[0].visible).toBe(false);
        expect(
            renderer.root.findAllByProps({testID: 'menu-anchor'}).length,
        ).toBeGreaterThanOrEqual(1);
    });
});
