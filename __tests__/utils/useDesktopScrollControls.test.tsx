/**
 * @jest-environment jsdom
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {Platform} from 'react-native';
import useDesktopScrollControls from '@/utils/useDesktopScrollControls';

const realOS = Platform.OS;
const results: boolean[] = [];
const mounted: TestRenderer.ReactTestRenderer[] = [];

function Probe() {
    results.push(useDesktopScrollControls());
    return null;
}

function render() {
    let renderer!: TestRenderer.ReactTestRenderer;
    act(() => {
        renderer = TestRenderer.create(<Probe/>);
    });
    mounted.push(renderer);
    return renderer;
}

type FakeMql = {
    media: string,
    matches: boolean,
    addEventListener: jest.Mock,
    removeEventListener: jest.Mock,
    fire: () => void,
};

function installMatchMedia(coarse: boolean, fine: boolean) {
    const created: FakeMql[] = [];
    const make = (query: string, matches: boolean): FakeMql => {
        const listeners: (() => void)[] = [];
        const mql: FakeMql = {
            media: query,
            matches,
            addEventListener: jest.fn((type: string, cb: () => void) => {
                listeners.push(cb);
            }),
            removeEventListener: jest.fn((type: string, cb: () => void) => {
                const index = listeners.indexOf(cb);
                if (index >= 0) {
                    listeners.splice(index, 1);
                }
            }),
            fire: () => {
                listeners.slice().forEach(cb => cb());
            },
        };
        created.push(mql);
        return mql;
    };
    const coarseMql = make('(pointer: coarse)', coarse);
    const fineMql = make('(any-pointer: fine)', fine);
    (window as any).matchMedia = jest.fn((query: string) =>
        query === '(pointer: coarse)' ? coarseMql : fineMql);
    return {coarseMql, fineMql, created};
}

beforeEach(() => {
    (Platform as any).OS = 'web';
    results.length = 0;
    delete (window as any).matchMedia;
});

afterEach(() => {
    (Platform as any).OS = realOS;
    delete (window as any).matchMedia;
    for (const renderer of mounted.splice(0)) {
        act(() => renderer.unmount());
    }
});

describe('useDesktopScrollControls', () => {
    it('returns true on web when matchMedia is unavailable', () => {
        render();
        expect(results[results.length - 1]).toBe(true);
    });

    it('returns true for a fine-pointer-only device', () => {
        installMatchMedia(false, true);
        render();
        expect(results[results.length - 1]).toBe(true);
    });

    it('returns false for a coarse-primary device without a fine pointer', () => {
        installMatchMedia(true, false);
        render();
        expect(results[results.length - 1]).toBe(false);
    });

    it('returns true for hybrid devices with both coarse and fine pointers', () => {
        installMatchMedia(true, true);
        render();
        expect(results[results.length - 1]).toBe(true);
    });

    it('returns false on native', () => {
        (Platform as any).OS = 'ios';
        render();
        expect(results[results.length - 1]).toBe(false);
    });

    it('re-evaluates when a media query change event fires', () => {
        const {fineMql} = installMatchMedia(true, false);
        render();
        expect(results[results.length - 1]).toBe(false);
        act(() => {
            fineMql.matches = true;
            fineMql.fire();
        });
        expect(results[results.length - 1]).toBe(true);
    });

    it('removes media query listeners on unmount', () => {
        const {coarseMql, fineMql} = installMatchMedia(false, true);
        const renderer = render();
        expect(coarseMql.addEventListener).toHaveBeenCalledWith('change', expect.any(Function));
        expect(fineMql.addEventListener).toHaveBeenCalledWith('change', expect.any(Function));
        act(() => {
            renderer.unmount();
        });
        mounted.length = 0;
        expect(coarseMql.removeEventListener).toHaveBeenCalledWith('change', expect.any(Function));
        expect(fineMql.removeEventListener).toHaveBeenCalledWith('change', expect.any(Function));
    });
});
