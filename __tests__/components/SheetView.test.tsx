import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {BackHandler, Dimensions, Platform, ScrollView, StyleSheet, View} from 'react-native';
import {SheetView} from '@/app/(tabs)/map';
import {spacing} from '@/utils/react';
import * as Reanimated from 'react-native-reanimated';
import * as GestureHandler from 'react-native-gesture-handler';
import * as Worklets from 'react-native-worklets';
import type {SheetAPI} from '@/app/(tabs)/map';
import type {MapData} from '@/services/map-service';

jest.mock('@shopify/flash-list', () => {
    const React = require('react');
    const {View} = require('react-native');
    const FlashList = React.forwardRef((props: any, ref: any) => {
        React.useImperativeHandle(ref, () => ({scrollToIndex: jest.fn(), scrollToTop: jest.fn()}), []);
        return React.createElement(View, null,
            (props.data ?? []).map((item: any, index: number) =>
                React.createElement(React.Fragment, {key: index}, props.renderItem?.({item, index}))));
    });
    FlashList.displayName = 'FlashList';
    return {FlashList};
});

jest.mock('react-native-paper', () => {
    const React = require('react');
    const {View} = require('react-native');
    const passthrough = (props: any) => React.createElement(View, props, props.children);
    return {
        useTheme: () => ({colors: {onSurface: '#000', inverseSurface: '#000', elevation: {level1: '#fff'}}}),
        Button: passthrough,
        IconButton: passthrough,
        Surface: passthrough,
        SegmentedButtons: passthrough,
        Portal: ({children}: any) => children ?? null,
    };
});

jest.mock('react-native-reanimated', () => {
    const React = require('react');
    const {View} = jest.requireActual('react-native');
    const sharedValues: {value: any}[] = [];
    return {
        __esModule: true,
        __sharedValues: sharedValues,
        default: {View: (props: any) => React.createElement(View, props)},
        useSharedValue: (init: any) => {
            const [box] = React.useState(() => {
                const b = {value: init};
                sharedValues.push(b);
                return b;
            });
            return box;
        },
        cancelAnimation: jest.fn(),
        useAnimatedStyle: (fn: any) => fn(),
        withSpring: jest.fn((value: any) => value),
    };
});

jest.mock('react-native-worklets', () => ({scheduleOnRN: jest.fn((fn: any, ...args: any[]) => fn(...args))}));

jest.mock('react-native-gesture-handler', () => {
    const React = require('react');
    const {View} = jest.requireActual('react-native');
    const panHandlers: Record<string, (event: any) => void> = {};
    const chain: any = new Proxy({}, {
        get: (t: any, prop: string) => (fn: any) => {
            panHandlers[prop] = fn;
            return chain;
        },
    });
    const pan = jest.fn(() => chain);
    return {
        __panHandlers: panHandlers,
        __pan: pan,
        Gesture: {Pan: pan},
        GestureDetector: (props: any) => React.createElement('GestureDetector', props, props.children),
        GestureHandlerRootView: (props: any) => React.createElement(View, props),
    };
});

jest.mock('expo-router', () => ({useLocalSearchParams: () => ({})}));
jest.mock('expo-location', () => ({
    Accuracy: {Balanced: 3},
    getLastKnownPositionAsync: jest.fn(() => Promise.resolve(null)),
    getCurrentPositionAsync: jest.fn(() => Promise.resolve(null)),
}));
jest.mock('@maplibre/maplibre-react-native', () => ({}));

jest.mock('@/i18n', () => ({
    __esModule: true,
    default: {t: (key: string, opts?: any) => (opts?.count != null ? `${key}:${opts.count}` : key)},
}));

jest.mock('@/utils/resources', () => ({
    getIcon: jest.fn(() => 'icon-asset'),
    isEnumValue: (e: any, v: any) => Object.values(e).includes(v),
}));

jest.mock('@/components/map/MapCanvas', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/map/MapItemDrawer', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/map/MapItemDetails', () => {
    const React = require('react');
    const {View} = jest.requireActual('react-native');
    const captured: {current: any, instances: number} = {current: null, instances: 0};
    const MapItemDetails = (props: any) => {
        const [instanceId] = React.useState(() => ++captured.instances);
        captured.current = {...props, instanceId};
        return React.createElement(View, {testID: 'map-item-details'});
    };
    return {__esModule: true, default: MapItemDetails, __captured: captured};
});
jest.mock('@/components/map/SimpleMessage', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/EmptyView', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/CustomText', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/CustomLoading', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/CustomDivider', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/InformationAlert', () => ({
    InformationAlert: () => null,
    InformationAlertType: {ERROR: 'ERROR', INFO: 'INFO'},
}));
jest.mock('@/components/shared/HorizontalView', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').View, props, props.children);
    },
}));

jest.mock('@/services/data-service', () => ({
    findEcoPuntos: jest.fn(),
    findZones: jest.fn(),
    findCityNewEvents: jest.fn(),
    findPowerOutages: jest.fn(),
}));

jest.mock('@/appwrite-client', () => ({
    account: {get: jest.fn(), getSession: jest.fn(), createJWT: jest.fn()},
    tablesDb: {
        createRow: jest.fn(),
        updateRow: jest.fn(),
        getRow: jest.fn(),
        listRows: jest.fn(),
        deleteRow: jest.fn(),
    },
    storage: {getFileViewURL: jest.fn(), deleteFile: jest.fn()},
    functions: {createExecution: jest.fn()},
    ID: {unique: () => 'unique-id'},
    Query: {},
    ExecutionMethod: {POST: 'POST'},
    OAuthProvider: {Google: 'google'},
}));

