import {Platform} from 'react-native';

import {RemoteImageSource} from "@/utils/types/database";

const mediaService = Platform.OS === 'web'
    ? require('./assistant-media-service.web')
    : require('./assistant-media-service.native');

export const launchFilePicker = mediaService.launchFilePicker;
export const launchCamera = mediaService.launchCamera;
export const convertImageFile = mediaService.convertImageFile;
export const prepareImageForManipulation: (source : RemoteImageSource) => Promise<string> = mediaService.prepareImageForManipulation;
