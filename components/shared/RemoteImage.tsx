import {Image, ImageProps, ImageSource} from 'expo-image';
import {imageBlur} from '@/utils/resources';

/** expo-image wrapper for remote images: cache, blurhash placeholder and fade-in. */
export interface RemoteImageProps extends Omit<ImageProps, 'source' | 'placeholder'> {
    source: ImageSource | string | undefined | null;
    /** Blurhash string for the placeholder. Defaults to imageBlur(). Pass null to disable. */
    blurhash?: string | null;
    /** Fade-in duration in ms. Default: 250. Pass null to disable. */
    fadeInMs?: number | null;
}

const DEFAULT_TRANSITION = 250;

export default function RemoteImage({
    source,
    blurhash = imageBlur(),
    fadeInMs = DEFAULT_TRANSITION,
    contentFit = 'cover',
    placeholderContentFit = 'cover',
    cachePolicy = 'memory-disk',
    ...rest
}: RemoteImageProps) {
    const placeholder = blurhash ? {blurhash} : undefined;
    const transition = fadeInMs == null ? null : fadeInMs;
    const resolvedSource = typeof source === 'string' ? {uri: source} : source ?? undefined;

    return (
        <Image
            source={resolvedSource}
            placeholder={placeholder}
            placeholderContentFit={placeholderContentFit}
            contentFit={contentFit}
            cachePolicy={cachePolicy}
            transition={transition}
            {...rest}
        />
    );
}
