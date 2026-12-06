import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {BackHandler, Platform, ScrollView, StyleSheet, Text, View} from 'react-native';
import Assistant, {PredictionDetailsSheet} from '@/app/(tabs)/assistant';
import EcoBanner from '@/components/assistant/EcoBanner';
import {AppGlobalContext, spacing} from '@/utils/react';
import * as Reanimated from 'react-native-reanimated';
import * as GestureHandler from 'react-native-gesture-handler';
import {functions} from '@/appwrite-client';
import {findPhotoFileSource, findProducts, findUserData, findUserPhoto} from '@/services/data-service';
import {getLoggedInUser} from '@/services/auth-service';
import {convertImageFile, launchCamera, launchFilePicker} from '@/services/assistant-media-service';
import {Recyclable, RecyclableType, TemporalImage} from '@/utils/types/shared-types';
import type {UserPhoto} from '@/utils/types/database';

const mockEcoBanner = {props: null as any};
const mockImageAnalysis = {props: null as any};
const mockPhotoViewer = {props: null as any};
const mockAlert = {props: null as any};

jest.mock('react-native-paper', () => {
    const React = require('react');
    const {View, Pressable, Text} = jest.requireActual('react-native');
    const passthrough = (props: any) => React.createElement(View, props, props.children);
    const Button = (props: any) => React.createElement(
        Pressable,
        {testID: `button-${props.icon}`, onPress: props.disabled ? undefined : props.onPress},
        typeof props.children === 'string' ? React.createElement(Text, null, props.children) : props.children,
    );
    Button.displayName = 'Button';
    const IconButton = (props: any) => React.createElement(
        Pressable,
        {testID: `iconbutton-${props.icon}`, onPress: props.disabled ? undefined : props.onPress},
    );
    IconButton.displayName = 'IconButton';
    const Modal = (props: any) => (props.visible ? React.createElement(View, {testID: 'paper-modal'}) : null);
    Modal.displayName = 'Modal';
    return {
        useTheme: () => ({dark: false, colors: new Proxy({}, {get: () => '#000000'})}),
        ActivityIndicator: passthrough,
        Button,
        Divider: passthrough,
        Icon: passthrough,
        IconButton,
        Modal,
        Portal: ({children}: any) => children ?? null,
        Surface: passthrough,
        TouchableRipple: passthrough,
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
                const b: any = {value: init};
                b.get = () => b.value;
                b.set = (v: any) => {
                    b.value = v;
                };
                sharedValues.push(b);
                return b;
            });
            return box;
        },
        useAnimatedStyle: (fn: any) => fn(),
        withSpring: jest.fn((value: any) => value),
    };
});

jest.mock('react-native-worklets', () => ({scheduleOnRN: (fn: any, ...args: any[]) => fn(...args)}));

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
    return {
        __panHandlers: panHandlers,
        Gesture: {Pan: () => chain},
        GestureDetector: (props: any) => React.createElement('GestureDetector', props, props.children),
        GestureHandlerRootView: (props: any) => React.createElement(View, props),
    };
});

jest.mock('expo-router', () => ({
    useLocalSearchParams: () => ({}),
    useNavigation: () => ({setOptions: jest.fn()}),
    useRouter: () => ({setParams: jest.fn(), push: jest.fn(), back: jest.fn(), replace: jest.fn()}),
}));

jest.mock('expo-image-manipulator', () => ({
    ImageManipulator: {manipulate: jest.fn()},
}));

jest.mock('@/app/(tabs)/map', () => ({}));

jest.mock('@/i18n', () => ({
    __esModule: true,
    default: {t: (key: string, opts?: any) => (opts?.count != null ? `${key}:${opts.count}` : key)},
}));

jest.mock('@/utils/react', () => {
    const React = require('react');
    return {
        AppGlobalContext: React.createContext({}),
        appWidth: {mobile: 400},
        borderRadius: {SMALL: 4, NORMAL: 8, BIG: 16, FULL: 999},
        borderWidth: {SMALL: 1},
        customColors: new Proxy({withOpacity: () => 'rgba(0,0,0,0.5)'} as any, {get: (t: any, k: string | symbol) => t[k] ?? '#000000'}),
        fontFamily: {ALEX_BRUSH: 'AlexBrush', GREAT_VIBES: 'GreatVibes', KANIT: 'Kanit'},
        fontSize: {CUSTOM: (n: number) => n},
        iconSize: {SMALL: 16},
        routes: {MAP: '/map'},
        size: {FULL: '100%', SMALL: 8, LONG: 40, CUSTOM: (n: number) => n},
        spacing: {SMALL: 4, NORMAL: 8, LONG: 16, SMALL_EXTRA: 2, CUSTOM: (n: number) => n},
    };
});

