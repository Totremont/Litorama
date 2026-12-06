import * as ImagePicker from 'expo-image-picker';
import {ImagePickerResult} from 'expo-image-picker';
import {TemporalImage} from "@/utils/types/shared-types";
import {RemoteImageSource} from "@/utils/types/database";
import {File, Paths} from "expo-file-system";

export async function prepareImageForManipulation(source : RemoteImageSource) : Promise<string> {
    if(!source.headers) {
        return source.uri;
    }

    const fileId = /\/files\/([^/]+)/.exec(source.uri)?.[1] ?? Date.now().toString();
    const destination = new File(Paths.cache, `assistant-${fileId}.img`);
    const file = await File.downloadFileAsync(source.uri, destination, {
        headers: source.headers,
        idempotent: true,
    });
    return file.uri;
}

export async function launchFilePicker() {
    const permission = await ImagePicker.getMediaLibraryPermissionsAsync();
    if (!permission.granted) {
        return null;
    }
    return await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.8,
        base64: true,
        selectionLimit : 1,
    });
}

export async function launchCamera() {
    const permission = await ImagePicker.getCameraPermissionsAsync();
    if (!permission.granted) {
        return null;
    }
    return await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.8,
        base64: true,
        selectionLimit : 1,
    });
}

export function convertImageFile(result : ImagePickerResult) : TemporalImage | null {
    if((result.canceled || !result.assets.length)) {
        return null;
    }
    const asset = result.assets[0];
    const filepath = asset.uri.split('/').pop()!;
    const title = asset.fileName?.split('.').at(0) ?? 'sin_titulo';
    const extension = filepath.split('.').pop() ?? 'jpg';

    return {
        uri : asset.uri,
        title,
        extension,
        byteSize : asset.fileSize,
        width : asset.width,
        height : asset.height,
        mimeType : asset.mimeType ?? 'image/' + extension,
        base64 : asset.base64!
    }
}
