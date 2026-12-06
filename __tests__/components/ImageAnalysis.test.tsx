import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import ImageAnalysis, {scalePredictions} from '@/components/assistant/ImageAnalysis';
import type {Prediction, UserPhoto} from '@/utils/types/database';

jest.mock('react-native-paper', () => {
    const React = require('react');
    const {Pressable, View} = jest.requireActual('react-native');
    return {
        useTheme: () => ({colors: new Proxy({}, {get: () => '#000000'})}),
        TouchableRipple: (props: any) => React.createElement(
            Pressable,
            {testID: 'bounding-box', style: props.style, onPress: props.onPress},
            props.children,
        ),
        Avatar: {Icon: () => null},
        IconButton: (props: any) => React.createElement(
            Pressable,
            {testID: `icon-${props.icon}`, accessibilityLabel: props.accessibilityLabel, onPress: props.onPress, style: props.style},
        ),
        Portal: ({children}: any) => children ?? null,
        Modal: (props: any) => React.createElement(
            View,
            {testID: 'fullscreen-modal', visible: props.visible, style: props.style},
            props.visible ? props.children : null,
        ),
    };
});

jest.mock('expo-image', () => {
    const React = require('react');
    const {View} = jest.requireActual('react-native');
    return {Image: (props: any) => React.createElement(View, {testID: 'expo-image', ...props})};
});

jest.mock('@/i18n', () => ({
    __esModule: true,
    default: {t: (key: string) => key},
}));

jest.mock('@/utils/react', () => ({
    borderRadius: {SMALL: 4, NORMAL: 8, BIG: 16, FULL: 999},
    borderWidth: {SMALL: 1, NORMAL: 2},
    customColors: new Proxy({withOpacity: () => 'rgba(0,0,0,0.5)'} as any, {get: (t: any, k: string | symbol) => t[k] ?? '#000000'}),
    iconSize: {SMALL: 16},
    size: {FULL: '100%', BIG: 40, NORMAL: 16, CUSTOM: (n: number) => n},
    spacing: {SMALL: 4, SMALL_EXTRA: 2, NORMAL: 8, LONG: 16, CUSTOM: (n: number) => n},
    useExtendedTheme: () => ({colors: new Proxy({}, {get: () => '#000000'})}),
}));

jest.mock('@/utils/resources', () => ({
    getImage: jest.fn(() => 'photo-asset'),
    getScreenHeight: () => 800,
}));

jest.mock('@/services/assistant-service', () => ({
    getColorForPrediction: () => ({color: '#111111', onColor: '#ffffff'}),
    isValidBoundingBox: (box: any) => !!box
        && typeof box.centerX === 'number'
        && typeof box.centerY === 'number'
        && typeof box.width === 'number'
        && typeof box.height === 'number',
}));

jest.mock('@/components/shared/RemoteImage', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').View, {testID: 'remote-image', ...props});
    },
}));

jest.mock('@/components/shared/CustomText', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/HorizontalView', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').View, props, props.children);
    },
}));

const IMAGE: UserPhoto = {
    $id: 'photo-1',
    fileSource: {uri: 'file://photo.jpg'},
    width: 200,
    height: 100,
} as unknown as UserPhoto;

const PREDICTION: Prediction = {
    $id: 'pred-1',
    product: {$id: 'prod-1', name: 'Botella'},
    boxes: [null, {centerX: 100, centerY: 50, width: 50, height: 20}] as any,
} as unknown as Prediction;

function fireLayout(node: TestRenderer.ReactTestInstance, width: number, height: number) {
    act(() => {
        node.props.onLayout({nativeEvent: {layout: {width, height}}});
    });
}

function boxPosition(node: TestRenderer.ReactTestInstance) {
    const styles = Array.isArray(node.props.style) ? node.props.style : [node.props.style];
    const position = styles.find((s: any) => s?.position === 'absolute');
    return {left: position.left, top: position.top};
}

describe('ImageAnalysis fullscreen toggle', () => {
    it('does not render the fullscreen toggle without an image source', () => {
        let renderer!: TestRenderer.ReactTestRenderer;
        act(() => {
            renderer = TestRenderer.create(
                <ImageAnalysis
                    onClickPrediction={jest.fn()}
                    maximized={false}
                    onMaximizedChange={jest.fn()}
                />,
            );
        });

        expect(renderer.root.findAllByProps({testID: 'icon-fullscreen'})).toHaveLength(0);
        expect(renderer.root.findAllByProps({testID: 'fullscreen-modal'})[0].props.visible).toBe(false);
    });

    it('toggles maximized through the callback and swaps the icon and label', () => {
        const onMaximizedChange = jest.fn();
        let renderer!: TestRenderer.ReactTestRenderer;
        const element = (maximized: boolean) => (
            <ImageAnalysis
                image={IMAGE}
                predictions={[PREDICTION]}
                onClickPrediction={jest.fn()}
                maximized={maximized}
                onMaximizedChange={onMaximizedChange}
            />
        );
        act(() => {
            renderer = TestRenderer.create(element(false));
        });

        const expand = renderer.root.findByProps({testID: 'icon-fullscreen'});
        expect(expand.props.accessibilityLabel).toBe('assistant.home.expandImage');
        act(() => {
            expand.props.onPress();
        });
        expect(onMaximizedChange).toHaveBeenCalledWith(true);

        act(() => {
            renderer.update(element(true));
        });
        const collapse = renderer.root.findAllByProps({testID: 'icon-fullscreen-exit'});
        expect(collapse.length).toBeGreaterThan(0);
        expect(collapse[0].props.accessibilityLabel).toBe('assistant.home.collapseImage');
        expect(renderer.root.findByProps({testID: 'fullscreen-modal'}).props.visible).toBe(true);
    });
});