jest.mock('@/utils/resources', () => ({
    actionByPlatform: (androidAction: any, webAction: any) => androidAction?.() ?? webAction?.(),
    getIcon: jest.fn(() => 'icon-asset'),
    getImage: jest.fn(() => 'image-asset'),
    getScreenHeight: () => 800,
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

jest.mock('@/services/data-service', () => ({
    findEcoPuntos: jest.fn(),
    findZones: jest.fn(),
    findCityNewEvents: jest.fn(),
    findPowerOutages: jest.fn(),
    findUserPhoto: jest.fn(),
    findUserData: jest.fn(),
    findPhotoFileSource: jest.fn(),
    findProducts: jest.fn(),
}));

jest.mock('@/services/auth-service', () => ({
    getLoggedInUser: jest.fn(),
}));

// Plain function (not jest.fn) so resetAllMocks keeps the pass-through behavior
jest.mock('@/services/assistant-image-service', () => ({
    optimizeImageForAnalysis: (image: any) => Promise.resolve(image),
}));

jest.mock('@/services/assistant-media-service', () => ({
    launchCamera: jest.fn(),
    launchFilePicker: jest.fn(),
    convertImageFile: jest.fn(),
    prepareImageForManipulation: jest.fn(() => Promise.reject(new Error('not needed in tests'))),
}));

jest.mock('@/components/assistant/EcoBanner', () => {
    const React = require('react');
    const {Pressable} = jest.requireActual('react-native');
    const EcoBanner = (props: any) => {
        mockEcoBanner.props = props;
        return React.createElement(React.Fragment, null,
            React.createElement(Pressable, {testID: 'eco-analyze', onPress: props.onAnalyze}),
            React.createElement(Pressable, {testID: 'eco-cancel', onPress: props.onCancel}));
    };
    return {__esModule: true, default: EcoBanner};
});

jest.mock('@/components/assistant/ImageAnalysis', () => ({
    __esModule: true,
    default: (props: any) => {
        mockImageAnalysis.props = props;
        return null;
    },
}));

jest.mock('@/components/assistant/PhotoViewer', () => ({
    __esModule: true,
    default: (props: any) => {
        mockPhotoViewer.props = props;
        return null;
    },
}));

jest.mock('@/components/shared/InformationAlert', () => ({
    InformationAlert: (props: any) => {
        mockAlert.props = props;
        return null;
    },
    InformationAlertType: {ERROR: 'ERROR', SUCCESS: 'SUCCESS', INFO: 'INFO'},
}));

jest.mock('@/components/shared/AppBar', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/Overlay', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/EmptyView', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/CustomLoading', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/CustomDivider', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/RemoteImage', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/HighText', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/Carousel', () => ({__esModule: true, default: () => null}));
jest.mock('@/components/shared/CustomChip', () => ({
    CustomChip: (props: any) => props.children ?? null,
    ColorMode: {PRIMARY: 'PRIMARY', SECONDARY: 'SECONDARY'},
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
        return React.createElement(jest.requireActual('react-native').View, props, props.children);
    },
}));
jest.mock('@/components/shared/CustomText', () => ({__esModule: true, default: () => null}));

const mockCreateExecution = functions.createExecution as jest.Mock;
const mockFindUserPhoto = findUserPhoto as jest.Mock;
const mockFindUserData = findUserData as jest.Mock;
const mockFindPhotoFileSource = findPhotoFileSource as jest.Mock;
const mockFindProducts = findProducts as jest.Mock;
const mockGetLoggedInUser = getLoggedInUser as jest.Mock;
const mockLaunchFilePicker = launchFilePicker as jest.Mock;
const mockLaunchCamera = launchCamera as jest.Mock;
const mockConvertImageFile = convertImageFile as jest.Mock;

const PRODUCT = {
    $id: 'PLASTIC_BOTTLE' as const,
    $createdAt: '',
    $updatedAt: '',
    name: 'Bottle',
    category: Recyclable.PLASTIC,
    description: 'desc',
    recyclability: RecyclableType.RECYCLABLE,
    impact: [],
    tips: [],
    picture: '',
    recyclingProcess: null,
};

const PREDICTION = {
    $id: 'pred-1',
    $createdAt: '',
    $updatedAt: '',
    product: PRODUCT,
    boxes: [],
};

const SAVED_PHOTO: UserPhoto = {
    $id: 'photo-1',
    $createdAt: '',
    $updatedAt: '',
    userId: 'user-1',
    fileId: 'file-1',
    date: 1,
    width: 100,
    height: 100,
    predictions: [PREDICTION],
    categories: [Recyclable.PLASTIC],
    productIds: ['PLASTIC_BOTTLE'],
};

const IMAGE: TemporalImage = {
    uri: 'data:image/png;base64,abc',
    title: 'test',
    byteSize: 10,
    width: 100,
    height: 100,
    base64: 'abc',
    extension: 'png',
    mimeType: 'image/png',
};

const mockSetPendingHomeRefresh = jest.fn();
const mockSetAssistantProcessing = jest.fn();

const successResult = () => ({
    responseBody: JSON.stringify({status: 'SUCCESS', userPhoto: SAVED_PHOTO}),
});

async function flushMicro(rounds = 25) {
    for (let i = 0; i < rounds; i++) {
        await act(async () => {
            await Promise.resolve();
        });
    }
}

async function flush() {
    await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 10));
    });
    await flushMicro();
}

