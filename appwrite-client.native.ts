import * as Appwrite from 'react-native-appwrite';

type UploadableFile = {
    name : string,
    type : string,
    size : number,
    uri : string,
};

const APPWRITE_ENDPOINT = process.env.EXPO_PUBLIC_APPWRITE_ENDPOINT ?? 'http://localhost/v1';
const APPWRITE_PROJECT_ID = process.env.EXPO_PUBLIC_APPWRITE_PROJECT_ID ?? '';
const APPWRITE_PLATFORM = process.env.EXPO_PUBLIC_APPWRITE_PLATFORM ?? 'ar.com.litorama';

export const {ExecutionMethod, ID, OAuthProvider, Query} = Appwrite;

export const client = new Appwrite.Client();

client
    .setEndpoint(APPWRITE_ENDPOINT)
    .setProject(APPWRITE_PROJECT_ID)
    .setPlatform(APPWRITE_PLATFORM);

export const account = new Appwrite.Account(client);
export const tablesDb = new Appwrite.TablesDB(client);
const rawStorage = new Appwrite.Storage(client);
export const functions = new Appwrite.Functions(client);

export const storage = {
    createFile(params : {
        bucketId : string,
        fileId : string,
        file : UploadableFile,
    }) {
        return rawStorage.createFile(params);
    },
    deleteFile(params : {
        bucketId : string,
        fileId : string,
    }) {
        return rawStorage.deleteFile(params);
    },
    getFileViewURL(bucketId : string, fileId : string, token? : string) : URL {
        return rawStorage.getFileViewURL(bucketId, fileId, token);
    },
};
