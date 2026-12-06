import {useCallback, useEffect,} from 'react';
import {Platform, View} from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import {EventSubscription, NotificationResponse} from 'expo-notifications';
import {getLoggedInUser} from "@/services/auth-service";
import {findUserData, updateUserData} from "@/services/data-service";
import {account, ID} from "@/appwrite-client";
import {notifications} from "@/utils/resources";
import {UserData} from "@/utils/types/database";
import {MapViewerQueryParams} from "@/app/(tabs)/map";
import {NotificationPayload, NotificationType} from "@/utils/types/shared-types";
import {routes} from "@/utils/react";
import {useRouter} from "expo-router";
import i18n from "@/i18n";

Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
    }),
});

async function registerForPushNotifications() {
    if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync(notifications.CHANNEL_ID, {
            name: i18n.t('app.notificationChannel.name'),
            description: i18n.t('app.notificationChannel.description'),
            importance: Notifications.AndroidImportance.HIGH,
            vibrationPattern: [0, 250, 250, 250],
            lightColor: '#003e36',
        });
    }

    if (Device.isDevice) {
        const result = await Notifications.getPermissionsAsync();
        let data: UserData | null = null;
        if (result.granted) {
            try {
                data = await getLoggedInUser().then(u => findUserData(u.id));
                const token = await Notifications.getDevicePushTokenAsync();
                if (token) {
                    if (data!.targetId) {
                        await account.updatePushTarget({
                            targetId: data!.targetId,
                            identifier: token.data
                        });

                    } else {
                        const targetId = ID.unique();
                        await account.createPushTarget({
                            targetId,
                            identifier: token.data
                        });
                        data!.targetId = targetId;
                        await updateUserData(data!);
                    }
                    return true;
                } else {
                    return false;
                }
            } catch {
                if (data && data.targetId) {
                    const targetId = data.targetId;
                    data.targetId = null;
                    const result = await updateUserData(data);
                    if (result) {
                        await account.deletePushTarget({
                            targetId: targetId
                        });
                    }
                }
                return false;
            }
        } else {
            return false;
        }
    } else {
        return false;
    }
}

export interface NotificationHandlerProps {
    pushGranted: boolean
}

export default function NotificationHandler(props: NotificationHandlerProps) {
    const router = useRouter();

    const handleNotificationTap = useCallback((response: NotificationResponse) => {
        try {
            const payload = response.notification.request.content.data;
            if (payload) {
                const data = payload as NotificationPayload;
                switch (data.type) {
                    case NotificationType.NEWS:
                        router.push(routes.HOME);
                        break;
                    case NotificationType.EVENTS:
                    case NotificationType.POWER_OUTAGES:
                    case NotificationType.ECOPUNTOS:
                        router.push({
                            pathname: routes.MAP,
                            params: {itemId: data.mapId, filterTypes : data.mapTypes} as MapViewerQueryParams
                        });
                        break;
                }
            }
        } catch {
        }
    }, [router]);

    useEffect(() => {
        let responseListener: EventSubscription | null = null;
        registerForPushNotifications().then((available) => {
            if (!available) {
                return;
            }
            const lastResponse = Notifications.getLastNotificationResponse();
            if (lastResponse) {
                handleNotificationTap(lastResponse);
            }

            responseListener = Notifications.addNotificationResponseReceivedListener(response => {
                handleNotificationTap(response);
            });
        })

        return () => {
            if (responseListener != null) {
                responseListener.remove();
            }
        };
    }, [props.pushGranted, handleNotificationTap]);

    return (<View/>)
}