let tree: TestRenderer.ReactTestRenderer | null = null;

async function renderAssistant() {
    await act(async () => {
        tree = TestRenderer.create(
            <AppGlobalContext.Provider
                value={{
                    appTheme: 0,
                    setTheme: jest.fn(),
                    requestPermission: jest.fn(async () => true),
                    setPushGranted: jest.fn(),
                    togglePermissionVisibility: jest.fn(),
                    pendingHomeRefresh: false,
                    setPendingHomeRefresh: mockSetPendingHomeRefresh,
                    assistantProcessing: false,
                    setAssistantProcessing: mockSetAssistantProcessing,
                } as any}
            >
                <Assistant/>
            </AppGlobalContext.Provider>,
        );
    });
    await flush();
    return tree!;
}

async function enqueueImage() {
    await act(async () => {
        tree!.root.findByProps({testID: 'button-upload'}).props.onPress();
        await Promise.resolve();
    });
    await flush();
}

const bannerCount = () => tree!.root.findAllByType(EcoBanner).length;
const modalCount = () => tree!.root.findAllByProps({testID: 'paper-modal'}).length;

beforeEach(() => {
    jest.resetAllMocks();
    mockEcoBanner.props = null;
    mockImageAnalysis.props = null;
    mockPhotoViewer.props = null;
    mockAlert.props = null;
    mockGetLoggedInUser.mockResolvedValue({id: 'user-1', isAnonymous: false});
    mockFindUserData.mockResolvedValue({discoveredProductIds: []});
    mockFindUserPhoto.mockResolvedValue(SAVED_PHOTO);
    mockFindPhotoFileSource.mockResolvedValue({uri: 'https://files/file-1'});
    mockFindProducts.mockResolvedValue([]);
    mockLaunchFilePicker.mockResolvedValue({canceled: false, assets: [{}]});
    mockConvertImageFile.mockResolvedValue(IMAGE);
    mockCreateExecution.mockResolvedValue(successResult());
});

afterEach(() => {
    act(() => tree?.unmount());
    tree = null;
    jest.restoreAllMocks();
    jest.useRealTimers();
});

describe('Assistant - duplicate analysis guard', () => {
    it('invokes createExecution exactly once across five same-tick presses, before and after completion', async () => {
        let release!: (value: any) => void;
        mockCreateExecution.mockImplementation(() => new Promise(resolve => {
            release = resolve;
        }));
        await renderAssistant();
        await enqueueImage();
        expect(bannerCount()).toBe(1);

        act(() => {
            for (let i = 0; i < 5; i++) {
                mockEcoBanner.props.onAnalyze();
            }
        });
        await act(async () => {
            await new Promise(resolve => setTimeout(resolve, 260));
        });
        expect(mockCreateExecution).toHaveBeenCalledTimes(1);

        await act(async () => {
            release(successResult());
            await Promise.resolve();
        });
        await flush();
        await flush();
        expect(mockCreateExecution).toHaveBeenCalledTimes(1);
        expect(bannerCount()).toBe(0);
    });

    it('ignores cancel and late picker results while an analysis is in flight', async () => {
        let release!: (value: any) => void;
        let resolveCamera!: (value: any) => void;
        mockCreateExecution.mockImplementation(() => new Promise(resolve => {
            release = resolve;
        }));
        mockLaunchCamera.mockImplementation(() => new Promise(resolve => {
            resolveCamera = resolve;
        }));
        mockConvertImageFile
            .mockResolvedValueOnce(IMAGE)
            .mockResolvedValueOnce({...IMAGE, uri: 'data:image/png;base64,late'});
        await renderAssistant();

        await act(async () => {
            tree!.root.findByProps({testID: 'button-camera'}).props.onPress();
            await Promise.resolve();
        });
        await enqueueImage();
        expect(mockImageAnalysis.props.image.uri).toBe(IMAGE.uri);

        act(() => {
            mockEcoBanner.props.onAnalyze();
        });
        await flush();
        expect(mockEcoBanner.props.analyzing).toBe(true);

        act(() => {
            mockEcoBanner.props.onCancel();
        });
        await act(async () => {
            resolveCamera({canceled: false, assets: [{}]});
            await Promise.resolve();
        });
        await flush();
        expect(bannerCount()).toBe(1);
        expect(mockImageAnalysis.props.image.uri).toBe(IMAGE.uri);

        await act(async () => {
            release(successResult());
            await Promise.resolve();
        });
        await flush();
        await flush();
        expect(mockCreateExecution).toHaveBeenCalledTimes(1);
        expect(bannerCount()).toBe(0);
    });
});

