
// The app will not be able to recover from this error. It must be restarted.
export class UnrecoverableError extends Error {}

// The app can recover from this error. It must give the option to retry or go to a certain route.
export class RecoverableError extends Error {}

// Thrown when you are inside the app without a user. Must redirect to login
export class LoggedUserNotFoundError extends RecoverableError {}

export class UserDataNotFoundError extends RecoverableError {}

// The account cannot function: its user data could not be verified or created.
export class UserDataCreationError extends RecoverableError {}

export class AccountPendingRemovalError extends RecoverableError {}

export class AccountBlockedError extends RecoverableError {}

export function isUnauthorizedError(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 401;
}

export function isBlockedAccountError(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'type' in error && error.type === 'user_blocked';
}

export function parseOAuthError(value: string | null): Error | null {
    if (!value) {
        return null;
    }
    try {
        const parsed = JSON.parse(value);
        if (isBlockedAccountError(parsed)) {
            return new AccountBlockedError();
        }
    } catch (_) {}
    return new Error('OAuth authentication failed.');
}

// Thrown when an entity cannot be parsed.
export class EntityParsingError extends UnrecoverableError {}



