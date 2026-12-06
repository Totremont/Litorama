import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {Linking, Platform, ScrollView, StyleSheet, View} from 'react-native';
import MapItemDetails, {HighlightedText, MapDetailsLayout} from '@/components/map/MapItemDetails';
import {AppGlobalContext, spacing} from '@/utils/react';
import {createCalendarEvent, openCalendarEvent} from '@/services/calendar-service';
import i18n from '@/i18n';
import {City, ZoneScheduleType} from '@/utils/types/shared-types';

jest.mock('react-native-paper', () => {
    const React = require('react');
    const {Pressable, Text, View} = jest.requireActual('react-native');
    const passthrough = (props: any) => React.createElement(View, props, props.children);
    const Button = (props: any) => React.createElement(
        Pressable,
        {testID: `button-${props.icon}`, mode: props.mode, onPress: props.disabled ? undefined : props.onPress},
        typeof props.children === 'string' ? React.createElement(Text, null, props.children) : props.children,
    );
    Button.displayName = 'Button';
    return {
        useTheme: () => ({colors: new Proxy({}, {get: () => '#000000'})}),
        Button,
        Divider: passthrough,
        Icon: passthrough,
        Portal: ({children}: any) => children ?? null,
    };
});

jest.mock('expo-image', () => {
    const React = require('react');
    const {View} = jest.requireActual('react-native');
    return {Image: (props: any) => React.createElement(View, {testID: 'expo-image', style: props.style})};
});

jest.mock('expo-router', () => ({useRouter: () => ({push: jest.fn()})}));

jest.mock('@/i18n', () => ({
    __esModule: true,
    default: {
        t: (key: string, opts?: any) => {
            let text = opts?.count != null ? `${key}:${opts.count}` : key;
            for (const name of Object.keys(opts ?? {})) {
                if (name !== 'count') {
                    text = text.replaceAll(`{{${name}}}`, String(opts[name]));
                }
            }
            return text;
        },
    },
}));

jest.mock('@/utils/react', () => ({
    AppGlobalContext: require('react').createContext({requestPermission: () => Promise.resolve(false)}),
    borderRadius: {SMALL: 4, NORMAL: 8, BIG: 16, FULL: 999},
    customColors: new Proxy({withOpacity: () => 'rgba(0,0,0,0.5)'} as any, {get: (t: any, k: string | symbol) => t[k] ?? '#000000'}),
    fontFamily: {GREAT_VIBES: 'GreatVibes', KANIT: 'Kanit'},
    iconSize: {SMALL: 16},
    routes: {ASSISTANT: '/assistant'},
    size: {FULL: '100%', BIG: 40, NORMAL: 16, CUSTOM: (n: number) => n},
    spacing: {SMALL: 4, SMALL_EXTRA: 2, NORMAL: 8, LONG: 16, CUSTOM: (n: number) => n},
    useExtendedTheme: () => ({colors: new Proxy({}, {get: () => '#000000'})}),
}));

jest.mock('@/utils/resources', () => ({
    getImage: jest.fn(() => 'image-asset'),
}));

jest.mock('@/utils/distance', () => ({formatDistance: () => '1 km'}));

jest.mock('@/utils/times', () => ({
    allWeekDays: [0, 1, 2, 3, 4, 5, 6],
    compareInterval: () => 0,
    compareTimes: () => 0,
    convertToDate: () => ({time: {hour: 0, minute: 0}}),
    DayFormat: () => null,
    formatDay: () => 'day',
    formatTime: () => '00:00',
    getDayFromDate: () => 0,
}));

jest.mock('@/services/calendar-service', () => ({
    createCalendarEvent: jest.fn(),
    openCalendarEvent: jest.fn(),
}));

jest.mock('@/services/home-service', () => ({getAnnouncementStatus: () => null}));

jest.mock('@/components/map/MarkerDrawer', () => ({getCityNewCategory: () => 'category'}));