describe('Assistant - image maximized state', () => {
    it('resets maximized when a box is selected and when the photo changes', async () => {
        await renderAssistant();
        await enqueueImage();
        expect(mockImageAnalysis.props.image.uri).toBe(IMAGE.uri);
        expect(mockImageAnalysis.props.maximized).toBe(false);

        act(() => {
            mockImageAnalysis.props.onMaximizedChange(true);
        });
        expect(mockImageAnalysis.props.maximized).toBe(true);

        act(() => {
            mockImageAnalysis.props.onClickPrediction(PREDICTION, 0);
        });
        expect(mockImageAnalysis.props.maximized).toBe(false);

        act(() => {
            mockImageAnalysis.props.onMaximizedChange(true);
        });
        expect(mockImageAnalysis.props.maximized).toBe(true);

        await act(async () => {
            await mockPhotoViewer.props.onSelectPhoto(SAVED_PHOTO);
        });
        await flush();
        expect(mockImageAnalysis.props.image.$id).toBe('photo-1');
        expect(mockImageAnalysis.props.maximized).toBe(false);
    });
});

describe('Assistant - processing lock', () => {
    it('reports assistantProcessing true while pending and false after success', async () => {
        let release!: (value: any) => void;
        mockCreateExecution.mockImplementation(() => new Promise(resolve => {
            release = resolve;
        }));
        await renderAssistant();
        await enqueueImage();
        await act(async () => {
            mockEcoBanner.props.onAnalyze();
        });
        await flush();
        expect(mockSetAssistantProcessing).toHaveBeenLastCalledWith(true);

        await act(async () => {
            release(successResult());
            await Promise.resolve();
        });
        await flush();
        await flush();
        expect(mockSetAssistantProcessing).toHaveBeenLastCalledWith(false);
    });

    it('reports assistantProcessing false after a failed analysis', async () => {
        mockCreateExecution.mockRejectedValueOnce(new Error('network'));
        await renderAssistant();
        await enqueueImage();
        await act(async () => {
            mockEcoBanner.props.onAnalyze();
        });
        await flush();
        await flush();
        expect(mockSetAssistantProcessing).toHaveBeenLastCalledWith(false);
    });

    it('swallows hardware back on Android while processing and unsubscribes after', async () => {
        jest.replaceProperty(Platform, 'OS', 'android');
        const removeSpy = jest.fn();
        const addSpy = jest.spyOn(BackHandler, 'addEventListener')
            .mockReturnValue({remove: removeSpy} as any);
        let release!: (value: any) => void;
        mockCreateExecution.mockImplementation(() => new Promise(resolve => {
            release = resolve;
        }));
        await renderAssistant();
        await enqueueImage();
        await act(async () => {
            mockEcoBanner.props.onAnalyze();
        });
        await flush();

        const calls = addSpy.mock.calls.filter(([name]) => name === 'hardwareBackPress');
        const handler = calls[calls.length - 1][1] as () => boolean;
        expect(handler()).toBe(true);

        await act(async () => {
            release(successResult());
            await Promise.resolve();
        });
        await flush();
        await flush();
        expect(removeSpy).toHaveBeenCalled();
    });

    it('blocks browser back on web while processing without adding history entries', async () => {
        jest.replaceProperty(Platform, 'OS', 'web');
        const popstateHandlers: {cb: (e: any) => void, capture: boolean}[] = [];
        const fakeWindow = {
            addEventListener: jest.fn((name: string, cb: any, capture?: boolean) => {
                if (name === 'popstate') {
                    popstateHandlers.push({cb, capture: !!capture});
                }
            }),
            removeEventListener: jest.fn(),
            history: {forward: jest.fn()},
        };
        const previousWindow = (globalThis as any).window;
        (globalThis as any).window = fakeWindow;
        try {
            let release!: (value: any) => void;
            mockCreateExecution.mockImplementation(() => new Promise(resolve => {
                release = resolve;
            }));
            await renderAssistant();
            await enqueueImage();
            await act(async () => {
                mockEcoBanner.props.onAnalyze();
            });
            await flush();

            expect(popstateHandlers).toHaveLength(1);
            expect(popstateHandlers[0].capture).toBe(true);
            const handler = popstateHandlers[0].cb;

            const first = {stopImmediatePropagation: jest.fn()};
            act(() => {
                handler(first);
            });
            expect(first.stopImmediatePropagation).toHaveBeenCalledTimes(1);
            expect(fakeWindow.history.forward).toHaveBeenCalledTimes(1);

            const second = {stopImmediatePropagation: jest.fn()};
            act(() => {
                handler(second);
            });
            expect(second.stopImmediatePropagation).toHaveBeenCalledTimes(1);
            expect(fakeWindow.history.forward).toHaveBeenCalledTimes(1);

            await act(async () => {
                release(successResult());
                await Promise.resolve();
            });
            await flush();
            await flush();
            expect(fakeWindow.removeEventListener)
                .toHaveBeenCalledWith('popstate', handler, true);
        } finally {
            if (previousWindow === undefined) {
                delete (globalThis as any).window;
            } else {
                (globalThis as any).window = previousWindow;
            }
        }
    });
});

