import {AuthUser} from "@/utils/types/shared-types";
import {OAuthProvider} from "@/appwrite-client";
import {account, tablesDb} from "@/appwrite-client";
import {
    AccountBlockedError,
    AccountPendingRemovalError,
    isBlockedAccountError,
    isUnauthorizedError,
    LoggedUserNotFoundError,
    parseOAuthError,
    UserDataCreationError,
    UserDataNotFoundError
} from "@/utils/exceptions/exceptions";
import {appwriteProjectIds, tableIds} from "@/utils/appwrite";
import {createInitialUserData, findUserData} from "@/services/data-service";
import {clearAnonymousPushTarget, releaseDevicePushTarget} from "@/services/push-target-service";
import {deleteWebPushToken, getExistingWebPushToken} from "@/services/firebase-client.web";

const PUSH_RELEASE_TIMEOUT_MS = 4000;
const DELETE_SESSION_TIMEOUT_MS = 10000;

// Deletes this browser's push target and FCM token so the next account gets a fresh identifier.
async function releaseSessionPushTarget(): Promise<void> {
    try {
        const token = await getExistingWebPushToken();
        if (token) {
            await releaseDevicePushTarget(token);
        }
        await deleteWebPushToken();
    } catch {
        // Best effort: session teardown continues regardless.
    }
}

// Closes the current session, releasing the push binding first. Each step is bounded because
// Firebase token operations can stall forever in iOS standalone PWAs.
export async function closeCurrentSession(): Promise<void> {
    await Promise.race([
        releaseSessionPushTarget(),
        new Promise<void>((resolve) => setTimeout(resolve, PUSH_RELEASE_TIMEOUT_MS)),
    ]);
    await Promise.race([
        account.deleteSession({sessionId: 'current'}),
        new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('deleteSession timed out')), DELETE_SESSION_TIMEOUT_MS)),
    ]);
}

async function consumeOAuthRedirect() {
    const url = new URL(window.location.href);
    const oauthError = parseOAuthError(url.searchParams.get('error'));
    if (oauthError) {
        url.searchParams.delete('error');
        url.searchParams.delete('secret');
        url.searchParams.delete('userId');
        window.history.replaceState({}, document.title, url.toString());
        throw oauthError;
    }
    const secret = url.searchParams.get('secret');
    const userId = url.searchParams.get('userId');

    if (!secret || !userId) {
        return false;
    }

    const wasAnonymousSession = await isCurrentSessionAnonymous();

    try {
        await account.createSession({
            userId,
            secret,
        });
    }
    catch (error) {
        if (!wasAnonymousSession || !isSessionAlreadyActiveError(error)) {
            throw error;
        }

        await releaseSessionPushTarget();
        await clearAnonymousPushTarget();
        await account.deleteSession({
            sessionId : 'current',
        });
        await account.createSession({
            userId,
            secret,
        });
    }

    url.searchParams.delete('secret');
    url.searchParams.delete('userId');
    window.history.replaceState({}, document.title, url.toString());
    return true;
}

export async function getLoggedInUser() : Promise<AuthUser> {
    try {
        await consumeOAuthRedirect();
        const [user, isAnonymous] = await Promise.all([
            account.get(),
            isCurrentSessionAnonymous(),
        ]);
        return convertUser(user, isAnonymous);
    }
    catch (error) {
        if (isBlockedAccountError(error)) {
            throw new AccountBlockedError();
        }
        if (isUnauthorizedError(error)) {
            throw new LoggedUserNotFoundError();
        }
        throw error;
    }
}

export async function isCurrentSessionAnonymous(): Promise<boolean> {
    try {
        const session = await account.getSession({sessionId: 'current'});
        return session.provider === 'anonymous';
    }
    catch (_) {
        return false;
    }
}

export async function signInAsAnonymous(replaceCurrentSession: boolean = false): Promise<AuthUser | null> {
    try {
        if (replaceCurrentSession) {
            await releaseSessionPushTarget();
            await clearAnonymousPushTarget();
            await account.deleteSession({sessionId: 'current'});
        }
        await account.createAnonymousSession();
        return getLoggedInUser();
    } catch (e) {
        if (e instanceof AccountBlockedError || e instanceof AccountPendingRemovalError) {
            throw e;
        }
        if (isBlockedAccountError(e)) {
            throw new AccountBlockedError();
        }
        console.error(e);
        return null;
    }
}

export async function startLoginProcess(redirectPath: string = 'login') : Promise<AuthUser | null> {
    try {
        const sanitizedPath = redirectPath.replace(/^\//, '');
        // Use the current origin so the OAuth redirect returns to the same host
        const redirectUrl = `${window.location.origin}/${sanitizedPath}`;
        account.createOAuth2Token({
            provider: OAuthProvider.Google,
            success: redirectUrl,
            failure: redirectUrl,
            scopes: ['openid', 'profile', 'email']
        });

        return await new Promise<AuthUser | null>(() => {});
    }
    catch (e) {
        if (e instanceof AccountBlockedError || e instanceof AccountPendingRemovalError) {
            throw e;
        }
        if (isBlockedAccountError(e)) {
            throw new AccountBlockedError();
        }
        return null;
    }
}

function isSessionAlreadyActiveError(error: unknown): boolean {
    if (typeof error !== 'object' || error === null || !('message' in error)) {
        return false;
    }

    const message = String(error.message).toLowerCase();
    return message.includes('session is active');
}

export function convertUser(user : {
    $id : string,
    name? : string,
    email? : string,
    $createdAt : string,
    prefs? : {
        picture? : string,
    },
}, isAnonymous: boolean = false) : AuthUser {
    return {
        id : user.$id,
        name : user.name ? user.name : 'Anonimo',
        email : user.email,
        isAnonymous,
        creationDate : user.$createdAt,
        photoURL : user.prefs?.picture,
    }
}

export async function createUserData(user: AuthUser) {
    try {
        const userData = await findUserData(user.id);
        if (userData?.pendingRemoval === true) {
            throw new AccountPendingRemovalError();
        }
    } catch (error) {
        if (!(error instanceof UserDataNotFoundError)) {
            throw error instanceof AccountPendingRemovalError ? error : new UserDataCreationError();
        }
        try {
            await tablesDb.createRow({
                databaseId: appwriteProjectIds.DATABASE_ID,
                tableId: tableIds.USER_DATA,
                rowId: user.id,
                data: createInitialUserData(user.id),
            });
        } catch {
            throw new UserDataCreationError();
        }
    }
}