const sharedValues = (Reanimated as any).__sharedValues as {value: any}[];
const panHandlers = (GestureHandler as any).__panHandlers as Record<string, (...args: any[]) => void>;
const mockPan = (GestureHandler as any).__pan as jest.Mock;
const mockScheduleOnRN = Worklets.scheduleOnRN as jest.Mock;
const mockWithSpring = Reanimated.withSpring as jest.Mock;

const POINT = [-60.7, -31.6];
const ecoA = {$id: 'eco-a', name: 'Eco A', location: POINT};
const ecoB = {$id: 'eco-b', name: 'Eco B', location: POINT};

const data = {
    ecopuntos: [ecoA, ecoB],
    truckZones: [],
    newsWithEvents: [],
    powerOutageZones: [],
    list: [ecoA, ecoB],
} as unknown as MapData;

const HEADER_HEIGHT = 40;
const REAL_PLATFORM_OS = Platform.OS;

const mounted: TestRenderer.ReactTestRenderer[] = [];

function sheetElement(ref: React.RefObject<SheetAPI | null>, availableHeight = 500, selectedItem?: any) {
    return (
        <SheetView
            ref={ref}
            availableHeight={availableHeight}
            data={data}
            selectedItem={selectedItem}
            onItemSelected={jest.fn()}
            onExitGroup={jest.fn()}
            setRegion={jest.fn()}
        />
    );
}

function createSheet(element: any) {
    let renderer!: TestRenderer.ReactTestRenderer;
    act(() => {
        renderer = TestRenderer.create(element);
    });
    mounted.push(renderer);
    return renderer;
}

function renderSheet(availableHeight = 500, selectedItem?: any) {
    const ref = React.createRef<SheetAPI>();
    return {renderer: createSheet(sheetElement(ref, availableHeight, selectedItem)), ref};
}

function measureHeader(renderer: TestRenderer.ReactTestRenderer, height = HEADER_HEIGHT) {
    const detector = renderer.root.findAll(node => (node.type as any) === 'GestureDetector')[0];
    const handle = detector.findAllByType(View as any)[0];
    act(() => {
        handle.props.onLayout({nativeEvent: {layout: {height}}});
    });
}

function paneScrolls(renderer: TestRenderer.ReactTestRenderer) {
    return renderer.root.findAllByType(ScrollView as any);
}

function measureContent(renderer: TestRenderer.ReactTestRenderer, index: number, height: number) {
    act(() => {
        paneScrolls(renderer)[index].props.onContentSizeChange(0, height);
    });
}

function detailsProps() {
    return (require('@/components/map/MapItemDetails') as any).__captured;
}

function measureDetails(height: number) {
    act(() => {
        detailsProps().current?.onContentHeightChange?.(height);
    });
}

function detailsPane(renderer: TestRenderer.ReactTestRenderer) {
    return renderer.root.findAllByType(View as any)
        .filter(v => v.props.testID === 'map-item-details');
}

function detailsPaneContainer(renderer: TestRenderer.ReactTestRenderer) {
    let node = detailsPane(renderer)[0]?.parent;
    while (node && typeof StyleSheet.flatten(node.props.style)?.width !== 'number') {
        node = node.parent;
    }
    return node;
}

function rowOf(renderer: TestRenderer.ReactTestRenderer) {
    return paneScrolls(renderer)[0].parent!;
}

function modalOf(renderer: TestRenderer.ReactTestRenderer) {
    return renderer.root.findAllByType(View as any)
        .find(v => StyleSheet.flatten(v.props.style)?.position === 'absolute')!;
}

function stubPlatformOS(os: string) {
    Object.defineProperty(Platform, 'OS', {configurable: true, get: () => os});
}

function lastSpringTarget() {
    const calls = mockWithSpring.mock.calls;
    return calls.length ? calls[calls.length - 1][0] : undefined;
}

function springTargets() {
    return mockWithSpring.mock.calls.map(call => call[0]);
}

function modalMaxHeight(renderer: TestRenderer.ReactTestRenderer) {
    const modal = renderer.root.findAllByType(View as any)
        .find(v => StyleSheet.flatten(v.props.style)?.position === 'absolute');
    return StyleSheet.flatten(modal!.props.style)?.maxHeight;
}

beforeEach(() => {
    jest.useFakeTimers();
    sharedValues.length = 0;
    detailsProps().current = null;
    detailsProps().instances = 0;
    Object.keys(panHandlers).forEach(key => delete panHandlers[key]);
    mockPan.mockClear();
    mockScheduleOnRN.mockClear();
    mockWithSpring.mockClear();
    mockWithSpring.mockImplementation((value: any) => value);
});

afterEach(() => {
    for (const renderer of mounted.splice(0)) {
        act(() => renderer.unmount());
    }
    stubPlatformOS(REAL_PLATFORM_OS);
    jest.useRealTimers();
});

