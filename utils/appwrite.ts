import {AppwritePage, AppWritePoint, LatLng} from "@/utils/types/shared-types";

// Table IDs in AppWrite database
export const tableIds = {
    PRODUCT : 'product',
    ECOPUNTOS : "ecopunto",
    ZONES : "zone",
    FACTS : "fact",
    NEWS : "citynew",
    NEW_EVENTS : 'citynewevent',
    USER_NEW : 'usernew',
    PHOTOS_METADATA : "userphoto",
    PREDICTION : 'prediction',
    POWER_OUTAGES : 'poweroutage',
    USER_DATA : 'userdata'
}

export const appwriteProjectIds = {
    PHOTOS_FOLDER : '/photos',
    DATABASE_ID : process.env.EXPO_PUBLIC_APPWRITE_DATABASE_ID ?? '',
    STORAGE_BUCKET : process.env.EXPO_PUBLIC_APPWRITE_STORAGE_BUCKET_ID ?? ''
}

export function convertToPoint(latLng: LatLng): AppWritePoint {
    return [latLng.longitude, latLng.latitude];
}

export function parsePoints(points : string[]) : AppWritePoint[] {
    return points.map(p => JSON.parse(p));
}

export function parsePoint(point : string) : AppWritePoint {
    return JSON.parse(point);
}

export function convertFromPoint(point: AppWritePoint): LatLng {
    return {
        latitude: point[1],
        longitude: point[0]
    }
}

export function convertFromPointAsString(point : string) : LatLng {
    return convertFromPoint(JSON.parse(point));
}

export function convertFromPoints(points: AppWritePoint[]): LatLng[] {
    return points.map(p => convertFromPoint(p))
}

export function convertFromPointsAsString(points : string[]) : LatLng[] {
    return points.map(p => convertFromPoint(JSON.parse(p)));
}

export function createDefaultPage() : AppwritePage {
    return {
        offset : 0,
        limit : 25
    }
}