describe('Assistant - analysis result handling', () => {
    it('shows saved results and clears busy UI while the progress request is still pending', async () => {
        mockFindUserData
            .mockResolvedValueOnce({discoveredProductIds: []})
            .mockImplementationOnce(() => new Promise(() => {}));
        await renderAssistant();
        await enqueueImage();
        await act(async () => {
            mockEcoBanner.props.onAnalyze();
        });
        await flush();
        await flush();

        expect(mockCreateExecution).toHaveBeenCalledTimes(1);
        expect(mockFindPhotoFileSource).not.toHaveBeenCalled();
        expect(mockImageAnalysis.props.image.$id).toBe('photo-1');
        expect(mockImageAnalysis.props.image.fileSource).toEqual({uri: IMAGE.uri});
        expect(mockImageAnalysis.props.predictions).toHaveLength(1);
        expect(bannerCount()).toBe(0);
        expect(modalCount()).toBe(0);
        expect(mockSetPendingHomeRefresh).toHaveBeenCalledWith(true);
    });

    it('releases loading and allows exactly one retry after execution failure', async () => {
        mockCreateExecution.mockRejectedValueOnce(new Error('network'));
        await renderAssistant();
        await enqueueImage();
        await act(async () => {
            mockEcoBanner.props.onAnalyze();
        });
        await flush();
        await flush();

        expect(mockCreateExecution).toHaveBeenCalledTimes(1);
        expect(mockAlert.props.message).toBe('assistant.errors.analyzeFailed');
        expect(bannerCount()).toBe(1);
        expect(modalCount()).toBe(0);

        await act(async () => {
            mockEcoBanner.props.onAnalyze();
        });
        await flush();
        await flush();
        expect(mockCreateExecution).toHaveBeenCalledTimes(2);
        expect(bannerCount()).toBe(0);
    });

    it.each([
        ['MAX_AI_USAGE_REACHED', 'assistant.errors.maxUsageReached'],
        ['INVALID_IMAGE', 'assistant.errors.invalidImage'],
        ['ERROR', 'assistant.errors.analyzeFailed'],
    ])('handles %s status, shows its error and unlocks', async (status, expectedError) => {
        mockCreateExecution.mockResolvedValueOnce({
            responseBody: JSON.stringify({status, userPhoto: null}),
        });
        await renderAssistant();
        await enqueueImage();
        await act(async () => {
            mockEcoBanner.props.onAnalyze();
        });
        await flush();
        await flush();

        expect(mockAlert.props.message).toBe(expectedError);
        expect(bannerCount()).toBe(1);
        expect(modalCount()).toBe(0);

        await act(async () => {
            mockEcoBanner.props.onAnalyze();
        });
        await flush();
        expect(mockCreateExecution).toHaveBeenCalledTimes(2);
    });

    it('does not surface an analysis failure when progress refresh rejects', async () => {
        mockFindUserData
            .mockResolvedValueOnce({discoveredProductIds: []})
            .mockRejectedValueOnce(new Error('progress failed'));
        await renderAssistant();
        await enqueueImage();
        await act(async () => {
            mockEcoBanner.props.onAnalyze();
        });
        await flush();
        await flush();

        expect(mockImageAnalysis.props.image.$id).toBe('photo-1');
        expect(mockAlert.props.type).toBe('SUCCESS');
        expect(mockAlert.props.message).toBe('assistant.success.discoveredSingular');
        expect(modalCount()).toBe(0);
    });
});

