type AppwriteModule = typeof import("./node_modules/appwrite/types/index");
const Appwrite = require("./node_modules/appwrite/dist/cjs/sdk.js") as AppwriteModule;

export const Account = Appwrite.Account;
export const Client = Appwrite.Client;
export const ExecutionMethod = Appwrite.ExecutionMethod;
export const Functions = Appwrite.Functions;
export const ID = Appwrite.ID;
export const OAuthProvider = Appwrite.OAuthProvider;
export const Query = Appwrite.Query;
export const Storage = Appwrite.Storage;
export const TablesDB = Appwrite.TablesDB;

export default Appwrite;
