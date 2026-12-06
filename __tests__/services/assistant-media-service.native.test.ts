import {convertImageFile, launchCamera, launchFilePicker} from '@/services/assistant-media-service.native';

jest.mock('expo-image-picker', () => ({
    getMediaLibraryPermissionsAsync: jest.fn(),
    launchImageLibraryAsync: jest.fn(),
    getCameraPermissionsAsync: jest.fn(),
    launchCameraAsync: jest.fn(),
}));
jest.mock('expo-file-system', () => ({
    File: function () {},
    Paths: {cache: 'cache'},
}));

import * as ImagePicker from 'expo-image-picker';

const mockGetMediaLibraryPermissionsAsync = ImagePicker.getMediaLibraryPermissionsAsync as jest.Mock;
const mockLaunchImageLibraryAsync = ImagePicker.launchImageLibraryAsync as jest.Mock;
const mockGetCameraPermissionsAsync = ImagePicker.getCameraPermissionsAsync as jest.Mock;
const mockLaunchCameraAsync = ImagePicker.launchCameraAsync as jest.Mock;

beforeEach(() => {
    jest.resetAllMocks();
});

describe('assistant-media-service.native - launchFilePicker', () => {
    it('devuelve null si el permiso de galería está denegado', async () => {
        mockGetMediaLibraryPermissionsAsync.mockResolvedValue({granted: false});
        await expect(launchFilePicker()).resolves.toBeNull();
        expect(mockLaunchImageLibraryAsync).not.toHaveBeenCalled();
    });
    it('lanza el picker cuando el permiso está concedido', async () => {
        mockGetMediaLibraryPermissionsAsync.mockResolvedValue({granted: true});
        mockLaunchImageLibraryAsync.mockResolvedValue({canceled: true, assets: []});
        const result = await launchFilePicker();
        expect(mockLaunchImageLibraryAsync).toHaveBeenCalled();
        expect(result?.canceled).toBe(true);
    });
});

describe('assistant-media-service.native - launchCamera', () => {
    it('devuelve null si el permiso de cámara está denegado', async () => {
        mockGetCameraPermissionsAsync.mockResolvedValue({granted: false});
        await expect(launchCamera()).resolves.toBeNull();
        expect(mockLaunchCameraAsync).not.toHaveBeenCalled();
    });
    it('lanza la cámara cuando el permiso está concedido', async () => {
        mockGetCameraPermissionsAsync.mockResolvedValue({granted: true});
        mockLaunchCameraAsync.mockResolvedValue({canceled: true, assets: []});
        const result = await launchCamera();
        expect(mockLaunchCameraAsync).toHaveBeenCalled();
        expect(result?.canceled).toBe(true);
    });
});

describe('assistant-media-service.native - convertImageFile', () => {
    it('devuelve null cuando el picker fue cancelado', () => {
        expect(convertImageFile({canceled: true, assets: []} as any)).toBeNull();
    });
    it('devuelve null cuando no hay assets', () => {
        expect(convertImageFile({canceled: false, assets: []} as any)).toBeNull();
    });
    it('construye un TemporalImage desde el asset', () => {
        const result = {
            canceled: false,
            assets: [{uri: 'file:///photos/foto.jpg', fileName: 'foto.jpg', fileSize: 1024, width: 100, height: 100, base64: 'abc', mimeType: 'image/jpeg'}],
        } as any;
        const img = convertImageFile(result);
        expect(img).not.toBeNull();
        expect(img!.title).toBe('foto');
        expect(img!.extension).toBe('jpg');
        expect(img!.base64).toBe('abc');
        expect(img!.mimeType).toBe('image/jpeg');
    });
    it('usa "sin_titulo" cuando el asset no tiene fileName', () => {
        const result = {
            canceled: false,
            assets: [{uri: 'file:///photos/x.png', fileSize: 1024, width: 100, height: 100, base64: 'abc'}],
        } as any;
        const img = convertImageFile(result);
        expect(img!.title).toBe('sin_titulo');
        expect(img!.extension).toBe('png');
    });
});
