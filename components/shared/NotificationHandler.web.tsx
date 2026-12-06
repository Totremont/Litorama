import {useCallback, useEffect} from 'react';
import {View} from 'react-native';
import {useRouter} from 'expo-router';
import {
    getPushAvailability,
    onForegroundMessage,
    isMessagingSupported,
} from '@/services/push-service.web';
import {routes} from '@/utils/react';
import {NotificationPayload, NotificationType} from '@/utils/types/shared-types';
import {MapViewerQueryParams} from '@/app/(tabs)/map';

export interface NotificationHandlerProps {
    pushGranted: boolean
}

// Handles foreground notifications; the service worker handles background clicks.
export default function NotificationHandler(props: NotificationHandlerProps) {
    const router = useRouter();

    const handleNotificationTap = useCallback((data: NotificationPayload) => {
        try {
            const mapId = data.mapId ?? data.itemId;
            const mapTypes = data.mapTypes ?? data.filterTypes;
            switch (data.type) {
                case NotificationType.NEWS:
                    router.push(routes.HOME);
                    break;
                case NotificationType.EVENTS:
                case NotificationType.POWER_OUTAGES:
                case NotificationType.ECOPUNTOS:
                    router.push({
                        pathname: routes.MAP,
                        params: {itemId: mapId, filterTypes: mapTypes} as MapViewerQueryParams,
                    });
                    break;
            }
        } catch {
        }
    }, [router]);

    useEffect(() => {
        let unsubscribe = () => {};
        let mounted = true;

        const showPayload = (payload: {notification?: {title?: string, body?: string}, data?: any}) => {
            const title = payload.notification?.title ?? payload.data?.title ?? 'Litorama';
            const body = payload.notification?.body ?? payload.data?.body ?? '';
            const data = (payload.data ?? {}) as unknown as NotificationPayload;

            // Installed iOS routes push delivery through the service worker.
            try {
                if ('Notification' in window && Notification.permission === 'granted') {
                    const options = {
                        body,
                        data,
                        icon: '/icons/notification-icon-192.png',
                        badge: '/icons/notification-badge-96.png',
                        tag: data.type || 'litorama',
                    };
                    void navigator.serviceWorker.getRegistration('/').then(registration => {
                        if (registration) {
                            return registration.showNotification(title, options);
                        }
                        const notification = new Notification(title, options);
                        notification.onclick = () => {
                            handleNotificationTap(data);
                            notification.close();
                        };
                    }).catch(() => {});
                }
            } catch {
                // iOS disallows foreground Notification; ignore the error.
            }
        };

        const onServiceWorkerMessage = (event: MessageEvent) => {
            if (event.data?.type === 'HUELLA_PUSH_MESSAGE') {
                showPayload(event.data.payload);
            }
        };
        navigator.serviceWorker?.addEventListener?.('message', onServiceWorkerMessage);

        if (props.pushGranted && getPushAvailability() === 'supported') {
            void isMessagingSupported().then((supported) => {
                if (!supported || !mounted) {
                    return;
                }
                unsubscribe = onForegroundMessage(showPayload);
            });
        }

        return () => {
            mounted = false;
            unsubscribe();
            navigator.serviceWorker?.removeEventListener?.('message', onServiceWorkerMessage);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [props.pushGranted]);

    return (<View/>)
}
