import * as Appwrite from 'appwrite';

type UploadableFile = {
    name : string,
    type : string,
    size : number,
    uri : string,
} | File;

const APPWRITE_ENDPOINT = process.env.EXPO_PUBLIC_APPWRITE_ENDPOINT ?? 'http://localhost/v1';
const APPWRITE_PROJECT_ID = process.env.EXPO_PUBLIC_APPWRITE_PROJECT_ID ?? '';

export const {ExecutionMethod, ID, OAuthProvider, Query} = Appwrite;

export const client = new Appwrite.Client();

client
    .setEndpoint(APPWRITE_ENDPOINT)
    .setProject(APPWRITE_PROJECT_ID);

export const account = new Appwrite.Account(client);
export const tablesDb = new Appwrite.TablesDB(client);
const rawStorage = new Appwrite.Storage(client);
export const functions = new Appwrite.Functions(client);

async function getStorageFile(file : UploadableFile) {
    if (file instanceof File) {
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
        return new URL(rawStorage.getFileView({
            bucketId,
            fileId,
            token,
        }));
    },
};
