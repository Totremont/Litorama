import {account, tablesDb} from "@/appwrite-client";
import {getLoggedInUser} from "@/services/auth-service";
import {appwriteProjectIds, tableIds} from "@/utils/appwrite";

export async function requestAccountRemoval(): Promise<boolean> {
    const user = await getLoggedInUser();
    const updated = await tablesDb.updateRow({
        databaseId: appwriteProjectIds.DATABASE_ID,
        tableId: tableIds.USER_DATA,
        rowId: user.id,
        data: {pendingRemoval: true, targetId: null}
    });
    if (updated?.pendingRemoval !== true) {
        throw new Error('Account removal request was not stored.');
    }
    return closeAccountSessions();
}

export async function closeAccountSessions(): Promise<boolean> {
    try {
        await account.deleteSessions();
        return true;
    } catch (_) {
        return false;
    }
}