describe('SheetView - bounded bottom sheet', () => {
    it('caps the sheet at the measured scene height minus spacing.LONG', () => {
        const {renderer} = renderSheet(500);
        expect(modalMaxHeight(renderer)).toBe(500 - spacing.LONG);
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        expect(modalMaxHeight(renderer)).toBe(500 - spacing.LONG);
    });

    it('snaps to header-only, then list height once content is measured', () => {
        const {renderer} = renderSheet(500);
        measureHeader(renderer);
        expect(lastSpringTarget()).toBe(HEADER_HEIGHT);
        measureContent(renderer, 0, 300);
        expect(lastSpringTarget()).toBe(HEADER_HEIGHT + 300);
    });

    it('caps list and details targets equally when content exceeds available height', () => {
        const ref = React.createRef<SheetAPI>();
        const renderer = createSheet(sheetElement(ref));
        measureHeader(renderer);
        measureContent(renderer, 0, 900);
        const maxSheetHeight = 500 - spacing.LONG;
        expect(lastSpringTarget()).toBe(maxSheetHeight);
        expect(StyleSheet.flatten(paneScrolls(renderer)[0].props.style)?.height).toBe('100%');
        act(() => {
            renderer.update(sheetElement(ref, 500, ecoA));
        });
        measureDetails(900);
        act(() => {
            jest.advanceTimersByTime(300);
        });
        expect(springTargets()).toContain(maxSheetHeight);
        // The pane keeps its expanded height (capped at the body limit) so the
        // sheet clips it instead of the layout being remounted per state.
        expect(StyleSheet.flatten(detailsPaneContainer(renderer)!.props.style)?.height).toBe(500 - spacing.LONG - HEADER_HEIGHT);
    });

    it('opens details with measured details content and back returns to list', () => {
        const ref = React.createRef<SheetAPI>();
        const renderer = createSheet(sheetElement(ref));
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        act(() => {
            renderer.update(sheetElement(ref, 500, ecoA));
        });
        measureDetails(500);
        act(() => {
            jest.advanceTimersByTime(300);
        });
        const detailsTarget = Math.min(HEADER_HEIGHT + 500, 500 - spacing.LONG);
        expect(springTargets()).toContain(detailsTarget);
        expect(detailsProps().current?.summaryAreaHeight).toBe(300);
        const back = renderer.root.findAllByType(View as any).find(v => v.props.icon === 'chevron-left');
        expect(back).toBeTruthy();
        act(() => {
            back!.props.onPress();
        });
        expect(springTargets()).toContain(HEADER_HEIGHT + 300);
        expect(detailsProps().current?.summaryAreaHeight).toBe(300);
    });

    it('onShowList clears details state and returns to list height', () => {
        const {renderer, ref} = renderSheet(500, ecoA);
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        measureDetails(500);
        act(() => {
            jest.advanceTimersByTime(300);
        });
        act(() => {
            ref.current!.onShowList();
        });
        expect(springTargets()).toContain(HEADER_HEIGHT + 300);
        expect(renderer.root.findAllByType(View as any).filter(v => v.props.icon === 'chevron-left')).toHaveLength(0);
        expect(detailsProps().current?.summaryAreaHeight).toBe(300);
    });

    it('clamps sheet bounds when the scene shrinks', () => {
        const ref = React.createRef<SheetAPI>();
        const renderer = createSheet(sheetElement(ref));
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        expect(lastSpringTarget()).toBe(HEADER_HEIGHT + 300);
        act(() => {
            renderer.update(sheetElement(ref, 200));
        });
        const maxSheetHeight = 200 - spacing.LONG;
        expect(modalMaxHeight(renderer)).toBe(maxSheetHeight);
        expect(lastSpringTarget()).toBe(Math.min(HEADER_HEIGHT + 300, maxSheetHeight));
    });

    it('drags relative to drag start and clamps to the measured bounds', () => {
        const {renderer} = renderSheet(500);
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        const listTarget = HEADER_HEIGHT + 300;
        const heightOffset = sharedValues[0];
        expect(heightOffset.value).toBe(listTarget);
        act(() => {
            panHandlers.onBegin({});
            panHandlers.onUpdate({translationY: 50});
        });
        expect(heightOffset.value).toBe(listTarget - 50);
        act(() => {
            panHandlers.onUpdate({translationY: -9999});
        });
        expect(heightOffset.value).toBe(listTarget);
        act(() => {
            panHandlers.onUpdate({translationY: 9999});
        });
        expect(heightOffset.value).toBe(HEADER_HEIGHT);
        act(() => {
            panHandlers.onFinalize({}, true);
        });
        expect(lastSpringTarget()).toBe(HEADER_HEIGHT);
    });

    it('does not settle when the pan is cancelled before the pointer is released', () => {
        const {renderer} = renderSheet(500);
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        const springCount = mockWithSpring.mock.calls.length;
        act(() => {
            panHandlers.onBegin({});
            panHandlers.onUpdate({translationY: 100});
            panHandlers.onFinalize({}, false);
        });
        expect(mockWithSpring.mock.calls).toHaveLength(springCount);
    });

    it('keeps the same pan gesture across unrelated rerenders', () => {
        const ref = React.createRef<SheetAPI>();
        const renderer = createSheet(sheetElement(ref));
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        const panCount = mockPan.mock.calls.length;
        act(() => {
            renderer.update(sheetElement(ref));
        });
        expect(mockPan).toHaveBeenCalledTimes(panCount);
    });

    it('does not overwrite an active drag when content measurements change', () => {
        const {renderer} = renderSheet(500);
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        const heightOffset = sharedValues[0];
        act(() => {
            panHandlers.onBegin({});
            panHandlers.onUpdate({translationY: 100});
        });
        const draggedHeight = heightOffset.value;
        measureContent(renderer, 0, 350);
        expect(heightOffset.value).toBe(draggedHeight);
        act(() => {
            panHandlers.onFinalize({}, true);
        });
        expect(lastSpringTarget()).toBe(HEADER_HEIGHT + 350);
    });

    it('starts the release spring on the UI thread before syncing state to RN', () => {
        const {renderer} = renderSheet(500);
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        mockWithSpring.mockClear();
        mockScheduleOnRN.mockClear();
        act(() => {
            panHandlers.onBegin({});
            panHandlers.onUpdate({translationY: 100});
            panHandlers.onFinalize({}, true);
        });
        expect(mockWithSpring).toHaveBeenCalledTimes(1);
        expect(mockScheduleOnRN).toHaveBeenCalledTimes(1);
        expect(mockWithSpring.mock.invocationCallOrder[0]).toBeLessThan(mockScheduleOnRN.mock.invocationCallOrder[0]);
    });

    it('keeps measurements blocked until the released snap state reaches RN', () => {
        const {renderer} = renderSheet(500);
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        let flushState!: () => void;
        mockWithSpring.mockClear();
        mockScheduleOnRN.mockImplementationOnce((fn: (...args: any[]) => void, ...args: any[]) => {
            flushState = () => fn(...args);
        });
        act(() => {
            panHandlers.onBegin({});
            panHandlers.onUpdate({translationY: 9999});
            panHandlers.onFinalize({}, true);
        });
        expect(lastSpringTarget()).toBe(HEADER_HEIGHT);
        measureContent(renderer, 0, 350);
        expect(lastSpringTarget()).toBe(HEADER_HEIGHT);
        act(() => flushState());
        measureContent(renderer, 0, 360);
        expect(lastSpringTarget()).toBe(HEADER_HEIGHT);
    });

    it('does not fall back to the stale list state while snapping up to details', () => {
        const {renderer} = renderSheet(500, ecoA);
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        measureDetails(500);
        act(() => {
            jest.advanceTimersByTime(300);
            panHandlers.onBegin({});
            panHandlers.onUpdate({translationY: 140});
            panHandlers.onFinalize({}, true);
        });
        const detailsTarget = Math.min(HEADER_HEIGHT + 500, 500 - spacing.LONG);
        let flushState!: () => void;
        mockWithSpring.mockClear();
        mockScheduleOnRN.mockImplementationOnce((fn: (...args: any[]) => void, ...args: any[]) => {
            flushState = () => fn(...args);
        });
        act(() => {
            panHandlers.onBegin({});
            panHandlers.onUpdate({translationY: -9999});
            panHandlers.onFinalize({}, true);
        });
        expect(lastSpringTarget()).toBe(detailsTarget);
        measureDetails(520);
        expect(lastSpringTarget()).toBe(detailsTarget);
        act(() => flushState());
    });

    it('drops the previous item height and reopens at the new item height when it shrinks', () => {
        const ref = React.createRef<SheetAPI>();
        const renderer = createSheet(sheetElement(ref));
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        act(() => {
            renderer.update(sheetElement(ref, 500, ecoA));
        });
        measureDetails(600);
        act(() => {
            jest.advanceTimersByTime(300);
        });
        act(() => {
            panHandlers.onBegin({});
            panHandlers.onUpdate({translationY: 9999});
            panHandlers.onFinalize({}, true);
        });
        act(() => {
            renderer.update(sheetElement(ref, 500, ecoB));
        });
        act(() => {
            jest.advanceTimersByTime(300);
        });
        expect(StyleSheet.flatten(detailsPaneContainer(renderer)!.props.style)?.height).toBe(300);
        measureDetails(150);
        expect(springTargets()).toContain(HEADER_HEIGHT + 150);
        expect(StyleSheet.flatten(detailsPaneContainer(renderer)!.props.style)?.height).toBe(150);
    });

    it('drops the previous item height and reopens at the new item height when it grows', () => {
        const ref = React.createRef<SheetAPI>();
        const renderer = createSheet(sheetElement(ref));
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        act(() => {
            renderer.update(sheetElement(ref, 500, ecoA));
        });
        measureDetails(150);
        act(() => {
            jest.advanceTimersByTime(300);
        });
        act(() => {
            renderer.update(sheetElement(ref, 500, ecoB));
        });
        expect(StyleSheet.flatten(detailsPaneContainer(renderer)!.props.style)?.height).toBe(300);
        measureDetails(600);
        act(() => {
            jest.advanceTimersByTime(300);
        });
        expect(springTargets()).toContain(500 - spacing.LONG);
        expect(StyleSheet.flatten(detailsPaneContainer(renderer)!.props.style)?.height).toBe(500 - spacing.LONG - HEADER_HEIGHT);
    });

    it('re-animates to the measured height when the measurement arrives after the open delay', () => {
        const ref = React.createRef<SheetAPI>();
        const renderer = createSheet(sheetElement(ref));
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        act(() => {
            renderer.update(sheetElement(ref, 500, ecoA));
        });
        act(() => {
            jest.advanceTimersByTime(300);
        });
        expect(springTargets()).toContain(HEADER_HEIGHT + 300);
        measureDetails(200);
        expect(springTargets()).toContain(HEADER_HEIGHT + 200);
        expect(StyleSheet.flatten(detailsPaneContainer(renderer)!.props.style)?.height).toBe(200);
    });

    it('remounts MapItemDetails per item id and keeps the measurement on same-id rerenders', () => {
        const ref = React.createRef<SheetAPI>();
        const renderer = createSheet(sheetElement(ref));
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        act(() => {
            renderer.update(sheetElement(ref, 500, ecoA));
        });
        measureDetails(500);
        act(() => {
            jest.advanceTimersByTime(300);
        });
        const firstInstance = detailsProps().current?.instanceId;
        act(() => {
            renderer.update(sheetElement(ref, 500, ecoA));
        });
        expect(detailsProps().current?.instanceId).toBe(firstInstance);
        expect(StyleSheet.flatten(detailsPaneContainer(renderer)!.props.style)?.height).toBe(500 - spacing.LONG - HEADER_HEIGHT);
        act(() => {
            renderer.update(sheetElement(ref, 500, ecoB));
        });
        expect(detailsProps().current?.instanceId).not.toBe(firstInstance);
        expect(StyleSheet.flatten(detailsPaneContainer(renderer)!.props.style)?.height).toBe(300);
    });

    it('anchors the sheet to the bottom and animates height instead of translating', () => {
        const {renderer, ref} = renderSheet(500);
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        act(() => {
            renderer.update(sheetElement(ref));
        });
        const style = StyleSheet.flatten(modalOf(renderer).props.style);
        expect(style.bottom).toBe(0);
        expect(style.top).toBeUndefined();
        expect(style.height).toBe(HEADER_HEIGHT + 300);
        const transforms = (style.transform ?? []) as any[];
        expect(transforms.some(t => 'translateY' in t)).toBe(false);
        expect(style.overflow).toBe('hidden');
    });

    it('fills the double-width row with flex while panes keep a fixed width', () => {
        const {renderer} = renderSheet(500, ecoA);
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        measureDetails(500);
        act(() => {
            jest.advanceTimersByTime(300);
        });
        const rowStyle = StyleSheet.flatten(rowOf(renderer).props.style);
        expect(rowStyle.flex).toBe(1);
        expect(rowStyle.minHeight).toBe(0);
        expect(rowStyle.flexDirection).toBe('row');
        expect(rowStyle.height).toBeUndefined();
        expect(rowStyle.gap).toBe(spacing.NORMAL);
        expect(rowStyle.overflow).toBe('hidden');
        const listStyle = StyleSheet.flatten(paneScrolls(renderer)[0].props.style);
        expect(listStyle.height).toBe('100%');
        expect(listStyle.flexGrow).toBe(0);
        expect(listStyle.flexShrink).toBe(0);
        expect(listStyle.minHeight).toBe(0);
        expect(listStyle.alignSelf).toBe('stretch');
        const detailsStyle = StyleSheet.flatten(detailsPaneContainer(renderer)!.props.style);
        expect(detailsStyle.height).toBe(500 - spacing.LONG - HEADER_HEIGHT);
        expect(detailsStyle.flexGrow).toBe(0);
        expect(detailsStyle.flexShrink).toBe(0);
        expect(detailsStyle.minHeight).toBe(0);
        expect(detailsStyle.alignSelf).toBe('flex-start');
        expect(detailsStyle.width).toBe(listStyle.width);
    });

    it('keeps the pan gesture on the handle and out of the body scrolls', () => {
        const {renderer} = renderSheet(500);
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        const detector = renderer.root.findAll(node => (node.type as any) === 'GestureDetector')[0];
        expect(detector.findAllByType(ScrollView as any)).toHaveLength(0);
        for (const scroll of paneScrolls(renderer)) {
            let node = scroll.parent;
            while (node) {
                expect((node.type as any)).not.toBe('GestureDetector');
                node = node.parent;
            }
            expect(scroll.props.nestedScrollEnabled).toBe(true);
        }
    });

    it('pads the scroll content instead of the fixed-height row', () => {
        const {renderer} = renderSheet(500);
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        const pane = paneScrolls(renderer)[0];
        expect(StyleSheet.flatten(pane.props.contentContainerStyle)?.paddingBottom).toBe(spacing.NORMAL);
        expect(StyleSheet.flatten(pane.parent!.props.style)?.paddingBottom).toBeUndefined();
    });

    it('keeps details open when a drag ends near the details height', () => {
        const {renderer} = renderSheet(500, ecoA);
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        measureDetails(500);
        act(() => {
            jest.advanceTimersByTime(300);
        });
        const detailsTarget = Math.min(HEADER_HEIGHT + 500, 500 - spacing.LONG);
        const heightOffset = sharedValues[0];
        expect(heightOffset.value).toBe(detailsTarget);
        act(() => {
            panHandlers.onBegin({});
            panHandlers.onUpdate({translationY: -20});
            panHandlers.onFinalize({}, true);
        });
        expect(lastSpringTarget()).toBe(detailsTarget);
        expect(detailsProps().current?.summaryAreaHeight).toBe(300);
        expect(renderer.root.findAllByType(View as any).filter(v => v.props.icon === 'chevron-left')).toHaveLength(1);
    });

    it('keeps details open after the scene shrinks', () => {
        const ref = React.createRef<SheetAPI>();
        const renderer = createSheet(sheetElement(ref, 500, ecoA));
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        measureDetails(500);
        act(() => {
            jest.advanceTimersByTime(300);
        });
        act(() => {
            renderer.update(sheetElement(ref, 200, ecoA));
        });
        const maxSheetHeight = 200 - spacing.LONG;
        expect(springTargets()).toContain(Math.min(HEADER_HEIGHT + 500, maxSheetHeight));
        expect(renderer.root.findAllByType(View as any).filter(v => v.props.icon === 'chevron-left')).toHaveLength(1);
    });

    it('settles to the list height but preserves the detail pane and selection', () => {
        const {renderer} = renderSheet(500, ecoA);
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        measureDetails(500);
        act(() => {
            jest.advanceTimersByTime(300);
        });
        const detailsTarget = Math.min(HEADER_HEIGHT + 500, 500 - spacing.LONG);
        expect(sharedValues[0].value).toBe(detailsTarget);
        act(() => {
            panHandlers.onBegin({});
            panHandlers.onUpdate({translationY: 140});
            panHandlers.onFinalize({}, true);
        });
        expect(springTargets()).toContain(HEADER_HEIGHT + 300);
        expect(detailsPane(renderer)).toHaveLength(1);
        expect(detailsProps().current?.item).toBe(ecoA);
        expect(detailsProps().current?.summaryAreaHeight).toBe(300);
        // The pane keeps its expanded height; the sheet clips it at the list target
        expect(StyleSheet.flatten(detailsPaneContainer(renderer)!.props.style)?.height).toBe(500 - spacing.LONG - HEADER_HEIGHT);
        expect(renderer.root.findAllByType(View as any).filter(v => v.props.icon === 'chevron-left')).toHaveLength(1);
    });

    it('reaches the details height again when dragging up on the collapsed detail pane', () => {
        const {renderer} = renderSheet(500, ecoA);
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        measureDetails(500);
        act(() => {
            jest.advanceTimersByTime(300);
        });
        const detailsTarget = Math.min(HEADER_HEIGHT + 500, 500 - spacing.LONG);
        act(() => {
            panHandlers.onBegin({});
            panHandlers.onUpdate({translationY: 140});
            panHandlers.onFinalize({}, true);
        });
        expect(sharedValues[0].value).toBe(HEADER_HEIGHT + 300);
        act(() => {
            panHandlers.onBegin({});
            panHandlers.onUpdate({translationY: -9999});
        });
        expect(sharedValues[0].value).toBe(detailsTarget);
        act(() => {
            panHandlers.onFinalize({}, true);
        });
        expect(lastSpringTarget()).toBe(detailsTarget);
        expect(detailsProps().current?.summaryAreaHeight).toBe(300);
    });

    it('keeps the list snap when a different item is selected on the collapsed detail pane', () => {
        const {renderer, ref} = renderSheet(500, ecoA);
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        measureDetails(500);
        act(() => {
            jest.advanceTimersByTime(300);
        });
        act(() => {
            panHandlers.onBegin({});
            panHandlers.onUpdate({translationY: 140});
            panHandlers.onFinalize({}, true);
        });
        expect(sharedValues[0].value).toBe(HEADER_HEIGHT + 300);
        act(() => {
            renderer.update(sheetElement(ref, 500, ecoB));
        });
        act(() => {
            jest.advanceTimersByTime(300);
        });
        measureDetails(400);
        expect(lastSpringTarget()).toBe(HEADER_HEIGHT + 300);
        expect(detailsProps().current?.item).toBe(ecoB);
        expect(detailsProps().current?.summaryAreaHeight).toBe(300);
        expect(renderer.root.findAllByType(View as any).filter(v => v.props.icon === 'chevron-left')).toHaveLength(1);
    });

    it('stays in details when a different item is selected while expanded', () => {
        const {renderer, ref} = renderSheet(500, ecoA);
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        measureDetails(500);
        act(() => {
            jest.advanceTimersByTime(300);
        });
        expect(sharedValues[0].value).toBe(Math.min(HEADER_HEIGHT + 500, 500 - spacing.LONG));
        act(() => {
            renderer.update(sheetElement(ref, 500, ecoB));
        });
        act(() => {
            jest.advanceTimersByTime(300);
        });
        measureDetails(400);
        expect(lastSpringTarget()).toBe(Math.min(HEADER_HEIGHT + 400, 500 - spacing.LONG));
        expect(detailsProps().current?.item).toBe(ecoB);
        expect(detailsProps().current?.summaryAreaHeight).toBe(300);
        expect(renderer.root.findAllByType(View as any).filter(v => v.props.icon === 'chevron-left')).toHaveLength(1);
    });

    it('expands to details when the same item is clicked on the collapsed detail pane', () => {
        const {renderer, ref} = renderSheet(500, ecoA);
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        measureDetails(500);
        act(() => {
            jest.advanceTimersByTime(300);
        });
        const detailsTarget = Math.min(HEADER_HEIGHT + 500, 500 - spacing.LONG);
        act(() => {
            panHandlers.onBegin({});
            panHandlers.onUpdate({translationY: 140});
            panHandlers.onFinalize({}, true);
        });
        expect(sharedValues[0].value).toBe(HEADER_HEIGHT + 300);
        act(() => {
            ref.current!.onMapItemClicked(ecoA as any);
        });
        expect(lastSpringTarget()).toBe(detailsTarget);
        expect(detailsProps().current?.summaryAreaHeight).toBe(300);
        expect(renderer.root.findAllByType(View as any).filter(v => v.props.icon === 'chevron-left')).toHaveLength(1);
    });

    it('onHideSheet reduces an open details sheet to the list target without clearing the pane', () => {
        const {renderer, ref} = renderSheet(500, ecoA);
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        measureDetails(500);
        act(() => {
            jest.advanceTimersByTime(300);
        });
        const detailsTarget = Math.min(HEADER_HEIGHT + 500, 500 - spacing.LONG);
        expect(sharedValues[0].value).toBe(detailsTarget);
        act(() => {
            ref.current!.onHideSheet();
        });
        expect(lastSpringTarget()).toBe(HEADER_HEIGHT + 300);
        expect(detailsPane(renderer)).toHaveLength(1);
        expect(detailsProps().current?.summaryAreaHeight).toBe(300);
        expect(renderer.root.findAllByType(View as any).filter(v => v.props.icon === 'chevron-left')).toHaveLength(1);
        const springCount = mockWithSpring.mock.calls.length;
        act(() => {
            ref.current!.onHideSheet();
        });
        expect(mockWithSpring.mock.calls.length).toBe(springCount);
        expect(lastSpringTarget()).toBe(HEADER_HEIGHT + 300);
    });

    it('clears the pane and animates the anchored shell down to the list on back', () => {
        const {renderer, ref} = renderSheet(500, ecoA);
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        measureDetails(500);
        act(() => {
            jest.advanceTimersByTime(300);
        });
        const detailsTarget = Math.min(HEADER_HEIGHT + 500, 500 - spacing.LONG);
        const back = renderer.root.findAllByType(View as any).find(v => v.props.icon === 'chevron-left')!;
        mockWithSpring.mockImplementationOnce(() => sharedValues[0].value);
        act(() => {
            back.props.onPress();
        });
        expect(springTargets()).toContain(HEADER_HEIGHT + 300);
        expect(renderer.root.findAllByType(View as any).filter(v => v.props.icon === 'chevron-left')).toHaveLength(0);
        expect(detailsProps().current?.summaryAreaHeight).toBe(300);
        act(() => {
            renderer.update(sheetElement(ref, 500, ecoA));
        });
        const style = StyleSheet.flatten(modalOf(renderer).props.style);
        expect(style.bottom).toBe(0);
        expect(style.height).toBe(detailsTarget);
        const transforms = (style.transform ?? []) as any[];
        expect(transforms.some(t => 'translateY' in t)).toBe(false);
    });

    it('keeps the detail pane when capped list and details heights are equal', () => {
        const {renderer} = renderSheet(500, ecoA);
        measureHeader(renderer);
        measureContent(renderer, 0, 900);
        measureDetails(900);
        act(() => {
            jest.advanceTimersByTime(300);
        });
        const maxSheetHeight = 500 - spacing.LONG;
        expect(sharedValues[0].value).toBe(maxSheetHeight);
        act(() => {
            panHandlers.onBegin({});
            panHandlers.onUpdate({translationY: 30});
            panHandlers.onFinalize({}, true);
        });
        expect(lastSpringTarget()).toBe(maxSheetHeight);
        expect(detailsPane(renderer)).toHaveLength(1);
        expect(detailsProps().current?.summaryAreaHeight).toBe(maxSheetHeight - HEADER_HEIGHT);
        expect(renderer.root.findAllByType(View as any).filter(v => v.props.icon === 'chevron-left')).toHaveLength(1);
    });

    it('re-anchors the pane offset when the window width changes while details stay open', () => {
        const {renderer} = renderSheet(500, ecoA);
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        measureDetails(500);
        act(() => {
            jest.advanceTimersByTime(300);
        });
        const contentOffset = sharedValues[1];
        const initialWidth = Dimensions.get('window').width;
        expect(contentOffset.value).toBe(initialWidth - spacing.NORMAL);
        const originalWindow = Dimensions.get('window');
        try {
            act(() => {
                (Dimensions as any).set({
                    window: {width: 900, height: 600, scale: 1, fontScale: 1},
                });
            });
            expect(contentOffset.value).toBe(900 - spacing.NORMAL);
            expect(sharedValues[0].value).toBe(Math.min(HEADER_HEIGHT + 500, 500 - spacing.LONG));
            expect(detailsPane(renderer)).toHaveLength(1);
            expect(detailsProps().current?.item).toBe(ecoA);
        } finally {
            act(() => {
                (Dimensions as any).set({window: originalWindow});
            });
        }
    });

    it('keeps the detail pane mounted at its expanded height when dragged to the header', () => {
        const {renderer} = renderSheet(500, ecoA);
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        measureDetails(500);
        act(() => {
            jest.advanceTimersByTime(300);
        });
        expect(detailsProps().current?.summaryAreaHeight).toBe(300);
        act(() => {
            panHandlers.onBegin({});
            panHandlers.onUpdate({translationY: 9999});
            panHandlers.onFinalize({}, true);
        });
        expect(lastSpringTarget()).toBe(HEADER_HEIGHT);
        expect(detailsPane(renderer)).toHaveLength(1);
        expect(StyleSheet.flatten(detailsPaneContainer(renderer)!.props.style)?.height).toBe(500 - spacing.LONG - HEADER_HEIGHT);
        expect(detailsProps().current?.summaryAreaHeight).toBe(300);
        expect(renderer.root.findAllByType(View as any).filter(v => v.props.icon === 'chevron-left')).toHaveLength(1);
    });

    it('stays hidden after dragging to the header even when measurements update', () => {
        const {renderer} = renderSheet(500);
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        act(() => {
            panHandlers.onBegin({});
            panHandlers.onUpdate({translationY: 9999});
            panHandlers.onFinalize({}, true);
        });
        expect(lastSpringTarget()).toBe(HEADER_HEIGHT);
        measureContent(renderer, 0, 350);
        expect(lastSpringTarget()).toBe(HEADER_HEIGHT);
    });

    it('returns from details to the list on Android hardware back', () => {
        stubPlatformOS('android');
        let hardwareBackHandler: ((...args: any[]) => any) | undefined;
        const remove = jest.fn();
        const addEventListener = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, handler) => {
            hardwareBackHandler = handler;
            return {remove};
        });
        const {renderer} = renderSheet(500, ecoA);
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        measureDetails(500);
        act(() => {
            jest.advanceTimersByTime(300);
        });
        expect(hardwareBackHandler).toBeDefined();
        act(() => {
            expect(hardwareBackHandler!()).toBe(true);
        });
        expect(renderer.root.findAllByType(View as any).filter(v => v.props.icon === 'chevron-left')).toHaveLength(0);
        expect(remove).toHaveBeenCalledTimes(1);
        addEventListener.mockRestore();
    });

    it('returns from details to the list on PWA browser back', () => {
        stubPlatformOS('web');
        const originalWindow = (globalThis as any).window;
        const listeners = new Set<() => void>();
        const history = {
            state: {},
            pushState: jest.fn((state: unknown) => {
                history.state = state as {};
            }),
            back: jest.fn(),
        };
        const fakeWindow = {
            history,
            location: {href: 'https://huella.eco/map'},
            addEventListener: jest.fn((type: string, listener: () => void) => {
                if (type === 'popstate') listeners.add(listener);
            }),
            removeEventListener: jest.fn((type: string, listener: () => void) => {
                if (type === 'popstate') listeners.delete(listener);
            }),
        };
        Object.defineProperty(globalThis, 'window', {configurable: true, writable: true, value: fakeWindow});
        try {
            const {renderer} = renderSheet(500, ecoA);
            measureHeader(renderer);
            measureContent(renderer, 0, 300);
            measureDetails(500);
            act(() => {
                jest.advanceTimersByTime(300);
            });
            expect(history.pushState).toHaveBeenCalledTimes(1);
            expect(listeners.size).toBe(1);
            act(() => {
                listeners.forEach(listener => listener());
            });
            expect(renderer.root.findAllByType(View as any).filter(v => v.props.icon === 'chevron-left')).toHaveLength(0);
            expect(history.back).not.toHaveBeenCalled();
        }
        finally {
            Object.defineProperty(globalThis, 'window', {configurable: true, writable: true, value: originalWindow});
        }
    });

    it('stays on the list when an unrelated rerender arrives more than 250ms after going back', () => {
        const {renderer, ref} = renderSheet(500, ecoA);
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        measureDetails(500);
        act(() => {
            jest.advanceTimersByTime(300);
        });
        const back = renderer.root.findAllByType(View as any).find(v => v.props.icon === 'chevron-left')!;
        act(() => {
            back.props.onPress();
        });
        act(() => {
            jest.advanceTimersByTime(300);
            renderer.update(sheetElement(ref, 400, ecoA));
        });
        act(() => {
            jest.advanceTimersByTime(300);
        });
        expect(renderer.root.findAllByType(View as any).filter(v => v.props.icon === 'chevron-left')).toHaveLength(0);
    });

    it('opens the details pane when a new item becomes selected after the delay', () => {
        const {renderer, ref} = renderSheet(500);
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        act(() => {
            renderer.update(sheetElement(ref, 500, ecoB));
        });
        act(() => {
            jest.advanceTimersByTime(300);
        });
        expect(detailsProps().current?.item).toBe(ecoB);
        expect(renderer.root.findAllByType(View as any).filter(v => v.props.icon === 'chevron-left')).toHaveLength(1);
    });

    it('cancels the delayed open when the selection is cleared before the delay', () => {
        const {renderer, ref} = renderSheet(500);
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        act(() => {
            renderer.update(sheetElement(ref, 500, ecoA));
        });
        act(() => {
            jest.advanceTimersByTime(100);
            renderer.update(sheetElement(ref, 500, undefined));
        });
        act(() => {
            jest.advanceTimersByTime(500);
        });
        expect(detailsPane(renderer)).toHaveLength(0);
        expect(renderer.root.findAllByType(View as any).filter(v => v.props.icon === 'chevron-left')).toHaveLength(0);
    });

    it('cancels the delayed open when a group is entered before the delay', () => {
        const {renderer, ref} = renderSheet(500);
        measureHeader(renderer);
        measureContent(renderer, 0, 300);
        act(() => {
            renderer.update(sheetElement(ref, 500, ecoA));
        });
        act(() => {
            jest.advanceTimersByTime(100);
            renderer.update(
                <SheetView
                    ref={ref}
                    availableHeight={500}
                    data={data}
                    selectedGroup={{key: 'g', point: POINT, entries: [], items: [ecoA, ecoB]} as any}
                    onItemSelected={jest.fn()}
                    onExitGroup={jest.fn()}
                    setRegion={jest.fn()}
                />,
            );
        });
        act(() => {
            jest.advanceTimersByTime(500);
        });
        expect(detailsPane(renderer)).toHaveLength(0);
        expect(renderer.root.findAllByType(View as any).filter(v => v.props.icon === 'chevron-left')).toHaveLength(0);
    });
});
