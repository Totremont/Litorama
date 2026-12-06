import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import Index from '@/app/index';
import Login from '@/app/login';

jest.mock('@/app/login', () => {
    const React = require('react');
    const {View} = jest.requireActual('react-native');
    return {
        __esModule: true,
        default: () => React.createElement(View, {testID: 'login-screen'}),
    };
});

jest.mock('expo-router', () => {
    const React = require('react');
    const {View} = jest.requireActual('react-native');
    return {
        Redirect: () => React.createElement(View, {testID: 'redirect'}),
    };
});

describe('app/index', () => {
    it('re-exports the login screen component directly', () => {
        expect(Index).toBe(Login);
    });

    it('renders the login screen without a Redirect wrapper', () => {
        let renderer!: TestRenderer.ReactTestRenderer;
        act(() => {
            renderer = TestRenderer.create(<Index/>);
        });
        expect(
            renderer.root.findAllByProps({testID: 'login-screen'}).length,
        ).toBeGreaterThanOrEqual(1);
        expect(renderer.root.findAllByProps({testID: 'redirect'})).toHaveLength(0);
        act(() => renderer.unmount());
    });
});
