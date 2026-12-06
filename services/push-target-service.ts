import {account} from "@/appwrite-client";
import {clearUserPushTarget, findUserData} from "@/services/data-service";

// Deletes the push target bound to this device (matched by its FCM token) so the next
// account can register the same token. UserData.targetId is cleared only if it points to it.
export async function releaseDevicePushTarget(identifier: string): Promise<void> {
    try {
        const user = await account.get();
        const target = user.targets?.find((t: { $id: string, identifier: string }) => t.identifier === identifier);
        if (!target) {
            return;
        }
        await account.deletePushTarget({targetId: target.$id});
        const data = await findUserData(user.$id);
        if (data?.targetId === target.$id) {
            await clearUserPushTarget(user.$id);
        }
    } catch {
        // Best effort: the session deletion removes the target anyway.
    }
}

// Push targets die with their session, so the stored targetId is cleared before replacing
// an anonymous session.
export async function clearAnonymousPushTarget(): Promise<void> {
    try {
        const [session, user] = await Promise.all([
            account.getSession({sessionId: 'current'}),
            account.get(),
        ]);
        if (session.provider !== 'anonymous') {
            return;
        }
        const data = await findUserData(user.$id);
        if (data?.targetId) {
            await clearUserPushTarget(user.$id);
        }
    } catch {
        // Best effort: a leftover targetId is repaired on the next push attempt.
    }
}