jest.mock('@/components/shared/KeyRow', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').View, {testID: 'key-row', title: props.title}, props.children);
    },
}));
jest.mock('@/components/shared/HighText', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/CustomText', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/EmptyView', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/RemoteImage', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').View, {testID: 'expo-image', style: props.style});
    },
}));
jest.mock('@/components/shared/HorizontalView', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').View, props, props.children);
    },
}));
jest.mock('@/components/shared/ViewIcon', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').View, null, props.children);
    },
}));
jest.mock('@/components/shared/WeekViewer', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(
            jest.requireActual('react-native').View,
            {testID: 'week-viewer', selected: props.selected},
        );
    },
}));
jest.mock('@/components/shared/CustomChip', () => ({
    CustomChip: (props: any) => {
        const React = require('react');
        return React.createElement(
            jest.requireActual('react-native').View,
            {testID: 'custom-chip', selected: props.selected, onPress: props.onPress},
            props.children,
        );
    },
    ColorMode: {PRIMARY: 'PRIMARY', SECONDARY: 'SECONDARY', TERTIARY: 'TERTIARY'},
}));
jest.mock('@/components/shared/InformationAlert', () => ({
    InformationAlert: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').View, {
            testID: 'information-alert',
            visible: props.visible,
            type: props.type,
            message: props.message,
            actionText: props.actionText,
            onActionPress: props.onActionPress,
        });
    },
    InformationAlertType: {ERROR: 'ERROR', WARNING: 'WARNING', SUCCESS: 'SUCCESS', INFO: 'INFO'},
}));
jest.mock('@/components/shared/Overlay', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(
            jest.requireActual('react-native').View,
            {testID: 'reminder-overlay', visible: props.visible, setVisible: props.setVisible, onConfirm: props.onConfirm},
            props.visible ? props.children : null,
        );
    },
}));

const POINT: [number, number] = [-60.7, -31.6];

const ECOPUNTO = {
    $id: 'eco-1',
    name: 'Eco A',
    location: POINT,
    city: City.SANTA_FE,
    address: 'Calle 1',
    schedule: [],
    startTime: {hour: 8, minute: 0},
    endTime: {hour: 18, minute: 0},
    isEcoCarga: false,
    isLibrary: false,
    isAutomatic: false,
} as any;

const ZONE = {
    $id: 'zone-1',
    name: 'Zone A',
    city: City.SANTA_FE,
    polygon: [[POINT, POINT, POINT]],
    schedule: [],
    pickups: [],
    scheduleType: ZoneScheduleType.MORNING,
    startTime: {hour: 8, minute: 0},
    endTime: {hour: 18, minute: 0},
    $updatedAt: '2024-01-01T00:00:00.000Z',
} as any;

const OUTAGE = {
    $id: 'outage-1',
    name: 'Outage A',
    city: City.SANTA_FE,
    polygon: [[POINT, POINT, POINT]],
    reason: 'Mantenimiento',
    startDate: Date.now() - 3600000,
    endDate: Date.now() + 86400000,
    addresses: ['Calle 1'],
} as any;

const EVENT = {
    $id: 'event-1',
    title: 'Event A',
    summary: 'summary',
    cityNew: {picture: null, title: 'news', link: 'https://x', city: City.SANTA_FE},
    addresses: ['Calle 1'],
    locations: [JSON.stringify(POINT)],
    startDate: Date.now() + 3600000,
    endDate: Date.now() + 7200000,
} as any;

const mounted: TestRenderer.ReactTestRenderer[] = [];

function render(element: any) {
    let renderer!: TestRenderer.ReactTestRenderer;
    act(() => {
        renderer = TestRenderer.create(element);
    });
    mounted.push(renderer);
    return renderer;
}

function allScrolls(renderer: TestRenderer.ReactTestRenderer) {
    return renderer.root.findAllByType(ScrollView as any);
}

// The full body scroll is always the last one; a summary-only scroll is
// prepended when the layout is collapsed (footerVisible=false).
function bodyScroll(renderer: TestRenderer.ReactTestRenderer) {
    const scrolls = allScrolls(renderer);
    return scrolls[scrolls.length - 1];
}

function layoutParts(renderer: TestRenderer.ReactTestRenderer) {
    const scroll = bodyScroll(renderer);
    let layout: TestRenderer.ReactTestInstance | null = scroll.parent;
    while (layout && !layout.children.some(c => c === scroll)) {
        layout = layout.parent;
    }
    const children = layout!.children as TestRenderer.ReactTestInstance[];
    const header = children[0];
    const footer = children[children.length - 1];
    return {layout: layout!, header, body: scroll, footer, scrolls: allScrolls(renderer)};
}

function buttonsInside(node: TestRenderer.ReactTestInstance) {
    return node.findAll(n => typeof n.props.testID === 'string' && n.props.testID.startsWith('button-'))
        .map(n => n.props.testID as string);
}

