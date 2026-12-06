import {ImageManipulator, SaveFormat} from 'expo-image-manipulator';
import {MAX_ANALYSIS_IMAGE_SIDE, optimizeImageForAnalysis} from '@/services/assistant-image-service';
import {TemporalImage} from '@/utils/types/shared-types';

jest.mock('expo-image-manipulator', () => ({
    ImageManipulator: {manipulate: jest.fn()},
    SaveFormat: {JPEG: 'jpeg', PNG: 'png'},
}));

const mockManipulate = ImageManipulator.manipulate as jest.Mock;

// 'A'.repeat(n) decodes to n * 3/4 bytes
const base64OfBytes = (bytes: number) => 'A'.repeat(bytes / 3 * 4);

const image: TemporalImage = {
    uri: 'file:///photo.png',
    title: 'photo',
    width: 4000,
    height: 3000,
    base64: base64OfBytes(6_000_000),
    byteSize: 6_000_000,
    extension: 'png',
    mimeType: 'image/png',
};

// First manipulate() loads the image; the second resizes and encodes it
function setup(loaded: {width: number, height: number}, saved: {width: number, height: number, base64?: string}) {
    const context = {resize: jest.fn(), renderAsync: jest.fn()};
    const saveAsync = jest.fn().mockResolvedValue({uri: 'file:///optimized.jpg', ...saved});
    context.renderAsync.mockResolvedValue({width: saved.width, height: saved.height, saveAsync});
    mockManipulate
        .mockReturnValueOnce({renderAsync: jest.fn().mockResolvedValue(loaded)})
        .mockReturnValueOnce(context);
    return {context, saveAsync};
}

beforeEach(() => {
    jest.resetAllMocks();
});

describe('optimizeImageForAnalysis', () => {
    it('downscales a landscape photo by width and re-encodes it as JPEG', async () => {
        const {context, saveAsync} = setup({width: 4000, height: 3000}, {width: 2048, height: 1536, base64: base64OfBytes(600_000)});
        const result = await optimizeImageForAnalysis(image);

        expect(context.resize).toHaveBeenCalledWith({width: MAX_ANALYSIS_IMAGE_SIDE});
        expect(saveAsync).toHaveBeenCalledWith({base64: true, compress: 0.8, format: SaveFormat.JPEG});
        expect(result).toEqual({
            ...image,
            uri: 'file:///optimized.jpg',
            width: 2048,
            height: 1536,
            base64: base64OfBytes(600_000),
            byteSize: 600_000,
            extension: 'jpg',
            mimeType: 'image/jpeg',
        });
    });

    it('downscales a portrait photo by height using the rendered orientation', async () => {
        const {context} = setup({width: 3000, height: 4000}, {width: 1536, height: 2048, base64: base64OfBytes(600_000)});
        await optimizeImageForAnalysis(image);
        expect(context.resize).toHaveBeenCalledWith({height: MAX_ANALYSIS_IMAGE_SIDE});
    });

    it('re-encodes a small image without resizing when that makes it lighter', async () => {
        const small = {...image, width: 1200, height: 900};
        const {context} = setup({width: 1200, height: 900}, {width: 1200, height: 900, base64: base64OfBytes(300_000)});
        const result = await optimizeImageForAnalysis(small);
        expect(context.resize).not.toHaveBeenCalled();
        expect(result.byteSize).toBe(300_000);
        expect(result.mimeType).toBe('image/jpeg');
    });

    it('keeps a small image that re-encoding would not make lighter', async () => {
        const small = {...image, width: 1200, height: 900, base64: base64OfBytes(300_000), byteSize: 300_000};
        setup({width: 1200, height: 900}, {width: 1200, height: 900, base64: base64OfBytes(450_000)});
        await expect(optimizeImageForAnalysis(small)).resolves.toBe(small);
    });

    it('falls back to the original image when processing fails', async () => {
        mockManipulate.mockReturnValueOnce({renderAsync: jest.fn().mockRejectedValue(new Error('decode failed'))});
        await expect(optimizeImageForAnalysis(image)).resolves.toBe(image);
    });

    it('falls back to the original image when no base64 is produced', async () => {
        setup({width: 4000, height: 3000}, {width: 2048, height: 1536});
        await expect(optimizeImageForAnalysis(image)).resolves.toBe(image);
    });
});
