import {
    AppWritePoint,
    City,
    ProductId,
    NewCategory,
    Recyclable,
    RecyclableType,
    Time,
    WeekDay, PickUps, ZoneScheduleType,
} from "@/utils/types/shared-types";

// Common interface for all database stored types
export type Identifiable = {
    $id : string,
    $createdAt : string,
    $updatedAt : string,
}

// Should be used to create collection types without the id,
// since that field is not part of the stored type.
export type AppwriteUploadType<T> = Omit<T, keyof Identifiable>

// Catalog product stored in Appwrite (table `product`); $id matches the ProductType enum key.
export type Product = Identifiable & {
    name : string,
    category : Recyclable,
    description : string,
    recyclability : RecyclableType,
    impact : string[],
    tips : string[],
    picture : string,
    recyclingProcess : RecyclingProcess | null,
}

// Persisted RecyclingProcess: one row per Recyclable ($id = enum key). Steps are
// stored as JSON-serialized strings and parsed to RecyclingStep[] on read.
export type RecyclingProcess = Identifiable & {
    type : Recyclable,
    steps : RecyclingStep[] // Will store a String in Appwrite
}

// Not stored as separate table. JSON parse is required to convert to RecyclingStep from String.
export type RecyclingStep = {
    step : number,
    title: string,
    emojies: string[],
    description: string[]
}

export type Prediction = Identifiable & {
    product : Product,
    boxes : BoundingBox[]
}

export type Zone = Identifiable & {
    name : string,
    city : City,
    polygon: AppWritePoint[][],
    center : AppWritePoint,
    scheduleType : ZoneScheduleType,
    schedule : WeekDay[],
    pickups : PickUps[],
    startTime : Time,
    endTime : Time,
}

export type PowerOutage = Identifiable & {
    polygon: AppWritePoint[][] | null,
    center : AppWritePoint | null,
    name : string,
    source : string | null,
    addresses : string[],
    rawAddresses : string[]
    city : City,
    reason : string | null,
    // Whether the given values define a street boundary, named area, street segment, or unknown
    zoneType: OutageZoneType | null,
    // How the geometry was determined (OSM area, street intersections, triangulated, etc.)
    geometryMethod: OutageGeometryMethod | null,
    startDate : number,
    endDate : number,
}

export enum OutageZoneType {
    STREET_BOUNDARY = 'STREET_BOUNDARY',
    NAMED_AREA = 'NAMED_AREA',
    STREET_SEGMENT = 'STREET_SEGMENT',
    UNKNOWN = 'UNKNOWN',
}

export enum OutageGeometryMethod {
    OSM_AREA = 'OSM_AREA',
    STREET_INTERSECTIONS = 'STREET_INTERSECTIONS',
    APPROXIMATE_INTERSECTIONS = 'APPROXIMATE_INTERSECTIONS',
    INFERRED_QUADRILATERAL = 'INFERRED_QUADRILATERAL',
    TRIANGULATED = 'TRIANGULATED',
    BUFFERED_LINE = 'BUFFERED_LINE',
    BUFFERED_POINT = 'BUFFERED_POINT',
    NONE = 'NONE',
}

export type EcoPunto = Identifiable & {
    name : string,
    address : string,
    city : City,
    location : AppWritePoint,
    startTime : Time,
    endTime : Time,
    garbageType : Recyclable[],
    isAutomatic : boolean,
    isLibrary : boolean,
    schedule : WeekDay[],
    isEcoCarga : boolean | null,
}

export type CityNew = Identifiable & {
    date : number,
    title : string,
    normalizedTitle : string,
    summary : string,
    picture : string | null,
    link : string,
    city : City,
    userSave? : UserNew
    categories : NewCategory[],
    eventCount : number | null,
    events : CityNewEvent[] | null,
}

export type CityNewEvent = Identifiable & {
    locations : string[],
    addresses : string[],
    summary : string,
    notification : string | null,
    title : string,
    emoji : string | null,
    startDate : number | null,
    endDate : number | null,
    cityNew : CityNew,
}

export type UserNew = Identifiable & {
    userId : string,
    date : number,
    cityNew : CityNew,
    containsEvents : boolean,
}

export type RemoteImageSource = {
    uri : string,
    headers? : Record<string, string>,
}

export type UserPhoto = Identifiable & {
    userId : string,
    fileId : string,
    date : number,
    width : number,
    height : number,
    predictions : Prediction[],
    categories : Recyclable[],

    // Recomputes discovered products on photo removal without loading relations.
    productIds : ProductId[],
    fileSource? : RemoteImageSource
}

export type Fact = Identifiable & {
    category : Recyclable,
    content : string
}

export type UserData = Identifiable & {
    lastKnownLocation : AppWritePoint | null,
    userId : string,
    targetId : string | null,
    catSubscriptions : NewCategory[],
    citySubscriptions : City[],
    lastCityNewPushDate : number | null,
    notifyNearbyEvents : boolean,
    notifyNearbyOutages : boolean,
    notifyNewData : boolean,
    pendingRemoval? : boolean | null,
    // Unique product keys used to calculate user progress.
    discoveredProductIds : ProductId[],
}

export type BoundingBox = {
    centerX : number | null,
    centerY : number | null,
    width : number | null,
    height : number | null,
}