function expectFixedSections(renderer: TestRenderer.ReactTestRenderer, footerButtons: string[]) {
    const {layout, header, body, footer, scrolls} = layoutParts(renderer);
    const layoutStyle = StyleSheet.flatten(layout.props.style);
    expect(layoutStyle.flex).toBe(1);
    expect(layoutStyle.minHeight).toBe(0);
    let ancestor = layout.parent;
    while (ancestor) {
        if (ancestor.props.style !== undefined) {
            const ancestorStyle = StyleSheet.flatten(ancestor.props.style);
            expect(ancestorStyle?.flex).toBe(1);
            expect(ancestorStyle?.minHeight).toBe(0);
        }
        ancestor = ancestor.parent;
    }
    const headerStyle = StyleSheet.flatten(header.props.style);
    expect(headerStyle.flexShrink).toBe(0);
    expect(headerStyle.gap).toBe(spacing.NORMAL);
    expect(headerStyle.paddingBottom).toBe(spacing.NORMAL);
    const bodyStyle = StyleSheet.flatten(body.props.style);
    expect(bodyStyle.flex).toBe(1);
    expect(bodyStyle.minHeight).toBe(0);
    expect(body.props.nestedScrollEnabled).toBe(true);
    const contentStyle = StyleSheet.flatten(body.props.contentContainerStyle);
    expect(contentStyle.gap).toBe(spacing.SMALL);
    expect(contentStyle.paddingBottom).toBe(spacing.SMALL);
    const footerStyle = StyleSheet.flatten(footer.props.style);
    expect(footerStyle.flexShrink).toBe(0);
    expect(footerStyle.paddingVertical).toBe(spacing.NORMAL);
    expect(header.findAllByProps({testID: 'expo-image'}).length).toBeGreaterThan(0);
    for (const testID of footerButtons) {
        expect(buttonsInside(footer)).toContain(testID);
        expect(buttonsInside(body)).not.toContain(testID);
    }
    return {header, body, footer, scrolls};
}

beforeEach(() => {
    jest.useFakeTimers();
    jest.resetAllMocks();
    jest.spyOn(Linking, 'openURL').mockImplementation(() => Promise.resolve(true));
});

afterEach(() => {
    for (const renderer of mounted.splice(0)) {
        act(() => renderer.unmount());
    }
    jest.useRealTimers();
});

describe('HighlightedText', () => {
    it('colors <text> segments, bolds *text* segments and keeps the rest as plain text', () => {
        const renderer = render(
            <HighlightedText text={'Un <EcoPunto> recibe *vidrio* y papel.'} color={'plain'} highlightColor={'accent'}/>
        );
        const outer = renderer.root.findByProps({variant: 'bodyMedium', color: 'plain'});
        const parts = React.Children.toArray(outer.props.children);
        expect(parts.filter(part => typeof part === 'string')).toEqual(['Un ', ' recibe ', ' y papel.']);
        const [highlight, bold] = parts.filter(part => typeof part !== 'string') as React.ReactElement<any>[];
        expect(highlight.props).toEqual(expect.objectContaining({children: 'EcoPunto', color: 'accent', bolder: true}));
        expect(bold.props).toEqual(expect.objectContaining({children: 'vidrio', color: 'plain', bold: true}));
    });
});

describe('MapDetailsLayout', () => {
    it('reports the combined natural height of header, summary, body and footer', () => {
        const onContentHeightChange = jest.fn();
        const renderer = render(
            <MapDetailsLayout
                header={<View testID="fixed-header"/>}
                footer={<View testID="fixed-footer"/>}
                summary={<View testID="summary-box"/>}
                onContentHeightChange={onContentHeightChange}
            >
                <View testID="body"/>
            </MapDetailsLayout>,
        );
        const {header, body, footer, scrolls} = layoutParts(renderer);
        const summaryScroll = scrolls[0];
        act(() => {
            header.props.onLayout({nativeEvent: {layout: {height: 120}}});
        });
        act(() => {
            summaryScroll.props.onLayout({nativeEvent: {layout: {height: 80}}});
        });
        act(() => {
            footer.props.onLayout({nativeEvent: {layout: {height: 60}}});
        });
        act(() => {
            body.props.onContentSizeChange(0, 420);
        });
        act(() => {
            jest.advanceTimersByTime(10);
        });
        expect(onContentHeightChange).toHaveBeenLastCalledWith(680);
    });

    it('fixes the summary band to the collapsed area minus the header height', () => {
        const onContentHeightChange = jest.fn();
        const renderer = render(
            <MapDetailsLayout
                header={<View/>}
                footer={<View/>}
                summary={<View testID="summary-box"/>}
                summaryAreaHeight={200}
                onContentHeightChange={onContentHeightChange}
            >
                <View testID="rest-box"/>
            </MapDetailsLayout>,
        );
        const {header, body, footer, scrolls} = layoutParts(renderer);
        const summaryScroll = scrolls[0];
        // Before the header measures, the band gets the whole reserved area
        expect(StyleSheet.flatten(summaryScroll.props.style).height).toBe(200);
        act(() => {
            header.props.onLayout({nativeEvent: {layout: {height: 120}}});
        });
        const bandStyle = StyleSheet.flatten(summaryScroll.props.style);
        expect(bandStyle.height).toBe(80);
        expect(bandStyle.flexGrow).toBe(0);
        expect(bandStyle.flexShrink).toBe(0);
        // The summary scrolls internally and stretches to fill the band
        expect(StyleSheet.flatten(summaryScroll.props.contentContainerStyle).flexGrow).toBe(1);
        expect(summaryScroll.props.nestedScrollEnabled).toBe(true);
        expect(summaryScroll.findAllByProps({testID: 'summary-box'}).length).toBeGreaterThan(0);
        expect(summaryScroll.findAllByProps({testID: 'rest-box'})).toHaveLength(0);
        // Body and footer stay in the normal flow; the sheet clips them, not the layout
        const bodyStyle = StyleSheet.flatten(body.props.style);
        expect(bodyStyle.position).toBeUndefined();
        expect(bodyStyle.flex).toBe(1);
        const footerStyle = StyleSheet.flatten(footer.props.style);
        expect(footerStyle.position).toBeUndefined();
        expect(footerStyle.opacity).toBeUndefined();
        expect(footer.props.pointerEvents).toBeUndefined();
        // The reported height uses the fixed band, not the summary content
        act(() => {
            summaryScroll.props.onLayout({nativeEvent: {layout: {height: 80}}});
        });
        act(() => {
            footer.props.onLayout({nativeEvent: {layout: {height: 60}}});
        });
        act(() => {
            body.props.onContentSizeChange(0, 420);
        });
        act(() => {
            jest.advanceTimersByTime(10);
        });
        expect(onContentHeightChange).toHaveBeenLastCalledWith(680);
    });

    it('keeps the summary band unbounded when no collapsed area is given', () => {
        const renderer = render(
            <MapDetailsLayout
                header={<View/>}
                footer={<View/>}
                summary={<View testID="summary-box"/>}
            >
                <View/>
            </MapDetailsLayout>,
        );
        const {scrolls} = layoutParts(renderer);
        expect(StyleSheet.flatten(scrolls[0].props.style).height).toBeUndefined();
    });
});

