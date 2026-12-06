import {AuthUser} from "@/utils/types/shared-types";
import {OAuthProvider} from "@/appwrite-client";
import { makeRedirectUri } from 'expo-auth-session'
import * as WebBrowser from 'expo-web-browser';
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
import * as Notifications from 'expo-notifications';

// Deletes this device's push target (matched by its FCM token) so the token is
// freed for the next account on this device.
async function releaseSessionPushTarget(): Promise<void> {
    try {
        const token = await Notifications.getDevicePushTokenAsync();
        if (typeof token?.data === 'string' && token.data) {
            await releaseDevicePushTarget(token.data);
        }
    } catch {
        // Best effort: session teardown continues regardless.
    }
}

// Closes the current session, releasing this device's push binding first.
export async function closeCurrentSession(): Promise<void> {
    await releaseSessionPushTarget();
    await account.deleteSession({sessionId: 'current'});
}

// Returns the user referenced by this auth instance. Throws an error if no user is logged in
export async function getLoggedInUser() : Promise<AuthUser> {
    try {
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
        else throw error;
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

// Sign in using a temporal anonymous user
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
        return null;
    }
}

export async function startLoginProcess(redirectPath: string = 'login') : Promise<AuthUser | null> {
    try {
        const wasAnonymousSession = await isCurrentSessionAnonymous();
        const sanitizedPath = redirectPath.replace(/^\//, '');

        // Create deep link that works across Expo environments
        const deepLink = new URL(makeRedirectUri({
            preferLocalhost: true,
            path : sanitizedPath
        }));
        const scheme = `${deepLink.protocol}//`;

        const loginUrl = account.createOAuth2Token({
            provider: OAuthProvider.Google,
            success: `${deepLink}`,
            failure: `${deepLink}`,
            scopes: ['openid', 'profile', 'email']
        });

        const result = await WebBrowser.openAuthSessionAsync(`${loginUrl}`, scheme);

        if (result.type === 'success' && result.url) {
            const url = new URL(result.url);

            const oauthError = parseOAuthError(url.searchParams.get('error'));
            if (oauthError) {
                throw oauthError;
            }

            const secret = url.searchParams.get('secret');
            const userId = url.searchParams.get('userId');

            if (!secret || !userId) {
                return null;
            }

            try {
                await account.createSession({
                    userId,
                    secret
                });
            }
            catch (error) {
                if (!wasAnonymousSession || !isSessionAlreadyActiveError(error)) {
                    throw error;
                }

                await releaseSessionPushTarget();
                await clearAnonymousPushTarget();
                await account.deleteSession({sessionId: 'current'});
                await account.createSession({
                    userId,
                    secret
                });
            }

            return getLoggedInUser();
        }
        else return null;

    } catch (e) {
        if (e instanceof AccountBlockedError || e instanceof AccountPendingRemovalError) {
            throw e;
        }
        if (isBlockedAccountError(e)) {
            throw new AccountBlockedError();
        }
        console.log(e);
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

/** Create user data if it doesn't exist. Throws an error if it fails */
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
                data: createInitialUserData(user.id)
            });
        } catch {
            throw new UserDataCreationError();
        }
    }
}


