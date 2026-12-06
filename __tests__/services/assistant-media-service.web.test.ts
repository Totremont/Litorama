import {convertImageFile, launchCamera, launchFilePicker, prepareImageForManipulation} from '@/services/assistant-media-service.web';

jest.mock('expo-image-picker', () => ({
    launchImageLibraryAsync: jest.fn(),
    launchCameraAsync: jest.fn(),
    CameraType: {back: 'back', front: 'front'},
}));

import * as ImagePicker from 'expo-image-picker';
const mockLaunchImageLibraryAsync = ImagePicker.launchImageLibraryAsync as jest.Mock;
const mockLaunchCameraAsync = ImagePicker.launchCameraAsync as jest.Mock;

const originalFetch = global.fetch;
const originalFileReader = (global as any).FileReader;

beforeEach(() => {
    jest.resetAllMocks();
    global.fetch = originalFetch;
    if (originalFileReader) (global as any).FileReader = originalFileReader;
    else delete (global as any).FileReader;
});

afterEach(() => {
    global.fetch = originalFetch;
    if (originalFileReader) (global as any).FileReader = originalFileReader;
    else delete (global as any).FileReader;
});

describe('assistant-media-service.web - convertImageFile', () => {
    it('devuelve null cuando el picker fue cancelado', async () => {
        await expect(convertImageFile({canceled: true, assets: []} as any)).resolves.toBeNull();
    });
    it('devuelve null cuando no hay assets', async () => {
        await expect(convertImageFile({canceled: false, assets: []} as any)).resolves.toBeNull();
    });
    it('construye un TemporalImage cuando hay base64 jpeg', async () => {
        const result = {
            canceled: false,
            assets: [{uri: 'blob:x', base64: 'data:image/jpeg;base64,abc', width: 100, height: 100, fileName: 'foto.jpg'}],
        } as any;
        const img = await convertImageFile(result);
        expect(img).not.toBeNull();
        expect(img!.mimeType).toBe('image/jpeg');
        expect(img!.extension).toBe('jpg');
        expect(img!.base64).toBe('abc');
        expect(img!.title).toBe('foto');
    });
    it('respects the asset mimeType for png base64', async () => {
        const result = {
            canceled: false,
            assets: [{uri: 'blob:x', base64: 'aGVsbG8=', mimeType: 'image/png', width: 10, height: 10, fileName: 'captura.png'}],
        } as any;
        const img = await convertImageFile(result);
        expect(img).not.toBeNull();
        expect(img!.mimeType).toBe('image/png');
        expect(img!.extension).toBe('png');
    });
    it('detects webp from the data URL prefix', async () => {
        const result = {
            canceled: false,
            assets: [{uri: 'blob:x', base64: 'data:image/webp;base64,abc', width: 10, height: 10}],
        } as any;
        const img = await convertImageFile(result);
        expect(img).not.toBeNull();
        expect(img!.mimeType).toBe('image/webp');
        expect(img!.extension).toBe('webp');
        expect(img!.base64).toBe('abc');
    });
    it('returns null when the base64 declares an unsupported mime', async () => {
        const result = {
            canceled: false,
            assets: [{uri: 'blob:x', base64: 'aGVsbG8=', mimeType: 'image/gif', width: 10, height: 10, fileName: 'x.gif'}],
        } as any;
        await expect(convertImageFile(result)).resolves.toBeNull();
    });
    it('devuelve null cuando el mime type no está soportado', async () => {
        // FileReader polyfill returning a gif data URL
        (global as any).FileReader = class {
            result: any = null;
            onloadend: (() => void) | null = null;
            onerror: (() => void) | null = null;
            readAsDataURL() {
                this.result = 'data:image/gif;base64,abc';
                this.onloadend?.();
            }
        };
        const result = {
            canceled: false,
            assets: [{uri: 'blob:x', base64: undefined, file: {name: 'x.gif', size: 10}, width: 100, height: 100}],
        } as any;
        await expect(convertImageFile(result)).resolves.toBeNull();
    });
});

describe('assistant-media-service.web - launchCamera', () => {
    it('delegates to launchCameraAsync with back camera and base64', async () => {
        mockLaunchCameraAsync.mockResolvedValue({canceled: true, assets: []});
        const result = await launchCamera();
        expect(mockLaunchCameraAsync).toHaveBeenCalledWith({
            mediaTypes: ['images'],
            cameraType: ImagePicker.CameraType.back,
            base64: true,
            allowsMultipleSelection: false,
        });
        expect(result?.canceled).toBe(true);
    });
    it('passes the picker result through (assets included)', async () => {
        const pickerResult = {canceled: false, assets: [{uri: 'blob:x', base64: 'abc'}]};
        mockLaunchCameraAsync.mockResolvedValue(pickerResult);
        await expect(launchCamera()).resolves.toBe(pickerResult);
    });
    it('returns null when launchCameraAsync rejects', async () => {
        mockLaunchCameraAsync.mockRejectedValue(new Error('no camera'));
        await expect(launchCamera()).resolves.toBeNull();
    });
});

describe('assistant-media-service.web - launchFilePicker', () => {
    it('delega en ImagePicker.launchImageLibraryAsync', async () => {
        mockLaunchImageLibraryAsync.mockResolvedValue({canceled: true, assets: []});
        const result = await launchFilePicker();
        expect(mockLaunchImageLibraryAsync).toHaveBeenCalled();
        expect(result.canceled).toBe(true);
    });
});

describe('assistant-media-service.web - prepareImageForManipulation', () => {
    it('devuelve la uri directamente cuando no hay headers', async () => {
        await expect(prepareImageForManipulation({uri: 'https://x/img.png'})).resolves.toBe('https://x/img.png');
    });
    it('lanza error cuando la respuesta no es ok', async () => {
        global.fetch = jest.fn().mockResolvedValue({ok: false, status: 404}) as any;
        await expect(prepareImageForManipulation({uri: 'https://x/img.png', headers: {'X-JWT': 'tok'}}))
            .rejects.toThrow('Unable to download image: 404');
    });
});
