import {Platform} from "react-native";
import {useSyncExternalStore} from "react";

const BOTTOM_EDGE_TOLERANCE = 4;
const OCCLUDED_VIEWPORT_RATIO = 0.75;

// Whether the layout viewport reaches the bottom edge of the screen; browser UI below it
// (navigation bar, Chrome "chin") means a reported inset does not overlap content.
export function viewportReachesBottomEdge(): boolean {
    return typeof window !== 'undefined' && typeof window.screen !== 'undefined' &&
        window.innerHeight + BOTTOM_EDGE_TOLERANCE >= window.screen.height;
}

// Keyboard, split screen or a small window: a reported inset cannot overlap content.
function viewportShrunkFarFromScreen(): boolean {
    return typeof window !== 'undefined' && typeof window.screen !== 'undefined' &&
        window.innerHeight < window.screen.height * OCCLUDED_VIEWPORT_RATIO;
}

// Only iOS Home Screen web apps expose `navigator.standalone`.
export function isIosStandaloneDisplayMode(): boolean {
    return typeof window !== 'undefined' &&
        (window.navigator as {standalone?: boolean})?.standalone === true;
}

// True when the page runs installed, without browser chrome.
export function isStandaloneDisplayMode(): boolean {
    if (typeof window !== 'undefined' &&
        window.matchMedia?.('(display-mode: standalone)').matches) {
        return true;
    }
    return isIosStandaloneDisplayMode();
}

// In a browser env() is honest about overlap, unless the viewport is occluded. Installed PWAs
// are letterboxed and report the hardware inset anyway, except iOS Home Screen apps, whose
// document is stretched to 100lvh (see app/+html.tsx).
function bottomInsetApplies(): boolean {
    if (viewportReachesBottomEdge()) {
        return true;
    }
    if (isStandaloneDisplayMode()) {
        return isIosStandaloneDisplayMode();
    }
    return !viewportShrunkFarFromScreen();
}

function subscribeViewportChanges(callback: () => void): () => void {
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
        return () => {};
    }
    window.addEventListener('resize', callback);
    window.addEventListener('orientationchange', callback);
    return () => {
        window.removeEventListener('resize', callback);
        window.removeEventListener('orientationchange', callback);
    };
}

// The bottom inset that is safe to apply. Always applied on native; on web
// see bottomInsetApplies().
export function useEffectiveBottomInset(reportedInset: number): number {
    const applies = useSyncExternalStore(
        subscribeViewportChanges,
        bottomInsetApplies,
        () => false,
    );
    if (Platform.OS !== 'web') {
        return reportedInset;
    }
    return reportedInset > 0 && applies ? reportedInset : 0;
}
