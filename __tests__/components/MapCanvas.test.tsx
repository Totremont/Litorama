jest.mock('react-native', () => ({
    Platform: {OS: 'ios'},
}));

jest.mock('@/components/map/MapCanvas.native', () => {
    (globalThis as any).__mapCanvasNativeCalls =
        ((globalThis as any).__mapCanvasNativeCalls ?? 0) + 1;
    return {__esModule: true, default: {sentinel: 'native'}};
});

jest.mock('@/components/map/MapCanvas.web', () => {
    (globalThis as any).__mapCanvasWebCalls =
        ((globalThis as any).__mapCanvasWebCalls ?? 0) + 1;
    return {__esModule: true, default: {sentinel: 'web'}};
});

function factoryCalls() {
    return {
        native: (globalThis as any).__mapCanvasNativeCalls ?? 0,
        web: (globalThis as any).__mapCanvasWebCalls ?? 0,
    };
}

function loadDispatcher(os: string) {
    let loaded: any;
    jest.isolateModules(() => {
        (require('react-native') as any).Platform.OS = os;
        loaded = require('@/components/map/MapCanvas.tsx');
    });
    return loaded;
}

beforeEach(() => {
    jest.resetAllMocks();
    (globalThis as any).__mapCanvasNativeCalls = 0;
    (globalThis as any).__mapCanvasWebCalls = 0;
});

afterEach(() => {
    delete (globalThis as any).__mapCanvasNativeCalls;
    delete (globalThis as any).__mapCanvasWebCalls;
});

describe('MapCanvas platform dispatcher', () => {
    it.each(['android', 'ios'])('returns the native module on %s without evaluating the web factory', (os) => {
        const module = loadDispatcher(os);
        expect(module.default).toEqual({sentinel: 'native'});
        expect(factoryCalls()).toEqual({native: 1, web: 0});
    });

    it('returns the web module on web without evaluating the native factory', () => {
        const module = loadDispatcher('web');
        expect(module.default).toEqual({sentinel: 'web'});
        expect(factoryCalls()).toEqual({native: 0, web: 1});
    });
});