describe('Assistant - saved photo hydration deadline', () => {
    it('shows savedPhotoLoadFailed after the 15s deadline, releases busy UI and ignores late hydration', async () => {
        let resolveHydration!: (value: any) => void;
        mockFindUserPhoto.mockImplementation(() => new Promise(resolve => {
            resolveHydration = resolve;
        }));
        await renderAssistant();
        await enqueueImage();

        jest.useFakeTimers();
        await act(async () => {
            mockEcoBanner.props.onAnalyze();
        });
        await flushMicro();

        await act(async () => {
            jest.advanceTimersByTime(15000);
        });
        await flushMicro();

        expect(mockCreateExecution).toHaveBeenCalledTimes(1);
        expect(mockAlert.props.message).toBe('assistant.errors.savedPhotoLoadFailed');
        expect(mockAlert.props.type).toBe('ERROR');
        expect(bannerCount()).toBe(0);
        expect(modalCount()).toBe(0);
        expect(mockImageAnalysis.props.image.$id).toBe('photo-1');
        expect(mockImageAnalysis.props.image.predictions).toEqual([]);
        expect(mockImageAnalysis.props.image.fileSource).toEqual({uri: IMAGE.uri});
        expect(mockSetPendingHomeRefresh).toHaveBeenCalledWith(true);

        const latePhoto = {...SAVED_PHOTO, predictions: [PREDICTION, PREDICTION]};
        await act(async () => {
            resolveHydration(latePhoto);
        });
        await flushMicro();
        expect(mockImageAnalysis.props.image.predictions).toEqual([]);
        expect(mockCreateExecution).toHaveBeenCalledTimes(1);
    });

    it('treats a rejected hydration as saved-but-unloadable', async () => {
        mockFindUserPhoto.mockRejectedValue(new Error('read failed'));
        await renderAssistant();
        await enqueueImage();
        await act(async () => {
            mockEcoBanner.props.onAnalyze();
        });
        await flush();
        await flush();

        expect(mockAlert.props.message).toBe('assistant.errors.savedPhotoLoadFailed');
        expect(bannerCount()).toBe(0);
        expect(modalCount()).toBe(0);
        expect(mockImageAnalysis.props.image.predictions).toEqual([]);
        expect(mockCreateExecution).toHaveBeenCalledTimes(1);
    });

    it('stores a safe preview and clears the pending image when hydration yields empty predictions', async () => {
        mockFindUserPhoto.mockResolvedValue({...SAVED_PHOTO, predictions: []});
        await renderAssistant();
        await enqueueImage();
        await act(async () => {
            mockEcoBanner.props.onAnalyze();
        });
        await flush();
        await flush();

        expect(mockAlert.props.message).toBe('assistant.errors.noValidRecyclables');
        expect(mockAlert.props.type).toBe('ERROR');
        expect(bannerCount()).toBe(0);
        expect(modalCount()).toBe(0);
        expect(mockImageAnalysis.props.image.$id).toBe('photo-1');
        expect(mockImageAnalysis.props.image.predictions).toEqual([]);
        expect(mockImageAnalysis.props.image.fileSource).toEqual({uri: IMAGE.uri});
        expect(mockSetPendingHomeRefresh).toHaveBeenCalledWith(true);
        expect(mockCreateExecution).toHaveBeenCalledTimes(1);
    });

    it('stores a safe preview and clears the pending image when hydrated predictions are malformed', async () => {
        mockFindUserPhoto.mockResolvedValue({
            ...SAVED_PHOTO,
            predictions: [{
                $id: 'pred-bad',
                $createdAt: '',
                $updatedAt: '',
                product: 'PLASTIC_BOTTLE',
                boxes: [],
            }],
        } as unknown as UserPhoto);
        await renderAssistant();
        await enqueueImage();
        await act(async () => {
            mockEcoBanner.props.onAnalyze();
        });
        await flush();
        await flush();

        expect(mockAlert.props.message).toBe('assistant.errors.savedPhotoLoadFailed');
        expect(bannerCount()).toBe(0);
        expect(modalCount()).toBe(0);
        expect(mockImageAnalysis.props.image.predictions).toEqual([]);
        expect(mockCreateExecution).toHaveBeenCalledTimes(1);
    });

    it('renders the response predictions when hydration returns null but they are usable', async () => {
        mockFindUserPhoto.mockResolvedValue(null);
        await renderAssistant();
        await enqueueImage();
        await act(async () => {
            mockEcoBanner.props.onAnalyze();
        });
        await flush();
        await flush();

        expect(mockAlert.props.type).toBe('SUCCESS');
        expect(mockImageAnalysis.props.image.$id).toBe('photo-1');
        expect(mockImageAnalysis.props.image.predictions).toHaveLength(1);
        expect(mockImageAnalysis.props.predictions).toHaveLength(1);
        expect(bannerCount()).toBe(0);
        expect(modalCount()).toBe(0);
        expect(mockCreateExecution).toHaveBeenCalledTimes(1);
    });
});

