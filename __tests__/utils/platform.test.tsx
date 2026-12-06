/**
 * @jest-environment jsdom
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {isStandaloneDisplayMode, useEffectiveBottomInset, viewportReachesBottomEdge} from '@/utils/platform';

const mockOs = {value: 'web' as string};

jest.mock('react-native', () => {
    const actual = jest.requireActual('react-native');
    const Platform = Object.create(actual.Platform);
    Object.defineProperty(Platform, 'OS', {get: () => mockOs.value});
    const mocked = Object.create(actual);
    Object.defineProperty(mocked, 'Platform', {value: Platform, configurable: true});
    return mocked;
});

function setViewport(innerHeight: number, screenHeight: number) {
    Object.defineProperty(window, 'innerHeight', {value: innerHeight, configurable: true});
    Object.defineProperty(window.screen, 'height', {value: screenHeight, configurable: true});
}

function Probe(props: any) {
    props.onResult(useEffectiveBottomInset(props.inset));
    return null;
}

async function measure(inset: number): Promise<number> {
    let result = -1;
    await act(async () => {
        TestRenderer.create(<Probe inset={inset} onResult={(v: number) => { result = v; }}/>);
    });
    return result;
}

beforeEach(() => {
    mockOs.value = 'web';
    setViewport(700, 800);
});

describe('viewportReachesBottomEdge', () => {
    it('es verdadero cuando el viewport llega al borde inferior de la pantalla', () => {
        setViewport(800, 800);
        expect(viewportReachesBottomEdge()).toBe(true);
    });

    it('tolera diferencias pequeñas de redondeo', () => {
        setViewport(797, 800);
        expect(viewportReachesBottomEdge()).toBe(true);
    });

    it('es falso cuando el navegador reserva espacio debajo del viewport', () => {
        setViewport(700, 800);
        expect(viewportReachesBottomEdge()).toBe(false);
    });
});

describe('isStandaloneDisplayMode', () => {
    afterEach(() => {
        delete (window.navigator as any).standalone;
        delete (window as any).matchMedia;
    });

    it('es falso en un navegador común', () => {
        expect(isStandaloneDisplayMode()).toBe(false);
    });

    it('es verdadero cuando matchMedia reporta display-mode standalone', () => {
        Object.defineProperty(window, 'matchMedia', {
            value: (query: string) => ({matches: query === '(display-mode: standalone)'}),
            configurable: true,
        });
        expect(isStandaloneDisplayMode()).toBe(true);
    });

    it('es verdadero cuando iOS expone navigator.standalone', () => {
        Object.defineProperty(window.navigator, 'standalone', {value: true, configurable: true});
        expect(isStandaloneDisplayMode()).toBe(true);
    });
});

describe('useEffectiveBottomInset', () => {
    afterEach(() => {
        delete (window.navigator as any).standalone;
        delete (window as any).matchMedia;
    });

    // Generic standalone (Android PWA): display-mode only, no navigator.standalone
    function setStandalone(value: boolean) {
        if (value) {
            Object.defineProperty(window, 'matchMedia', {
                value: (query: string) => ({matches: query === '(display-mode: standalone)'}),
                configurable: true,
            });
        } else {
            delete (window as any).matchMedia;
        }
    }

    function setIosStandalone(value: boolean) {
        if (value) {
            Object.defineProperty(window.navigator, 'standalone', {value: true, configurable: true});
        } else {
            delete (window.navigator as any).standalone;
        }
    }

    it('devuelve el inset en plataformas nativas', async () => {
        mockOs.value = 'android';
        expect(await measure(24)).toBe(24);
        mockOs.value = 'ios';
        expect(await measure(24)).toBe(24);
    });

    it('en navegador aplica el inset aunque el viewport no llegue al borde por chrome superior', async () => {
        // e.g. Chrome Android: the URL bar shrinks innerHeight but the viewport still reaches the bottom.
        setViewport(700, 800);
        expect(await measure(48)).toBe(48);
    });

    it('en navegador devuelve 0 cuando el viewport esta ocluido por teclado o multi-ventana', async () => {
        setViewport(500, 800);
        expect(await measure(48)).toBe(0);
    });

    it('en standalone devuelve 0 cuando el viewport no llega al borde inferior', async () => {
        setStandalone(true);
        setViewport(700, 800);
        expect(await measure(48)).toBe(0);
    });

    it('en standalone devuelve el inset cuando el viewport llega al borde inferior', async () => {
        setStandalone(true);
        setViewport(800, 800);
        expect(await measure(34)).toBe(34);
    });

    it('en standalone iOS aplica el inset aunque innerHeight no llegue al borde', async () => {
        // The document is stretched to 100lvh (app/+html.tsx), so env() is the home indicator.
        setIosStandalone(true);
        setViewport(812, 874);
        expect(await measure(34)).toBe(34);
    });

    it('devuelve el inset en web cuando el viewport llega al borde inferior', async () => {
        setViewport(800, 800);
        expect(await measure(34)).toBe(34);
    });

    it('devuelve 0 si no hay inset reportado aunque el viewport llegue al borde', async () => {
        setViewport(800, 800);
        expect(await measure(0)).toBe(0);
    });

    it('se actualiza cuando el viewport pasa a ocupar la pantalla completa', async () => {
        setStandalone(true);
        setViewport(700, 800);
        let result = -1;
        let renderer!: TestRenderer.ReactTestRenderer;
        await act(async () => {
            renderer = TestRenderer.create(
                <Probe inset={24} onResult={(v: number) => { result = v; }}/>
            );
        });
        expect(result).toBe(0);

        await act(async () => {
            setViewport(800, 800);
            window.dispatchEvent(new Event('resize'));
        });
        expect(result).toBe(24);
        await act(async () => renderer.unmount());
    });
});
