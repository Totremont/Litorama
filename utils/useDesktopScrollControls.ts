import {useSyncExternalStore} from 'react';
import {Platform} from 'react-native';

function getQueries() {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    return [window.matchMedia('(pointer: coarse)'), window.matchMedia('(any-pointer: fine)')];
}
function getSnapshot() {
    const queries = getQueries();
    return Platform.OS === 'web' && !(queries?.[0].matches && !queries[1].matches);
}
function subscribe(onChange: () => void) {
    const queries = getQueries();
    queries?.forEach(query => query.addEventListener('change', onChange));
    return () => queries?.forEach(query => query.removeEventListener('change', onChange));
}
export default function useDesktopScrollControls() {
    return useSyncExternalStore(subscribe, getSnapshot, () => Platform.OS === 'web');
}
