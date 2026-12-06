import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {Image, Linking, Text} from 'react-native';
import {MAP_CREDIT_URLS, MapAttribution, MapCreditsOverlay} from '@/components/map/MapAttribution';
import {MapTileProvider} from '@/services/map-service';

jest.mock('react-native-paper', () => {
    const React = require('react');
    const {View} = jest.requireActual('react-native');
    const passthrough = (props: any) => React.createElement(View, props, props.children);
    return {Button: passthrough, Portal: passthrough};
});

jest.mock('@/components/shared/Overlay', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return props.visible
            ? React.createElement(jest.requireActual('react-native').View, {testID: 'overlay'}, props.children)
            : null;
    },
}));

jest.mock('@/components/shared/CustomText', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        const {Text} = jest.requireActual('react-native');
        return React.createElement(Text, {style: props.bold ? {fontWeight: 'bold'} : undefined}, props.children);
    },
}));

jest.mock('@/components/shared/CustomDivider', () => ({__esModule: true, default: () => null}));

jest.mock('@/utils/resources', () => ({getImage: jest.fn(() => 'logo-asset')}));

jest.mock('@/services/map-service', () => ({
    MapTileProvider: {MAPTILER: 'maptiler', OPENSTREETMAP: 'openstreetmap'},
}));

// Credit sentences keep the {name} placeholder that the component fills in
jest.mock('@/i18n', () => ({
    __esModule: true,
    default: {t: (key: string) => /\.(openStreetMap|mapTiler)$/.test(key) ? `${key} {name}.` : key},
}));

let openUrl: jest.SpyInstance;

beforeEach(() => {
    openUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
});

afterEach(() => {
    openUrl.mockRestore();
});

function render(element: Parameters<typeof TestRenderer.create>[0]) {
    let renderer!: TestRenderer.ReactTestRenderer;
    act(() => {
        renderer = TestRenderer.create(element);
    });
    return renderer;
}

const texts = (renderer: TestRenderer.ReactTestRenderer) =>
    renderer.root.findAllByType(Text as any).map(node => node.props.children);

const pressableWithLabel = (renderer: TestRenderer.ReactTestRenderer, label: string) =>
    renderer.root.findAll(node => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function')[0];

describe('MapAttribution', () => {
    it('renders nothing until the tile provider is known', () => {
        const renderer = render(<MapAttribution onPress={jest.fn()}/>);
        expect(renderer.toJSON()).toBeNull();
    });

    it('credits MapTiler and OpenStreetMap with the MapTiler logo linking to its site', () => {
        const onPress = jest.fn();
        const renderer = render(<MapAttribution provider={MapTileProvider.MAPTILER} onPress={onPress}/>);
        expect(texts(renderer)).toEqual(['© MapTiler © OpenStreetMap']);
        expect(renderer.root.findAllByType(Image as any)).toHaveLength(1);

        act(() => {
            pressableWithLabel(renderer, 'map.attribution.mapTilerLogo').props.onPress();
        });
        expect(openUrl).toHaveBeenCalledWith(MAP_CREDIT_URLS.MAPTILER_SITE);

        act(() => {
            pressableWithLabel(renderer, 'map.attribution.button').props.onPress();
        });
        expect(onPress).toHaveBeenCalledTimes(1);
    });

    it('credits only OpenStreetMap, without the logo, on the fallback', () => {
        const renderer = render(<MapAttribution provider={MapTileProvider.OPENSTREETMAP} onPress={jest.fn()}/>);
        expect(texts(renderer)).toEqual(['© OpenStreetMap']);
        expect(renderer.root.findAllByType(Image as any)).toHaveLength(0);
    });
});

describe('MapCreditsOverlay', () => {
    const linkButtons = (renderer: TestRenderer.ReactTestRenderer) =>
        renderer.root.findAll(node => node.props.icon === 'open-in-new' && typeof node.props.onPress === 'function')
            .filter((node, index, all) => all.findIndex(other => other.props.onPress === node.props.onPress) === index);

    it('shows the provider names in bold and closes from the Salir button', () => {
        const setVisible = jest.fn();
        const renderer = render(<MapCreditsOverlay visible={true} setVisible={setVisible} provider={MapTileProvider.MAPTILER}/>);
        const bold = renderer.root.findAllByType(Text as any)
            .filter(node => node.props.style?.fontWeight === 'bold')
            .map(node => node.props.children);
        expect(bold).toEqual(['OpenStreetMap', 'MapTiler']);
        expect(JSON.stringify(renderer.toJSON())).not.toContain('{name}');

        const close = renderer.root.findAll(node => node.props.children === 'map.attribution.close' && typeof node.props.onPress === 'function')[0];
        act(() => {
            close.props.onPress();
        });
        expect(setVisible).toHaveBeenCalledWith(false);
    });

    it('links to both credits while MapTiler is in use', () => {
        const renderer = render(<MapCreditsOverlay visible={true} setVisible={jest.fn()} provider={MapTileProvider.MAPTILER}/>);
        const buttons = linkButtons(renderer);
        expect(buttons).toHaveLength(2);
        act(() => {
            buttons.forEach(button => button.props.onPress());
        });
        expect(openUrl).toHaveBeenCalledWith(MAP_CREDIT_URLS.OPENSTREETMAP);
        expect(openUrl).toHaveBeenCalledWith(MAP_CREDIT_URLS.MAPTILER);
    });

    it('links only to OpenStreetMap on the fallback', () => {
        const renderer = render(<MapCreditsOverlay visible={true} setVisible={jest.fn()} provider={MapTileProvider.OPENSTREETMAP}/>);
        expect(linkButtons(renderer)).toHaveLength(1);
        expect(JSON.stringify(renderer.toJSON())).not.toContain('MapTiler');
    });
});
