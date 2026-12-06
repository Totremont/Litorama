import {Platform} from "react-native";
import {openURL} from "expo-linking";

export type LegalPage = 'terms' | 'privacy' | 'about';

export function getLegalPageUrl(page: LegalPage): string {
    const origin = Platform.OS === 'web' && typeof window !== 'undefined'
        ? window.location.origin
        : 'https://litorama.com.ar';
    return `${origin}/${page}.html`;
}

export async function openLegalPage(page: LegalPage): Promise<void> {
    const url = getLegalPageUrl(page);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.open(url, '_self');
    } else {
        await openURL(url);
    }
}
