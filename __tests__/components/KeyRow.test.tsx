import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import KeyRow from '@/components/shared/KeyRow';

jest.mock('react-native-paper', () => ({
    Icon: () => null,
}));

jest.mock('@/utils/react', () => ({
    size: {NORMAL: 20, FULL: '100%', CUSTOM: (n: number) => n},
    spacing: {SMALL: 4, SMALL_EXTRA: 2, NORMAL: 8, LONG: 16, CUSTOM: (n: number) => n},
}));

jest.mock('@/components/shared/CustomText', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(
            jest.requireActual('react-native').Text,
            {testID: 'custom-text', bold: props.bold},
            props.children,
        );
    },
}));

jest.mock('@/components/shared/HorizontalView', () => ({
    __esModule: true,
    default: (props: any) => {
        const React = require('react');
        return React.createElement(jest.requireActual('react-native').View, props, props.children);
    },
}));

const mounted: TestRenderer.ReactTestRenderer[] = [];

function renderRow(titleBold?: boolean) {
    let renderer!: TestRenderer.ReactTestRenderer;
    act(() => {
        renderer = TestRenderer.create(
            <KeyRow title={'Title'} titleBold={titleBold}>{'Value'}</KeyRow>,
        );
    });
    mounted.push(renderer);
    return renderer;
}

beforeEach(() => {
    jest.resetAllMocks();
});

afterEach(() => {
    for (const renderer of mounted.splice(0)) {
        act(() => renderer.unmount());
    }
});

function titleNode(renderer: TestRenderer.ReactTestRenderer) {
    return renderer.root
        .findAllByProps({testID: 'custom-text'})
        .find(node => node.props.children === 'Title')!;
}

describe('KeyRow titleBold default', () => {
    it('renders the title not bold when titleBold is false', () => {
        expect(titleNode(renderRow(false)).props.bold).toBe(false);
    });

    it('renders the title bold when titleBold is true', () => {
        expect(titleNode(renderRow(true)).props.bold).toBe(true);
    });

    it('renders the title bold when titleBold is omitted', () => {
        expect(titleNode(renderRow()).props.bold).toBe(true);
    });
});
