import * as ImagePicker from 'expo-image-picker';
import {ImagePickerAsset, ImagePickerResult} from 'expo-image-picker';
import {TemporalImage} from "@/utils/types/shared-types";
import {RemoteImageSource} from "@/utils/types/database";

const extensionByMimeType: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
};

function normalizeMimeType(mimeType?: string | null) {
    if (mimeType === 'image/jpg') {
        return 'image/jpeg';
    }
    return mimeType?.toLowerCase() ?? '';
}

function readDataUrl(blob: Blob) {
    return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
            if (typeof reader.result === 'string') {
                resolve(reader.result);
                return;
            }
            reject(new Error('Unable to read the selected image'));
        };
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
    });
}

export async function prepareImageForManipulation(source : RemoteImageSource) : Promise<string> {
    if(!source.headers) {
        return source.uri;
    }

    const response = await fetch(source.uri, {headers: source.headers});
    if(!response.ok) {
        throw new Error(`Unable to download image: ${response.status}`);
    }
    return readDataUrl(await response.blob());
}

function parseDataUrl(dataUrl: string) {
    const match = /^data:([^;,]+);base64,(.+)$/i.exec(dataUrl);
    if (!match) {
        return null;
    }
    return {
        mimeType: normalizeMimeType(match[1]),
        base64: match[2],
    };
}

async function getImageData(asset: ImagePickerAsset) {
    if (asset.base64?.length) {
        return {
            mimeType: normalizeMimeType(asset.mimeType || asset.file?.type)
                || parseDataUrl(asset.base64)?.mimeType
                || 'image/jpeg',
            base64: asset.base64.replace(/^data:[^;,]+;base64,/i, ''),
        };
    }

    let blob: Blob;
    if (asset.file) {
        blob = asset.file;
    } else {
        blob = await fetch(asset.uri).then(response => response.blob());
    }
    return parseDataUrl(await readDataUrl(blob));
}

export async function launchFilePicker() {
    return await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.8,
        base64: true,
        selectionLimit : 1,
    });
}

export async function launchCamera() {
    try {
        return await ImagePicker.launchCameraAsync({
            mediaTypes: ['images'],
            cameraType: ImagePicker.CameraType.back,
            base64: true,
            allowsMultipleSelection: false,
        });
    } catch {
        return null;
    }
}

export async function convertImageFile(result : ImagePickerResult) : Promise<TemporalImage | null> {
    if((result.canceled || !result.assets.length)) {
        return null;
    }

    const asset = result.assets[0];
    const imageData = await getImageData(asset);
    if (!imageData?.base64.length) {
        return null;
    }

    const mimeType = normalizeMimeType(imageData.mimeType);
    const extension = extensionByMimeType[mimeType];
    if (!extension) {
        return null;
    }

    const fileName = asset.file?.name ?? asset.fileName ?? 'sin_titulo';
    const title = fileName.replace(/\.[^.]+$/, '') || 'sin_titulo';

    return {
        uri : asset.uri,
        title,
        extension,
        byteSize : asset.file?.size ?? asset.fileSize,
        width : asset.width,
        height : asset.height,
        mimeType,
        base64: imageData.base64,
    };
}
