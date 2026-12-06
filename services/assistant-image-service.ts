import {ImageManipulator, SaveFormat} from "expo-image-manipulator";
import {TemporalImage} from "@/utils/types/shared-types";

// Image recognition models downscale their input, so larger photos only add upload and processing time
export const MAX_ANALYSIS_IMAGE_SIDE = 2048;
const ANALYSIS_JPEG_QUALITY = 0.8;

function getBase64ByteSize(base64: string) {
    const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
    return Math.floor(base64.length * 3 / 4) - padding;
}

// Downscales and re-encodes the image as JPEG so the assistant request stays fast.
// Falls back to the original image if processing fails.
export async function optimizeImageForAnalysis(image: TemporalImage): Promise<TemporalImage> {
    try {
        // Rendered dimensions already account for the EXIF orientation
        const loaded = await ImageManipulator.manipulate(image.uri).renderAsync();
        const resize = Math.max(loaded.width, loaded.height) > MAX_ANALYSIS_IMAGE_SIDE;
        const context = ImageManipulator.manipulate(loaded);
        if (resize) {
            context.resize(loaded.width >= loaded.height
                ? {width: MAX_ANALYSIS_IMAGE_SIDE}
                : {height: MAX_ANALYSIS_IMAGE_SIDE});
        }
        const rendered = await context.renderAsync();
        const result = await rendered.saveAsync({
            base64: true,
            compress: ANALYSIS_JPEG_QUALITY,
            format: SaveFormat.JPEG,
        });
        if (!result.base64) {
            return image;
        }

        const byteSize = getBase64ByteSize(result.base64);
        // Re-encoding a small, already compressed image can make it larger
        if (!resize && byteSize >= getBase64ByteSize(image.base64)) {
            return image;
        }

        return {
            ...image,
            uri: result.uri,
            width: result.width,
            height: result.height,
            base64: result.base64,
            byteSize,
            extension: 'jpg',
            mimeType: 'image/jpeg',
        };
    } catch {
        return image;
    }
}