describe('MapItemDetails variants', () => {
    const baseProps = {calendarPermission: true, onBack: jest.fn()};

    it('EcoPunto keeps image/title header fixed and actions in a fixed footer', () => {
        const renderer = render(<MapItemDetails {...baseProps} item={ECOPUNTO}/>);
        const {footer} = expectFixedSections(renderer, ['button-recycle', 'button-map']);
        expect(buttonsInside(footer)).toEqual(expect.arrayContaining(['button-recycle', 'button-map']));
    });

    it('TruckZone keeps the checkUpdated action fixed in the footer', () => {
        const renderer = render(<MapItemDetails {...baseProps} item={ZONE}/>);
        expectFixedSections(renderer, ['button-open-in-new']);
    });

    it('CityEvent keeps reminder/readNews/export actions fixed in the footer', () => {
        const renderer = render(<MapItemDetails {...baseProps} item={EVENT}/>);
        expectFixedSections(renderer, ['button-bell', 'button-newspaper', 'button-map']);
    });

    it('PowerOutage keeps reminder and visitSource actions fixed in the footer', () => {
        const renderer = render(<MapItemDetails {...baseProps} item={OUTAGE}/>);
        const {scrolls} = expectFixedSections(renderer, ['button-lightning-bolt']);
        expect(buttonsInside(scrolls[0])).toContain('button-bell');
    });

    it('forwards summaryAreaHeight to the summary band of every variant', () => {
        for (const item of [ECOPUNTO, ZONE, OUTAGE, EVENT]) {
            const renderer = render(<MapItemDetails {...baseProps} item={item} summaryAreaHeight={200}/>);
            const {scrolls} = layoutParts(renderer);
            expect(StyleSheet.flatten(scrolls[0].props.style).height).toBe(200);
        }
    });

    it('TruckZone updates the schedule days when pickups change for the selected type', () => {
        const zone = {
            ...ZONE,
            pickups: [{type: 'SECO', schedule: [0]}],
        } as any;
        const renderer = render(<MapItemDetails {...baseProps} item={zone}/>);
        const viewer = () => renderer.root.findAllByProps({testID: 'week-viewer'})[0];
        expect(viewer().props.selected).toEqual([0]);
        const nextZone = {
            ...zone,
            pickups: [{type: 'SECO', schedule: [1, 2]}],
        } as any;
        act(() => {
            renderer.update(<MapItemDetails {...baseProps} item={nextZone}/>);
            jest.runOnlyPendingTimers();
        });
        expect(viewer().props.selected).toEqual([1, 2]);
    });

    it('invokes onBack after commit when the item becomes absent, not during render', () => {
        const onBack = jest.fn();
        const renderer = render(<MapItemDetails {...baseProps} onBack={onBack} item={ECOPUNTO}/>);
        act(() => {
            renderer.update(<MapItemDetails {...baseProps} onBack={onBack} item={undefined}/>);
        });
        expect(onBack).not.toHaveBeenCalled();
        act(() => {
            jest.advanceTimersByTime(0);
        });
        expect(onBack).toHaveBeenCalledTimes(1);
    });
});

