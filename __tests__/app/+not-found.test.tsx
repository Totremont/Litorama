import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import NotFound from '@/app/+not-found';

jest.mock('expo-router', () => {
    const registry = {replace: jest.fn()};
    return {
        __registry: registry,
        useRouter: () => ({replace: registry.replace}),
    };
});

jest.mock('@/components/errors/AppErrorView', () => {
    const registry = {props: undefined as any};
    return {
        __esModule: true,
        __registry: registry,
        default: (props: any) => {
            registry.props = props;
            return null;
        },
    };
});

jest.mock('@/i18n', () => ({
    __esModule: true,
    default: {t: (key: string) => key},
}));

const routerReg = (jest.requireMock('expo-router') as any).__registry;
const viewReg = (jest.requireMock('@/components/errors/AppErrorView') as any).__registry;

beforeEach(() => {
    jest.resetAllMocks();
    viewReg.props = undefined;
});

describe('app/+not-found', () => {
    it('renders the app error view with the not found texts', () => {
        act(() => {
            TestRenderer.create(<NotFound/>);
        });
        expect(viewReg.props).toMatchObject({
            title: 'app.notFound.title',
            message: 'app.notFound.message',
            buttonText: 'app.notFound.goHome',
        });
    });

    it('replaces the invalid URL with the entry route', () => {
        act(() => {
            TestRenderer.create(<NotFound/>);
        });
        act(() => {
            viewReg.props.onButtonPress();
        });
        expect(routerReg.replace).toHaveBeenCalledWith('/');
    });
});
