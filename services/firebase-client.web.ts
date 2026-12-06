// Firebase/Web Push plumbing for the PWA. Leaf module: it must not import
// app services so auth flows can use it without dependency cycles.

import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import {
    getMessaging,
    getToken,
    onMessage,
    deleteToken,
    isSupported,
    type Messaging,
} from 'firebase/messaging';

const FIREBASE_CONFIG = {
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

const VAPID_KEY = process.env.EXPO_PUBLIC_FIREBASE_VAPID_KEY;

let app: FirebaseApp | null = null;
let messaging: Messaging | null = null;

export type PushAvailability =
    | 'supported'
    | 'unsupported'
    | 'ios-not-installed'; // iOS Safari tab: Push API only in installed PWA

/** Whether the Web Push API is available; on iOS only in the installed standalone PWA. */
export function getPushAvailability(): PushAvailability {
    if (typeof window === 'undefined') {
        return 'unsupported';
    }

    const appleNavigator = navigator as Navigator & { standalone?: boolean };
    const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isStandalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        appleNavigator.standalone === true;

    if (isIOS && !isStandalone) {
        return 'ios-not-installed';
    }

    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        return 'unsupported';
    }

    return 'supported';
}

/** Whether the PWA runs standalone (installed). */
export function isRunningStandalone(): boolean {
    if (typeof window === 'undefined') return false;
    const appleNavigator = navigator as Navigator & { standalone?: boolean };
    return (
        window.matchMedia('(display-mode: standalone)').matches ||
        appleNavigator.standalone === true
    );
}

function ensureFirebase(): { app: FirebaseApp; messaging: Messaging } | null {
    if (!FIREBASE_CONFIG.apiKey || !FIREBASE_CONFIG.appId || !VAPID_KEY) {
        console.warn('[push-web] Faltan variables de entorno de Firebase. ' +
            'Revisá EXPO_PUBLIC_FIREBASE_* y EXPO_PUBLIC_FIREBASE_VAPID_KEY en .env');
        return null;
    }

    if (!app) {
        app = getApps().length ? getApp() : initializeApp(FIREBASE_CONFIG);
    }
    if (!messaging) {
        messaging = getMessaging(app);
    }
    return { app: app, messaging: messaging };
}

/** Call from a user gesture on iOS. */
async function getWebPushToken(requestPermission: boolean): Promise<string | null> {
    const fb = ensureFirebase();
    if (!fb || !('Notification' in window) || getPushAvailability() !== 'supported') return null;

    let permission = Notification.permission;
    if (requestPermission && permission === 'default') {
        permission = await Notification.requestPermission();
    }
    if (permission !== 'granted') return null;

    // Reuse the root service worker or register it before requesting a token.
    let swReg: ServiceWorkerRegistration | undefined;
    try {
        swReg = await navigator.serviceWorker.getRegistration('/') ??
            await navigator.serviceWorker.register('/firebase-messaging-sw.js', { scope: '/' });
    } catch (e) {
        console.warn('[push-web] No se pudo registrar el Service Worker:', e);
        return null;
    }

    try {
        const token = await getToken(fb.messaging, {
            vapidKey: VAPID_KEY,
            serviceWorkerRegistration: swReg,
        });
        return token || null;
    } catch (e) {
        console.warn('[push-web] getToken falló:', e);
        return null;
    }
}

export function requestWebPushToken(): Promise<string | null> {
    return getWebPushToken(true);
}

export function getExistingWebPushToken(): Promise<string | null> {
    return getWebPushToken(false);
}

/** Deletes this browser's FCM token so the next account gets a fresh identifier. */
export async function deleteWebPushToken(): Promise<void> {
    const fb = ensureFirebase();
    if (fb) {
        try {
            await deleteToken(fb.messaging);
        } catch (_) {
            // best-effort
        }
    }
}

/** Subscribes a callback to foreground push messages; returns an unsubscribe function. */
export function onForegroundMessage(
    callback: (payload: { notification?: { title?: string; body?: string }; data?: Record<string, string> }) => void
): () => void {
    const fb = ensureFirebase();
    if (!fb) return () => {};
    return onMessage(fb.messaging, callback);
}

/** Whether Firebase Messaging is supported in this browser. */
export async function isMessagingSupported(): Promise<boolean> {
    try {
        return await isSupported();
    } catch (_) {
        return false;
    }
}
