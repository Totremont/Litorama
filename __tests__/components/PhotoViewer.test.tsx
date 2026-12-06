import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import PhotoViewer from '@/components/assistant/PhotoViewer';
import {findUserPhotos} from '@/services/data-service';
import {getLoggedInUser} from '@/services/auth-service';

jest.mock('react-native-paper', () => {
    const React = require('react');
    const {View} = jest.requireActual('react-native');
    const passthrough = (props: any) => React.createElement(View, props, props.children);
    return {
        useTheme: () => ({colors: new Proxy({}, {get: () => '#000000'})}),
        Button: passthrough,
        Icon: passthrough,
        Portal: ({children}: any) => children ?? null,
        ProgressBar: passthrough,
    };
});

jest.mock('@shopify/flash-list', () => {
    const React = require('react');
    const {View} = require('react-native');
    const FlashList = React.forwardRef((props: any, ref: any) => {
        React.useImperativeHandle(ref, () => ({scrollToOffset: jest.fn()}), []);
        const footer = typeof props.ListFooterComponent === 'function'
            ? props.ListFooterComponent()
            : props.ListFooterComponent;
        return React.createElement(View, {testID: 'photo-list'},
            (props.data ?? []).map((item: any, index: number) =>
                React.createElement(React.Fragment, {key: index}, props.renderItem?.({item, index}))),
            footer);
    });
    FlashList.displayName = 'FlashList';
    return {FlashList};
});

jest.mock('@/utils/react', () => ({
    appWidth: {mobile: 400, tablet: 700},
    borderRadius: {NORMAL: 8, FULL: 999},
    fontFamily: {KANIT: 'Kanit'},
    iconSize: {NORMAL: 20},
    size: {FULL: '100%', CUSTOM: (n: number) => n},
    spacing: {SMALL: 4, SMALL_EXTRA: 2, NORMAL: 8, LONG: 16, CUSTOM: (n: number) => n},
}));

jest.mock('@/utils/appwrite', () => ({createDefaultPage: () => ({offset: 0, limit: 25})}));

jest.mock('@/utils/resources', () => ({
    actionByPlatform: (android: any) => android?.(),
    getIcon: jest.fn(() => 'icon-asset'),
}));

jest.mock('@/utils/useDesktopScrollControls', () => ({__esModule: true, default: () => false}));

jest.mock('@/services/data-service', () => ({findUserPhotos: jest.fn()}));
jest.mock('@/services/auth-service', () => ({getLoggedInUser: jest.fn()}));

jest.mock('@/i18n', () => ({
    __esModule: true,
    default: {t: (key: string, opts?: any) => (opts?.count != null ? `${key}:${opts.count}` : key)},
}));

jest.mock('@/components/assistant/PhotoItem', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(
            jest.requireActual('react-native').View,
            {testID: 'photo-item', onRemoved: props.onRemoved, itemId: props.item?.$id},
        );
    },
}));
jest.mock('@/components/shared/EmptyResult', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/RichHeader', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').View, null, props.children);
    },
}));
jest.mock('@/components/shared/CustomChip', () => ({
    CustomChip: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').View, null, props.children);
    },
    ColorMode: {PRIMARY: 'PRIMARY', SECONDARY: 'SECONDARY'},
}));
jest.mock('@/components/shared/CustomText', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').Text, null, props.children);
    },
}));
jest.mock('@/components/shared/InformationAlert', () => ({
    InformationAlert: () => null,
    InformationAlertType: {ERROR: 'ERROR', INFO: 'INFO'},
}));

function photos(n: number) {
    return Array.from({length: n}, (_, i) => ({$id: `photo-${i}`}) as any);
}

const mounted: TestRenderer.ReactTestRenderer[] = [];

async function flush() {
    for (let i = 0; i < 3; i++) {
        await act(async () => {
            await Promise.resolve();
        });
        act(() => {
            jest.runOnlyPendingTimers();
        });
    }
    await act(async () => {
        await Promise.resolve();
    });
}

async function renderViewer(refreshToggle = false) {
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
        renderer = TestRenderer.create(
            <PhotoViewer refreshToggle={refreshToggle} onFinishRefreshing={jest.fn()}/>,
        );
    });
    mounted.push(renderer);
    await flush();
    return renderer;
}

function textContents(renderer: TestRenderer.ReactTestRenderer) {
    const texts: string[] = [];
    const collect = (children: any) => {
        React.Children.forEach(children, (child: any) => {
            if (typeof child === 'string') {
                texts.push(child);
            }
        });
    };
    renderer.root.findAll(() => true).forEach(node => collect(node.props?.children));
    return texts;
}

beforeEach(() => {
    jest.useFakeTimers();
    jest.resetAllMocks();
    (getLoggedInUser as jest.Mock).mockResolvedValue({id: 'u1'});
});

afterEach(() => {
    for (const renderer of mounted.splice(0)) {
        act(() => renderer.unmount());
    }
    jest.useRealTimers();
});

describe('PhotoViewer end-of-list footer', () => {
    it('shows back-to-top once the loaded data crosses 10 items after refresh', async () => {
        (findUserPhotos as jest.Mock).mockResolvedValue(photos(9));
        const renderer = await renderViewer(false);
        expect(textContents(renderer)).toContain('home.photos.endOfList.title');
        expect(textContents(renderer)).not.toContain('home.photos.endOfList.backToTop');

        (findUserPhotos as jest.Mock).mockResolvedValue(photos(11));
        await act(async () => {
            renderer.update(
                <PhotoViewer refreshToggle={true} onFinishRefreshing={jest.fn()}/>,
            );
        });
        await flush();
        expect(textContents(renderer)).toContain('home.photos.endOfList.title');
        expect(textContents(renderer)).toContain('home.photos.endOfList.backToTop');
    });

    it('hides back-to-top when a photo removal drops the settled data to 10 items', async () => {
        (findUserPhotos as jest.Mock).mockResolvedValue(photos(11));
        const renderer = await renderViewer(false);
        expect(textContents(renderer)).toContain('home.photos.endOfList.title');
        expect(textContents(renderer)).toContain('home.photos.endOfList.backToTop');
        expect(findUserPhotos as jest.Mock).toHaveBeenCalledTimes(1);

        const item = renderer.root.findAllByProps({testID: 'photo-item'}).at(-1)!;
        act(() => {
            item.props.onRemoved(item.props.itemId);
        });
        expect(textContents(renderer)).toContain('home.photos.endOfList.title');
        expect(textContents(renderer)).not.toContain('home.photos.endOfList.backToTop');
        expect(findUserPhotos as jest.Mock).toHaveBeenCalledTimes(1);
    });
});