describe('ImageAnalysis maximized modal', () => {
    function renderMaximized(predictions = [PREDICTION]) {
        const onClickPrediction = jest.fn();
        const onMaximizedChange = jest.fn();
        let renderer!: TestRenderer.ReactTestRenderer;
        act(() => {
            renderer = TestRenderer.create(
                <ImageAnalysis
                    image={IMAGE}
                    predictions={predictions}
                    onClickPrediction={onClickPrediction}
                    maximized={true}
                    onMaximizedChange={onMaximizedChange}
                />,
            );
        });
        return {renderer, onClickPrediction, onMaximizedChange};
    }

    it('does not zero out the modal safe-area margins and keeps the button below the inset', () => {
        const {renderer} = renderMaximized();
        const modal = renderer.root.findByProps({testID: 'fullscreen-modal'});
        expect(modal.props.visible).toBe(true);
        expect(modal.props.style).toBeUndefined();

        const collapse = modal.findAllByProps({testID: 'icon-fullscreen-exit'})
            .filter(node => typeof node.type === 'function')[0];
        const styles = Array.isArray(collapse.props.style)
            ? collapse.props.style : [collapse.props.style];
        expect(styles.find((s: any) => s?.position === 'absolute')?.top).toBe(4);
    });

    it('renders the full-size contain image and dismisses via the button', () => {
        const {renderer, onMaximizedChange} = renderMaximized();
        const modal = renderer.root.findByProps({testID: 'fullscreen-modal'});
        const image = modal.findAllByProps({testID: 'remote-image'})
            .find(node => node.props.contentFit === 'contain')!;
        expect(image.props.contentFit).toBe('contain');

        const collapse = modal.findAllByProps({testID: 'icon-fullscreen-exit'})[0];
        act(() => {
            collapse.props.onPress();
        });
        expect(onMaximizedChange).toHaveBeenCalledWith(false);
    });

    it('scales boxes in contain mode with the measured modal size and closes before notifying', () => {
        const {renderer, onClickPrediction, onMaximizedChange} = renderMaximized();
        const modal = renderer.root.findByProps({testID: 'fullscreen-modal'});
        const layoutHost = modal.findAll(node => typeof node.props.onLayout === 'function'
            && node.props.style?.flex === 1)[0];
        fireLayout(layoutHost, 400, 300);

        const boxes = modal.findAllByProps({testID: 'bounding-box'});
        expect(boxes.length).toBeGreaterThan(0);
        expect(boxPosition(boxes[0])).toEqual({left: 150, top: 112});

        act(() => {
            boxes[0].props.onPress();
        });
        expect(onMaximizedChange).toHaveBeenCalledWith(false);
        expect(onClickPrediction).toHaveBeenCalledWith(PREDICTION, 1);
        expect(onMaximizedChange.mock.invocationCallOrder[0])
            .toBeLessThan(onClickPrediction.mock.invocationCallOrder[0]);
    });
});

describe('ImageAnalysis inline cover mode', () => {
    it('scales boxes in cover mode against the measured image width', () => {
        let renderer!: TestRenderer.ReactTestRenderer;
        act(() => {
            renderer = TestRenderer.create(
                <ImageAnalysis
                    image={IMAGE}
                    predictions={[PREDICTION]}
                    onClickPrediction={jest.fn()}
                    maximized={false}
                    onMaximizedChange={jest.fn()}
                />,
            );
        });

        const inlineImage = renderer.root.findAllByProps({testID: 'remote-image'})
            .find(node => node.props.contentFit !== 'contain')!;
        fireLayout(inlineImage, 400, 0);

        const boxes = renderer.root.findAllByProps({testID: 'bounding-box'});
        expect(boxes.length).toBeGreaterThan(0);
        expect(boxPosition(boxes[0])).toEqual({left: 75, top: 182});
    });
});

describe('scalePredictions', () => {
    it('drops invalid boxes while keeping original box indexes', () => {
        const layout = scalePredictions(IMAGE, [PREDICTION], 400, 300, 'contain');
        expect(layout.offsetX).toBe(0);
        expect(layout.offsetY).toBe(32);
        expect(layout.predictions[0].boxes).toHaveLength(1);
        expect(layout.predictions[0].boxes[0].boxIndex).toBe(1);
        expect(layout.predictions[0].boxes[0].box).toEqual({
            centerX: 200, centerY: 100, width: 100, height: 40,
        });
    });
});
