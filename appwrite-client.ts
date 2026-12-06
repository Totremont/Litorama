import {Platform} from 'react-native';

type UploadableFile = {
    name : string,
    type : string,
    size : number,
    uri : string,
} | File;

const rawSdk = Platform.OS === 'web'
    ? require('appwrite')
    : require('react-native-appwrite');

const sdk = rawSdk?.Client
    ? rawSdk
    : rawSdk?.default?.Client
        ? rawSdk.default
        : rawSdk;

const {Account, Client, ExecutionMethod, Functions, ID, OAuthProvider, Query, Storage, TablesDB} = sdk;

const APPWRITE_ENDPOINT = process.env.EXPO_PUBLIC_APPWRITE_ENDPOINT ?? 'http://localhost/v1';
const APPWRITE_PROJECT_ID = process.env.EXPO_PUBLIC_APPWRITE_PROJECT_ID ?? '';
const APPWRITE_PLATFORM = process.env.EXPO_PUBLIC_APPWRITE_PLATFORM ?? 'ar.com.litorama';

export {ExecutionMethod, ID, OAuthProvider, Query};

export const client = new Client();

client
    .setEndpoint(APPWRITE_ENDPOINT)
    .setProject(APPWRITE_PROJECT_ID);

if (Platform.OS !== 'web' && typeof client.setPlatform === 'function') {
    client.setPlatform(APPWRITE_PLATFORM);
}

export const account = new Account(client);
export const tablesDb = new TablesDB(client);
const rawStorage = new Storage(client);
export const functions = new Functions(client);

async function getStorageFile(file : UploadableFile) {
    if (Platform.OS !== 'web' || file instanceof File) {
        return file;
    }

    const response = await fetch(file.uri);
    const blob = await response.blob();
    return new File([blob], file.name, {
        type : file.type || blob.type || 'application/octet-stream',
    });
}

export const storage = {
    async createFile(params : {
        bucketId : string,
        fileId : string,
        file : UploadableFile,
    }) {
        return rawStorage.createFile({
            ...params,
            file : await getStorageFile(params.file),
        });
    },
    deleteFile(params : {
        bucketId : string,
        fileId : string,
    }) {
        return rawStorage.deleteFile(params);
    },
    getFileViewURL(bucketId : string, fileId : string, token? : string) : URL {
        if (typeof rawStorage.getFileViewURL === 'function') {
            return rawStorage.getFileViewURL(bucketId, fileId, token);
        }

        return rawStorage.getFileView({
            bucketId,
            fileId,
            token,
        });
    },
};
