/**
 * @jest-environment jsdom
 */
import {Platform} from 'react-native';
import {getLegalPageUrl, openLegalPage} from '@/utils/legal';

jest.mock('expo-linking', () => ({openURL: jest.fn()}));

import * as Linking from 'expo-linking';
const mockOpenURL = Linking.openURL as jest.Mock;

const originalOS = Platform.OS;
const mockWindowOpen = jest.fn();
const originalOpen = window.open;

beforeEach(() => {
    jest.resetAllMocks();
    window.open = mockWindowOpen;
});

afterEach(() => {
    (Platform as any).OS = originalOS;
    window.open = originalOpen;
});

describe('legal - getLegalPageUrl', () => {
    it('usa el origin actual del navegador en web', () => {
        (Platform as any).OS = 'web';
        expect(getLegalPageUrl('terms')).toBe(`${window.location.origin}/terms.html`);
        expect(getLegalPageUrl('privacy')).toBe(`${window.location.origin}/privacy.html`);
        expect(getLegalPageUrl('about')).toBe(`${window.location.origin}/about.html`);
    });

    it('respeta hostname y puerto personalizados', () => {
        (Platform as any).OS = 'web';
        const locationSpy = jest.spyOn(window, 'location', 'get')
            .mockReturnValue({origin: 'https://staging.example.com:8443'} as Location);
        expect(getLegalPageUrl('terms')).toBe('https://staging.example.com:8443/terms.html');
        locationSpy.mockRestore();
    });

    it('usa el sitio conocido fuera de la web (fallback SSR-safe)', () => {
        (Platform as any).OS = 'ios';
        expect(getLegalPageUrl('privacy')).toBe('https://litorama.com.ar/privacy.html');
    });
});

describe('legal - openLegalPage', () => {
    it('en web navega en la misma pestaña', async () => {
        (Platform as any).OS = 'web';
        await openLegalPage('privacy');
        expect(mockWindowOpen).toHaveBeenCalledWith(`${window.location.origin}/privacy.html`, '_self');
        expect(mockOpenURL).not.toHaveBeenCalled();
    });

    it('en nativo abre la URL del sitio conocido con expo-linking', async () => {
        (Platform as any).OS = 'android';
        await openLegalPage('terms');
        expect(mockOpenURL).toHaveBeenCalledWith('https://litorama.com.ar/terms.html');
        expect(mockWindowOpen).not.toHaveBeenCalled();
    });

    it('propaga los errores de apertura', async () => {
        (Platform as any).OS = 'ios';
        mockOpenURL.mockRejectedValue(new Error('cannot open'));
        await expect(openLegalPage('terms')).rejects.toThrow('cannot open');
    });
});
