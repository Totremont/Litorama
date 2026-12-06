/**
 * @jest-environment jsdom
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {Platform, View} from 'react-native';
import {Menu} from 'react-native-paper';
import DeferredMenu from '@/components/shared/DeferredMenu';

jest.mock('react-native/Libraries/Components/View/View', () => {
    const React = require('react');
    return {
        __esModule: true,
        default: React.forwardRef(function View(props: any, ref: any) {
            return React.createElement('View', {...props, ref});
        }),
    };
});

jest.mock('react-native-safe-area-context', () => {
    const actual = jest.requireActual('react-native-safe-area-context');
    return {
        ...actual,
        useSafeAreaInsets: () => ({top: 0, bottom: 0, left: 0, right: 0}),
    };
});

const realOS = Platform.OS;
const mounted: TestRenderer.ReactTestRenderer[] = [];

const createNodeMock = () => {
    const div = document.createElement('div') as HTMLDivElement & {
        measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void,
    };
    div.appendChild(document.createElement('button'));
    div.measureInWindow = (cb) => cb(0, 0, 100, 20);
    return div;
};

function render(element: any) {
    let renderer!: TestRenderer.ReactTestRenderer;
    act(() => {
        renderer = TestRenderer.create(element, {createNodeMock});
    });
    mounted.push(renderer);
    return renderer;
}

async function flush() {
    await act(async () => {
        await Promise.resolve();
        await new Promise((resolve) => setTimeout(resolve, 500));
    });
}

beforeEach(() => {
    (Platform as any).OS = 'web';
});

afterEach(() => {
    (Platform as any).OS = realOS;
    for (const renderer of mounted.splice(0)) {
        act(() => renderer.unmount());
    }
});

describe('Paper Menu initial-close focus path (real react-native-paper, jsdom)', () => {
    it('focuses a focusable node inside the anchor on the initial visible=false mount', async () => {
        const focusSpy = jest.spyOn(HTMLElement.prototype, 'focus');
        try {
            render(
                <Menu
                    visible={false}
                    anchor={<View testID="menu-anchor"/>}
                    onDismiss={jest.fn()}
                >
                    <View/>
                </Menu>,
            );
            await flush();
            expect(focusSpy).toHaveBeenCalled();
        } finally {
            focusSpy.mockRestore();
        }
    });

    it('does not call focus on an initially closed DeferredMenu', async () => {
        const focusSpy = jest.spyOn(HTMLElement.prototype, 'focus');
        try {
            render(
                <DeferredMenu
                    visible={false}
                    anchor={<View testID="menu-anchor"/>}
                    onDismiss={jest.fn()}
                >
                    <View/>
                </DeferredMenu>,
            );
            await flush();
            expect(focusSpy).not.toHaveBeenCalled();
            expect(
                mounted[0].root.findAllByProps({testID: 'menu-anchor'}).length,
            ).toBeGreaterThanOrEqual(1);
        } finally {
            focusSpy.mockRestore();
        }
    });
});