describe('map export button', () => {
    const baseProps = {calendarPermission: true, onBack: jest.fn()};
    const REAL_PLATFORM_OS = Platform.OS;

    const MULTI_EVENT = {
        ...EVENT,
        locations: [JSON.stringify(POINT), JSON.stringify([-60.8, -31.7])],
    } as any;
    const NO_LOCATION_EVENT = {...EVENT, locations: []} as any;

    function stubPlatformOS(os: string) {
        Object.defineProperty(Platform, 'OS', {configurable: true, get: () => os});
    }

    afterEach(() => {
        stubPlatformOS(REAL_PLATFORM_OS);
    });

    function footerButtons(renderer: TestRenderer.ReactTestRenderer) {
        const {footer} = layoutParts(renderer);
        return buttonsInside(footer);
    }

    it.each(['web', 'android', 'ios'])('shows the export button for an EcoPunto on %s', (os) => {
        stubPlatformOS(os);
        const renderer = render(<MapItemDetails {...baseProps} item={ECOPUNTO}/>);
        expect(footerButtons(renderer)).toContain('button-map');
    });

    it.each(['web', 'android', 'ios'])('shows the export button for a single-location event on %s', (os) => {
        stubPlatformOS(os);
        const renderer = render(<MapItemDetails {...baseProps} item={EVENT}/>);
        expect(footerButtons(renderer)).toContain('button-map');
    });

    it.each(['web', 'android', 'ios'])('hides the export button for a multi-location event on %s', (os) => {
        stubPlatformOS(os);
        const renderer = render(<MapItemDetails {...baseProps} item={MULTI_EVENT}/>);
        expect(footerButtons(renderer)).not.toContain('button-map');
    });

    it.each(['web', 'android', 'ios'])('hides the export button for an event without locations on %s', (os) => {
        stubPlatformOS(os);
        const renderer = render(<MapItemDetails {...baseProps} item={NO_LOCATION_EVENT}/>);
        expect(footerButtons(renderer)).not.toContain('button-map');
    });

    it('opens the universal search URL on web', async () => {
        stubPlatformOS('web');
        const renderer = render(<MapItemDetails {...baseProps} item={EVENT}/>);
        const button = renderer.root.findByProps({testID: 'button-map'});
        await act(async () => {
            await button.props.onPress?.();
        });
        expect(Linking.openURL).toHaveBeenCalledTimes(1);
        expect(Linking.openURL).toHaveBeenCalledWith(
            `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('-31.6,-60.7')}`,
        );
    });

    it('opens a geo intent with the title label on Android', async () => {
        stubPlatformOS('android');
        const renderer = render(<MapItemDetails {...baseProps} item={EVENT}/>);
        const button = renderer.root.findByProps({testID: 'button-map'});
        await act(async () => {
            await button.props.onPress?.();
        });
        expect(Linking.openURL).toHaveBeenCalledTimes(1);
        expect(Linking.openURL).toHaveBeenCalledWith(
            `geo:0,0?q=${encodeURIComponent('-31.6,-60.7(Event A)')}`,
        );
    });

    it('falls back to the universal URL when the geo intent fails on Android', async () => {
        stubPlatformOS('android');
        jest.mocked(Linking.openURL)
            .mockRejectedValueOnce(new Error('no handler'))
            .mockResolvedValue(true);
        const renderer = render(<MapItemDetails {...baseProps} item={ECOPUNTO}/>);
        const button = renderer.root.findByProps({testID: 'button-map'});
        await act(async () => {
            await button.props.onPress?.();
        });
        await act(async () => {
            await Promise.resolve();
        });
        expect(Linking.openURL).toHaveBeenCalledTimes(2);
        expect(Linking.openURL).toHaveBeenNthCalledWith(2,
            `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('-31.6,-60.7')}`,
        );
    });
});

