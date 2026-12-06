/**
 * @jest-environment jsdom
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import RootHTML from '@/app/+html';

jest.mock('expo-router/html', () => ({
    ScrollViewStyleReset: () => null,
}));

describe('+html shell', () => {
    it('does not hardcode a document title', async () => {
        let renderer!: TestRenderer.ReactTestRenderer;
        await act(async () => {
            renderer = TestRenderer.create(<RootHTML><div/></RootHTML>);
        });
        expect(renderer.root.findAllByType('title' as any)).toHaveLength(0);
        act(() => renderer.unmount());
    });

    it('declares a high-res icon link so Chrome shortcuts do not reuse apple-touch-icon', async () => {
        let renderer!: TestRenderer.ReactTestRenderer;
        await act(async () => {
            renderer = TestRenderer.create(<RootHTML><div/></RootHTML>);
        });
        const links = renderer.root.findAllByType('link' as any);
        expect(links.some((node: any) =>
            node.props.rel === 'icon' &&
            node.props.sizes === '512x512' &&
            node.props.href === '/icons/icon-512.png'
        )).toBe(true);
        expect(links.some((node: any) =>
            node.props.rel === 'apple-touch-icon' &&
            node.props.href === '/icons/apple-touch-icon.png'
        )).toBe(true);
        act(() => renderer.unmount());
    });

    it('injects persistent scrollbar styles limited to fine-pointer devices', async () => {
        let renderer!: TestRenderer.ReactTestRenderer;
        await act(async () => {
            renderer = TestRenderer.create(<RootHTML><div/></RootHTML>);
        });
        const styles = renderer.root
            .findAllByType('style' as any)
            .map((node: any) => node.props.dangerouslySetInnerHTML?.__html ?? '');
        const css = styles.find((s: string) => s.includes('::-webkit-scrollbar'));
        expect(css).toBeDefined();
        expect(css).toContain('@media (any-pointer: fine)');
        expect(css).toContain('@supports selector(::-webkit-scrollbar)');
        expect(css).toContain('@supports not selector(::-webkit-scrollbar)');
        expect(css).toMatch(/@supports selector\(::-webkit-scrollbar\)[\s\S]*?scrollbar-width: auto/);
        expect(css).toMatch(/@supports selector\(::-webkit-scrollbar\)[\s\S]*?scrollbar-color: auto/);
        expect(css).toMatch(/@supports selector\(::-webkit-scrollbar\)[\s\S]*?::-webkit-scrollbar {[^}]*width: 10px/);
        expect(css).toMatch(/@supports selector\(::-webkit-scrollbar\)[\s\S]*?::-webkit-scrollbar-thumb {[^}]*rgba\(128, 128, 128, 0\.45\)/);
        expect(css).toMatch(/@supports not selector\(::-webkit-scrollbar\)[\s\S]*?scrollbar-width: thin/);
        expect(css).toMatch(/@supports not selector\(::-webkit-scrollbar\)[\s\S]*?scrollbar-color: rgba\(128, 128, 128, 0\.45\) transparent/);
        expect(css).not.toContain('scrollbar-width: none');
        act(() => renderer.unmount());
    });

    it('stretches the document to the full screen height in standalone only', async () => {
        let renderer!: TestRenderer.ReactTestRenderer;
        await act(async () => {
            renderer = TestRenderer.create(<RootHTML><div/></RootHTML>);
        });
        const styles = renderer.root
            .findAllByType('style' as any)
            .map((node: any) => node.props.dangerouslySetInnerHTML?.__html ?? '');
        const css = styles.find((s: string) => s.includes('display-mode: standalone'));
        expect(css).toBeDefined();
        expect(css).toMatch(/@media \(display-mode: standalone\)[\s\S]*100lvh/);
        act(() => renderer.unmount());
    });
});