describe('PredictionDetailsSheet - bounded scrollable body', () => {
    const sheetSharedValues = (Reanimated as any).__sharedValues as {value: any}[];
    const sheetPanHandlers = (GestureHandler as any).__panHandlers as Record<string, (event: any) => void>;
    const sheetSpring = Reanimated.withSpring as jest.Mock;

    const sheetProps = (availableHeight: number) => ({
        availableHeight,
        item: PREDICTION as any,
        visible: true,
        setVisible: jest.fn(),
    });

    const mountedSheets: TestRenderer.ReactTestRenderer[] = [];

    function renderSheet(availableHeight = 500) {
        let renderer!: TestRenderer.ReactTestRenderer;
        act(() => {
            renderer = TestRenderer.create(
                <PredictionDetailsSheet {...sheetProps(availableHeight)}/>,
            );
        });
        mountedSheets.push(renderer);
        return renderer;
    }

    function modalOf(renderer: TestRenderer.ReactTestRenderer) {
        return renderer.root.findAllByType(View as any)
            .find(v => StyleSheet.flatten(v.props.style)?.position === 'absolute')!;
    }

    function grabOf(renderer: TestRenderer.ReactTestRenderer) {
        return renderer.root.findAll(node => (node.type as any) === 'GestureDetector')[0]
            .findAllByType(View as any)[0];
    }

    function scrollOf(renderer: TestRenderer.ReactTestRenderer) {
        return renderer.root.findByType(ScrollView as any);
    }

    function headerOf(renderer: TestRenderer.ReactTestRenderer) {
        return renderer.root.findAllByType(View as any)
            .find(v => {
                const s = StyleSheet.flatten(v.props.style);
                return typeof s?.height === 'number'
                    && s.paddingHorizontal === spacing.NORMAL
                    && s.paddingBottom === spacing.NORMAL;
            })!;
    }

    function footerOf(renderer: TestRenderer.ReactTestRenderer) {
        return renderer.root.findAllByType(View as any)
            .find(v => {
                const s = StyleSheet.flatten(v.props.style);
                return s?.padding === spacing.NORMAL && s.flexShrink === 0;
            })!;
    }

    function isInsideScroll(node: TestRenderer.ReactTestInstance) {
        let parent: TestRenderer.ReactTestInstance | null = node.parent;
        while (parent) {
            if (parent.type === (ScrollView as any)) {
                return true;
            }
            parent = parent.parent;
        }
        return false;
    }

    beforeEach(() => {
        sheetSharedValues.length = 0;
        sheetSpring.mockClear();
        sheetSpring.mockImplementation((value: any) => value);
    });

    afterEach(() => {
        for (const renderer of mountedSheets.splice(0)) {
            act(() => renderer.unmount());
        }
    });

    it('caps the modal at the measured scene height minus spacing.LONG', () => {
        const renderer = renderSheet(500);
        const style = StyleSheet.flatten(modalOf(renderer).props.style);
        expect(style.maxHeight).toBe(500 - spacing.LONG);
        expect(style.paddingBottom).toBe(0);
        expect(style.overflow).toBe('hidden');
        expect(style.paddingHorizontal).toBeUndefined();
    });

    it('keeps the drag handle outside the scrollable body', () => {
        const renderer = renderSheet(500);
        const detector = renderer.root.findAll(node => (node.type as any) === 'GestureDetector')[0];
        expect(detector).toBeTruthy();
        expect(detector.findAllByType(ScrollView as any)).toHaveLength(0);
        let node: TestRenderer.ReactTestInstance | null = detector.parent;
        while (node) {
            expect(node.type).not.toBe(ScrollView);
            node = node.parent;
        }
    });

    it('keeps the product header and footer actions outside the single scrollable body', () => {
        const renderer = renderSheet(500);
        expect(renderer.root.findAllByType(ScrollView as any)).toHaveLength(1);
        const header = headerOf(renderer);
        const footer = footerOf(renderer);
        expect(isInsideScroll(header)).toBe(false);
        expect(isInsideScroll(footer)).toBe(false);
        const headerStyle = StyleSheet.flatten(header.props.style);
        expect(headerStyle.marginHorizontal).toBeUndefined();
        expect(headerStyle.marginLeft).toBeUndefined();
        expect(headerStyle.marginRight).toBeUndefined();
        expect(headerStyle.backgroundColor).toBeTruthy();
        expect(headerStyle.flexShrink).toBe(0);
        const footerStyle = StyleSheet.flatten(footer.props.style);
        expect(footerStyle.flexShrink).toBe(0);
        expect(footerStyle.padding).toBe(spacing.NORMAL);
        expect(footerStyle.paddingTop).toBe(spacing.NORMAL + spacing.SMALL);
        expect(footerStyle.marginTop).toBeUndefined();
        expect(footer.findAllByType(Text as any)
            .some(t => t.props.children === 'assistant.detail.exit')).toBe(true);
        expect(header.findAllByProps({testID: 'iconbutton-close'}).length).toBeGreaterThan(0);
        const scroll = scrollOf(renderer);
        expect(scroll.findAllByType(Text as any)
            .some(t => t.props.children === 'assistant.detail.exit')).toBe(false);
        expect(scroll.findAllByProps({testID: 'iconbutton-close'})).toHaveLength(0);
    });

    it('keeps the grab plus product header at a combined 150px', () => {
        const renderer = renderSheet(500);
        act(() => {
            grabOf(renderer).props.onLayout({nativeEvent: {layout: {height: 20}}});
        });
        const headerStyle = StyleSheet.flatten(headerOf(renderer).props.style);
        expect(headerStyle.height).toBe(150 - 20);
    });

    it('bounds the body scroll viewport below the fixed header and footer', () => {
        const renderer = renderSheet(500);
        const scroll = scrollOf(renderer);
        const scrollStyle = StyleSheet.flatten(scroll.props.style);
        expect(scrollStyle.maxHeight).toBe(500 - spacing.LONG - 150);
        expect(scrollStyle.flexGrow).toBe(0);
        expect(scrollStyle.flexShrink).toBe(1);
        expect(scrollStyle.minHeight).toBe(0);
        expect(scroll.props.nestedScrollEnabled).toBe(true);
        expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
        const contentStyle = StyleSheet.flatten(scroll.props.contentContainerStyle);
        expect(contentStyle.paddingHorizontal).toBe(spacing.NORMAL);
        expect(contentStyle.paddingBottom).toBe(spacing.NORMAL);
    });

    it('subtracts the measured footer height from the scroll viewport', () => {
        const renderer = renderSheet(500);
        act(() => {
            footerOf(renderer).props.onLayout({nativeEvent: {layout: {height: 40}}});
        });
        const scrollStyle = StyleSheet.flatten(scrollOf(renderer).props.style);
        expect(scrollStyle.maxHeight).toBe(500 - spacing.LONG - 150 - 40);
    });

    it('clamps the sheet bounds when the scene shrinks', () => {
        const renderer = renderSheet(500);
        act(() => {
            renderer.update(<PredictionDetailsSheet {...sheetProps(300)}/>);
        });
        const style = StyleSheet.flatten(modalOf(renderer).props.style);
        expect(style.maxHeight).toBe(300 - spacing.LONG);
        const scrollStyle = StyleSheet.flatten(scrollOf(renderer).props.style);
        expect(scrollStyle.maxHeight).toBe(300 - spacing.LONG - 150);
    });

    it('drags relative to the offset captured when the gesture begins', () => {
        const renderer = renderSheet(500);
        act(() => {
            modalOf(renderer).props.onLayout({nativeEvent: {layout: {height: 400}}});
        });
        const heightOffset = sheetSharedValues[0];
        expect(heightOffset.value).toBe(400);
        act(() => {
            sheetPanHandlers.onBegin({});
            sheetPanHandlers.onUpdate({translationY: 50});
        });
        expect(heightOffset.value).toBe(350);
        act(() => {
            sheetPanHandlers.onUpdate({translationY: -9999});
        });
        expect(heightOffset.value).toBe(400);
        act(() => {
            sheetPanHandlers.onUpdate({translationY: 9999});
        });
        expect(heightOffset.value).toBe(0);
        act(() => {
            sheetPanHandlers.onFinalize({});
        });
        expect(sheetSpring.mock.calls.map(call => call[0])).toContain(0);
    });
});