describe('reminder state resets when the item changes', () => {
    const baseProps = {calendarPermission: true, onBack: jest.fn()};
    const requestPermission = jest.fn(() => Promise.resolve(true));

    const withContext = (item: any) => (
        <AppGlobalContext.Provider value={{requestPermission} as any}>
            <MapItemDetails {...baseProps} item={item}/>
        </AppGlobalContext.Provider>
    );

    async function press(renderer: TestRenderer.ReactTestRenderer, testID: string) {
        const button = renderer.root.findByProps({testID});
        await act(async () => {
            await button.props.onPress?.();
        });
    }

    async function confirmOverlay(renderer: TestRenderer.ReactTestRenderer) {
        const overlay = renderer.root.findByProps({testID: 'reminder-overlay'});
        const confirm = overlay.findAllByProps({testID: 'button-undefined'})
            .find(b => b.props.mode === 'contained')!;
        await act(async () => {
            await confirm.props.onPress?.();
        });
    }

    const alert = (renderer: TestRenderer.ReactTestRenderer) =>
        renderer.root.findByProps({testID: 'information-alert'});

    const REAL_PLATFORM_OS = Platform.OS;

    function stubPlatformOS(os: string) {
        Object.defineProperty(Platform, 'OS', {configurable: true, get: () => os});
    }

    afterEach(() => {
        stubPlatformOS(REAL_PLATFORM_OS);
    });

    async function createReminder(renderer: TestRenderer.ReactTestRenderer) {
        await press(renderer, 'button-bell');
        expect(renderer.root.findByProps({testID: 'reminder-overlay'}).props.visible).toBe(true);
        await confirmOverlay(renderer);
    }

    it.each([
        ['CityEvent', EVENT],
        ['PowerOutage', OUTAGE],
    ])('%s opens the confirm overlay on the first tap when permission is granted', async (_name, item) => {
        requestPermission.mockResolvedValue(true);
        const renderer = render(withContext(item));
        await press(renderer, 'button-bell');
        expect(requestPermission).toHaveBeenCalledTimes(1);
        expect(renderer.root.findByProps({testID: 'reminder-overlay'}).props.visible).toBe(true);
    });

    it.each([
        ['CityEvent', EVENT, 'map.cityEvent.reminderFailed'],
        ['PowerOutage', OUTAGE, 'map.powerOutage.reminderFailedPermissions'],
    ])('%s shows an error and creates no reminder when permission is denied', async (_name, item, failKey) => {
        requestPermission.mockResolvedValue(false);
        const renderer = render(withContext(item));
        await press(renderer, 'button-bell');
        expect(requestPermission).toHaveBeenCalledTimes(1);
        expect(renderer.root.findByProps({testID: 'reminder-overlay'}).props.visible).toBe(false);
        expect(createCalendarEvent).not.toHaveBeenCalled();
        expect(alert(renderer).props.visible).toBe(true);
        expect(alert(renderer).props.type).toBe('ERROR');
        expect(alert(renderer).props.message).toBe(failKey);
        expect(alert(renderer).props.actionText).toBeUndefined();
    });

    it.each([
        ['CityEvent', EVENT, 'map.cityEvent.reminderFailed'],
        ['PowerOutage', OUTAGE, 'map.powerOutage.reminderFailed'],
    ])('%s shows a generic error when the permission request rejects', async (_name, item, failKey) => {
        requestPermission.mockRejectedValue(new Error('permission crash'));
        const renderer = render(withContext(item));
        await press(renderer, 'button-bell');
        expect(requestPermission).toHaveBeenCalledTimes(1);
        expect(renderer.root.findByProps({testID: 'reminder-overlay'}).props.visible).toBe(false);
        expect(createCalendarEvent).not.toHaveBeenCalled();
        const snack = alert(renderer);
        expect(snack.props.visible).toBe(true);
        expect(snack.props.type).toBe('ERROR');
        expect(snack.props.message).toBe(failKey);
        expect(snack.props.actionText).toBeUndefined();
    });

    it('CityEvent does not reuse the previous item reminder after switching items', async () => {
        requestPermission.mockResolvedValue(true);
        (createCalendarEvent as jest.Mock).mockResolvedValue('cal-event-A');
        const renderer = render(withContext(EVENT));
        await createReminder(renderer);
        expect(createCalendarEvent).toHaveBeenCalledWith(expect.objectContaining({title: EVENT.title}));
        expect(alert(renderer).props.actionText).toBeDefined();

        requestPermission.mockClear();
        act(() => {
            renderer.update(withContext({...EVENT, $id: 'event-2', title: 'Event B'}));
        });
        expect(alert(renderer).props.actionText).toBeUndefined();
        await press(renderer, 'button-bell');
        expect(openCalendarEvent).not.toHaveBeenCalled();
        expect(requestPermission).toHaveBeenCalledTimes(1);
        expect(renderer.root.findByProps({testID: 'reminder-overlay'}).props.visible).toBe(true);
    });

    it('CityEvent reminder notes include the summary, addresses and news link', async () => {
        requestPermission.mockResolvedValue(true);
        (createCalendarEvent as jest.Mock).mockResolvedValue('cal-event-notes');
        const item = {...EVENT, addresses: ['Calle 1', 'Calle 2']};
        const tSpy = jest.spyOn(i18n, 't');
        const renderer = render(withContext(item));
        await createReminder(renderer);
        const tCalls = tSpy.mock.calls;
        tSpy.mockRestore();
        const notes = (createCalendarEvent as jest.Mock).mock.calls[0][0].notes;
        expect(notes).toContain('map.cityEvent.notes');
        expect(tCalls).toContainEqual(['map.cityEvent.notes', {title: EVENT.title, summary: EVENT.summary}]);
        expect(notes).toContain('map.cityEvent.addresses');
        expect(notes).toContain('Calle 1\nCalle 2');
        expect(notes).toContain('map.cityEvent.newsDisclaimer');
        expect(notes).toContain(EVENT.cityNew.link);
    });

    it('CityEvent reminder notes omit empty addresses and link sections', async () => {
        requestPermission.mockResolvedValue(true);
        (createCalendarEvent as jest.Mock).mockResolvedValue('cal-event-notes-empty');
        const item = {...EVENT, addresses: [], cityNew: {...EVENT.cityNew, link: ''}};
        const renderer = render(withContext(item));
        await createReminder(renderer);
        const notes = (createCalendarEvent as jest.Mock).mock.calls[0][0].notes;
        expect(notes).not.toContain('map.cityEvent.addresses');
        expect(notes).not.toContain('map.cityEvent.newsDisclaimer');
        expect(notes).not.toContain('undefined');
    });

    it('PowerOutage reminder notes include the reason and affected streets', async () => {
        requestPermission.mockResolvedValue(true);
        (createCalendarEvent as jest.Mock).mockResolvedValue('cal-outage-notes');
        const item = {...OUTAGE, addresses: ['Calle 3', 'Calle 4']};
        const tSpy = jest.spyOn(i18n, 't');
        const renderer = render(withContext(item));
        await createReminder(renderer);
        const tCalls = tSpy.mock.calls;
        tSpy.mockRestore();
        const notes = (createCalendarEvent as jest.Mock).mock.calls[0][0].notes;
        expect(notes).toContain('map.powerOutage.notesWithReason');
        expect(tCalls).toContainEqual(['map.powerOutage.notesWithReason', {reason: OUTAGE.reason}]);
        expect(notes).toContain('map.powerOutage.affectedStreets');
        expect(notes).toContain('Calle 3\nCalle 4');
    });

    it('PowerOutage reminder notes omit the streets section when empty', async () => {
        requestPermission.mockResolvedValue(true);
        (createCalendarEvent as jest.Mock).mockResolvedValue('cal-outage-notes-empty');
        const item = {...OUTAGE, addresses: [], reason: undefined};
        const renderer = render(withContext(item));
        await createReminder(renderer);
        const notes = (createCalendarEvent as jest.Mock).mock.calls[0][0].notes;
        expect(notes).toBe('map.powerOutage.notes');
        expect(notes).not.toContain('undefined');
    });

    it.each([
        ['CityEvent', EVENT],
        ['PowerOutage', OUTAGE],
    ])('%s opens the created calendar event from the success alert action', async (_name, item) => {
        requestPermission.mockResolvedValue(true);
        (createCalendarEvent as jest.Mock).mockResolvedValue('cal-created-42');
        const renderer = render(withContext(item));
        await createReminder(renderer);
        const action = alert(renderer).props.onActionPress;
        expect(action).toBeDefined();
        await act(async () => {
            await action();
        });
        expect(openCalendarEvent).toHaveBeenCalledWith('cal-created-42');
    });

    it.each([
        ['CityEvent', EVENT, 'map.cityEvent.alerts'],
        ['PowerOutage', OUTAGE, 'map.powerOutage.alerts'],
    ])('%s hides reminder hour selection on web and sends empty reminderHours', async (_name, item, alertsTitle) => {
        stubPlatformOS('web');
        requestPermission.mockResolvedValue(true);
        (createCalendarEvent as jest.Mock).mockResolvedValue('cal-web');
        const renderer = render(withContext(item));
        await press(renderer, 'button-bell');
        const overlay = renderer.root.findByProps({testID: 'reminder-overlay'});
        expect(overlay.props.visible).toBe(true);
        expect(overlay.findAllByProps({title: alertsTitle})).toHaveLength(0);
        expect(overlay.findAll(n => n.type === (View as any) && n.props.testID === 'custom-chip')).toHaveLength(0);
        await confirmOverlay(renderer);
        expect(createCalendarEvent).toHaveBeenCalledWith(expect.objectContaining({reminderHours: []}));
    });

    it.each([
        ['CityEvent', EVENT, 'map.cityEvent.alerts'],
        ['PowerOutage', OUTAGE, 'map.powerOutage.alerts'],
    ])('%s keeps reminder hour selection on native and sends the chosen hours', async (_name, item, alertsTitle) => {
        requestPermission.mockResolvedValue(true);
        (createCalendarEvent as jest.Mock).mockResolvedValue('cal-native');
        const renderer = render(withContext(item));
        await press(renderer, 'button-bell');
        const overlay = renderer.root.findByProps({testID: 'reminder-overlay'});
        expect(overlay.props.visible).toBe(true);
        expect(overlay.findAllByProps({title: alertsTitle}).length).toBeGreaterThan(0);
        expect(overlay.findAll(n => n.type === (View as any) && n.props.testID === 'custom-chip')).toHaveLength(4);
        await confirmOverlay(renderer);
        expect(createCalendarEvent).toHaveBeenCalledWith(expect.objectContaining({reminderHours: [1, 3]}));
    });

    it('PowerOutage does not reuse the previous item reminder after switching items', async () => {
        requestPermission.mockResolvedValue(true);
        (createCalendarEvent as jest.Mock).mockResolvedValue('cal-outage-A');
        const renderer = render(withContext(OUTAGE));
        await createReminder(renderer);
        expect(createCalendarEvent).toHaveBeenCalledWith(expect.objectContaining({title: OUTAGE.name}));
        expect(alert(renderer).props.actionText).toBeDefined();

        requestPermission.mockClear();
        act(() => {
            renderer.update(withContext({...OUTAGE, $id: 'outage-2', name: 'Outage B'}));
        });
        expect(alert(renderer).props.actionText).toBeUndefined();
        await press(renderer, 'button-bell');
        expect(openCalendarEvent).not.toHaveBeenCalled();
        expect(requestPermission).toHaveBeenCalledTimes(1);
        expect(renderer.root.findByProps({testID: 'reminder-overlay'}).props.visible).toBe(true);
    });

    it.each([
        ['CityEvent', EVENT, 'map.cityEvent.reminderNotFound'],
        ['PowerOutage', OUTAGE, 'map.powerOutage.reminderNotFound'],
    ])('%s recovers with a warning when the saved reminder cannot be opened from the bell', async (_name, item, notFoundKey) => {
        requestPermission.mockResolvedValue(true);
        (createCalendarEvent as jest.Mock).mockResolvedValue('cal-stale');
        const renderer = render(withContext(item));
        await createReminder(renderer);
        expect(alert(renderer).props.actionText).toBeDefined();

        (openCalendarEvent as jest.Mock).mockRejectedValue(new Error('gone'));
        await press(renderer, 'button-bell');
        const snack = alert(renderer);
        expect(snack.props.type).toBe('WARNING');
        expect(snack.props.message).toBe(notFoundKey);
        expect(snack.props.actionText).toBeUndefined();
        expect(renderer.root.findByProps({testID: 'reminder-overlay'}).props.visible).toBe(true);

        (createCalendarEvent as jest.Mock).mockResolvedValue('cal-fresh');
        await confirmOverlay(renderer);
        expect(createCalendarEvent).toHaveBeenCalledTimes(2);
        expect((openCalendarEvent as jest.Mock).mock.calls.filter(([id]) => id === 'cal-stale')).toHaveLength(1);
    });

    it.each([
        ['CityEvent', EVENT, 'map.cityEvent.reminderNotFound'],
        ['PowerOutage', OUTAGE, 'map.powerOutage.reminderNotFound'],
    ])('%s recovers with a warning when opening the saved reminder from the alert fails', async (_name, item, notFoundKey) => {
        requestPermission.mockResolvedValue(true);
        (createCalendarEvent as jest.Mock).mockResolvedValue('cal-stale');
        const renderer = render(withContext(item));
        await createReminder(renderer);

        (openCalendarEvent as jest.Mock).mockRejectedValue(new Error('gone'));
        await act(async () => {
            await alert(renderer).props.onActionPress?.();
        });
        const snack = alert(renderer);
        expect(snack.props.type).toBe('WARNING');
        expect(snack.props.message).toBe(notFoundKey);
        expect(snack.props.actionText).toBeUndefined();
        expect(renderer.root.findByProps({testID: 'reminder-overlay'}).props.visible).toBe(true);
    });

    it.each([
        ['CityEvent', EVENT, 'map.cityEvent.reminderFailed'],
        ['PowerOutage', OUTAGE, 'map.powerOutage.reminderFailed'],
    ])('%s shows an error and no overlay when creating the reminder fails', async (_name, item, failKey) => {
        requestPermission.mockResolvedValue(true);
        (createCalendarEvent as jest.Mock).mockRejectedValue(new Error('boom'));
        const renderer = render(withContext(item));
        await press(renderer, 'button-bell');
        await confirmOverlay(renderer);
        expect(renderer.root.findByProps({testID: 'reminder-overlay'}).props.visible).toBe(false);
        const snack = alert(renderer);
        expect(snack.props.visible).toBe(true);
        expect(snack.props.type).toBe('ERROR');
        expect(snack.props.message).toBe(failKey);
        expect(snack.props.actionText).toBeUndefined();
    });
});
