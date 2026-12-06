// Registers web FCM tokens with Appwrite; iOS requires an installed PWA.
// Browser/Firebase plumbing lives in firebase-client.web (leaf module).

import { account, ID } from '@/appwrite-client';
import { getLoggedInUser } from '@/services/auth-service';
import { findUserData, updateUserData } from '@/services/data-service';
import { UserData } from '@/utils/types/database';
import { deleteWebPushToken, getExistingWebPushToken } from '@/services/firebase-client.web';

export {
    getExistingWebPushToken,
    getPushAvailability,
    isMessagingSupported,
    isRunningStandalone,
    onForegroundMessage,
    requestWebPushToken,
} from '@/services/firebase-client.web';
export type { PushAvailability } from '@/services/firebase-client.web';

// Optional FCM provider ID for Appwrite Messaging; when unset, Appwrite uses
// the first configured push provider (same as native).
const FCM_PROVIDER_ID = process.env.EXPO_PUBLIC_APPWRITE_FCM_PROVIDER_ID;

function isMissingTargetError(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 404;
}

function isIdentifierTakenError(error: unknown): boolean {
    if (typeof error !== 'object' || error === null) {
        return false;
    }
    const type = 'type' in error ? String(error.type) : '';
    const message = 'message' in error ? String(error.message).toLowerCase() : '';
    return type.includes('already_exists') || message.includes('already exists');
}

async function storeWebPushTarget(data: UserData, token: string): Promise<boolean> {
    if (data.targetId) {
        try {
            await account.updatePushTarget({
                targetId: data.targetId,
                identifier: token,
            });
            return true;
        } catch (error) {
            if (!isMissingTargetError(error)) {
                throw error;
            }
        }
    }

    const targetId = ID.unique();
    await account.createPushTarget({
        targetId,
        identifier: token,
        ...(FCM_PROVIDER_ID ? { providerId: FCM_PROVIDER_ID } : {}),
    });
    const previousTargetId = data.targetId;
    data.targetId = targetId;
    if (!await updateUserData(data)) {
        data.targetId = previousTargetId;
        await account.deletePushTarget({targetId}).catch(() => {});
        return false;
    }
    return true;
}

/** Registers the FCM token and stores its Appwrite target ID. */
export async function registerWebPushTarget(token: string): Promise<boolean> {
    try {
        const user = await getLoggedInUser();
        const data = await findUserData(user.id);
        try {
            return await storeWebPushTarget(data, token);
        } catch (error) {
            if (!isIdentifierTakenError(error)) {
                throw error;
            }
        }
        // The token is still bound to another account's target (e.g. a session lost without
        // logout); rotating the browser token frees it.
        await deleteWebPushToken();
        const freshToken = await getExistingWebPushToken();
        if (!freshToken || freshToken === token) {
            return false;
        }
        return await storeWebPushTarget(data, freshToken);
    } catch (e) {
        console.warn('[push-web] registerWebPushTarget failed:', JSON.stringify(e));
        return false;
    }
}

/** Unsubscribes the current FCM token and clears the Appwrite push target. */
export async function unregisterWebPush(data: UserData): Promise<boolean> {
    const targetId = data.targetId;
    try {
        if (targetId) {
            await account.deletePushTarget({targetId});
            data.targetId = null;
            if (!await updateUserData(data)) {
                data.targetId = targetId;
                return false;
            }
        }
        await deleteWebPushToken();
        return true;
    } catch (_) {
        data.targetId = targetId;
        // best-effort
        return false;
    }
}
