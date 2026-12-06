import {
    AppwritePage,
    AppWritePoint,
    City,
    CityNewsFilter,
    CityNewType,
    GarbageType,
    PhotoFilter,
    PickUps,
    ProductId,
    Recyclable,
    Time,
    totalCategories,
    totalCities,
    WeekDay,
} from "@/utils/types/shared-types";
import {account, ID, Query, storage, tablesDb} from "@/appwrite-client";
import {
    AppwriteUploadType,
    BoundingBox,
    CityNew,
    CityNewEvent,
    EcoPunto,
    Identifiable,
    PowerOutage,
    Product,
    Prediction,
    RemoteImageSource,
    UserData,
    UserNew,
    UserPhoto,
    Zone
} from "@/utils/types/database";
import {appwriteProjectIds, tableIds} from "@/utils/appwrite";
import {UserDataNotFoundError} from "@/utils/exceptions/exceptions";

const CITY_NEW_EVENTS_LIMIT = 50;
const POWER_OUTAGES_LIMIT = 20;
const DISCOVERED_PRODUCTS_PAGE_SIZE = 100;
const FILE_ACCESS_JWT_DURATION_S = 15 * 60;
const FILE_ACCESS_JWT_REFRESH_WINDOW = 30 * 1000;

let cachedFileAccessJwt: {value : string, expiresAt : number} | null = null;
let pendingFileAccessJwt: Promise<string> | null = null;

async function getFileAccessJwt() : Promise<string> {
    const now = Date.now();
    if(cachedFileAccessJwt && cachedFileAccessJwt.expiresAt - FILE_ACCESS_JWT_REFRESH_WINDOW > now) {
        return cachedFileAccessJwt.value;
    }

    if(!pendingFileAccessJwt) {
        pendingFileAccessJwt = account.createJWT({duration: FILE_ACCESS_JWT_DURATION_S})
            .then((result : {jwt : string}) => {
                cachedFileAccessJwt = {
                    value: result.jwt,
                    expiresAt: Date.now() + (FILE_ACCESS_JWT_DURATION_S * 1000),
                };
                return result.jwt;
            })
            .finally(() => {
                pendingFileAccessJwt = null;
            });
    }

    const jwtRequest = pendingFileAccessJwt;
    if(!jwtRequest) {
        throw new Error('Unable to create file access JWT');
    }
    return jwtRequest;
}

function getDefaultTime(): Time {
    return {hours: 0, minutes: 0, seconds: 0};
}

function safeParseTime(value: unknown): Time {
    let source = value;
    if (typeof source === 'string') {
        try {
            source = JSON.parse(source);
        } catch {
            return getDefaultTime();
        }
    }

    if (source && typeof source === 'object') {
        const time = source as Record<string, unknown>;
        const hours = Number(time.hours);
        const minutes = Number(time.minutes);
        const seconds = Number(time.seconds);
        if (Number.isFinite(hours) && Number.isFinite(minutes) && Number.isFinite(seconds)) {
            return {hours, minutes, seconds};
        }
    }

    return getDefaultTime();
}

function parseGarbageType(value: unknown): GarbageType {
    if (typeof value === 'string') {
        if (Object.values(GarbageType).includes(value as GarbageType)) {
            return value as GarbageType;
        }
        const normalized = value.toUpperCase();
        if (normalized === 'HUMEDO') {
            return GarbageType.HUMEDO;
        }
        if (normalized === 'SECO') {
            return GarbageType.SECO;
        }
        if (normalized === 'ALL') {
            return GarbageType.ALL;
        }
    }
    return GarbageType.ALL;
}

function safeParsePickups(value: unknown): PickUps[] {
    if (!Array.isArray(value)) {
        return [];
    }

    const parsed = value.map(entry => {
        let source = entry;
        if (typeof source === 'string') {
            try {
                source = JSON.parse(source);
            } catch {
                return null;
            }
        }

        if (!source || typeof source !== 'object') {
            return null;
        }

        const pickup = source as Record<string, unknown>;
        const scheduleSource = Array.isArray(pickup.schedule) ? pickup.schedule : [];
        const schedule = scheduleSource
            .filter(day => typeof day === 'string' && Object.values(WeekDay).includes(day as WeekDay))
            .map(day => day as WeekDay);

        return {
            type: parseGarbageType(pickup.type),
            schedule,
        } as PickUps;
    });

    return parsed.filter((pickup): pickup is PickUps => !!pickup);
}

function parseBoundingBox(value: unknown): BoundingBox | null {
    let source = value;

    if(typeof source === 'string') {
        try {
            source = JSON.parse(source);
        }
        catch {
            return null;
        }
    }

    if(!source || typeof source !== 'object') {
        return null;
    }

    const box = source as Record<string, unknown>;
    const centerX = Number(box.centerX);
    const centerY = Number(box.centerY);
    const width = Number(box.width);
    const height = Number(box.height);

    if(!Number.isFinite(centerX) || !Number.isFinite(centerY) || !Number.isFinite(width) || !Number.isFinite(height)) {
        return null;
    }

    return {
        centerX,
        centerY,
        width,
        height,
    };
}

function hydratePredictionBoxes(prediction: Prediction): Prediction {
    const boxes = Array.isArray(prediction.boxes)
        ? prediction.boxes
            .map(parseBoundingBox)
            .filter((box): box is BoundingBox => !!box)
        : [];

    return {
        ...prediction,
        boxes,
    };
}

function hydrateUserPhotoPredictionBoxes(userPhoto: UserPhoto): UserPhoto {
    const predictions = Array.isArray(userPhoto.predictions)
        ? userPhoto.predictions
            .filter((prediction): prediction is Prediction => !!prediction && typeof prediction === 'object')
            .map(hydratePredictionBoxes)
        : [];

    return {
        ...userPhoto,
        predictions,
    };
}

function getPredictionProductId(prediction : Prediction) : ProductId | null {
    const product = (prediction as unknown as {product? : unknown}).product;
    if(typeof product === 'string') {
        return product as ProductId;
    }
    if(product && typeof product === 'object' && '$id' in product && typeof product.$id === 'string') {
        return product.$id as ProductId;
    }
    return null;
}

async function hydrateUserPhotoProducts(photos : UserPhoto[]) : Promise<UserPhoto[]> {
    const productIds = Array.from(new Set(
        photos.flatMap(photo => photo.predictions
            .map(getPredictionProductId)
            .filter((productId): productId is ProductId => !!productId)
        )
    ));
    if(!productIds.length) {
        return photos;
    }

    const products = await findEntities<Product>(tableIds.PRODUCT, [
        Query.equal('$id', productIds),
        Query.limit(productIds.length),
        Query.select(['*', 'recyclingProcess.*']),
    ]);
    if(!products?.length) {
        return photos;
    }

    const productsById = new Map(products.map(product => [product.$id, product]));
    return photos.map(photo => ({
        ...photo,
        predictions: photo.predictions.map(prediction => {
            const productId = getPredictionProductId(prediction);
            const product = productId ? productsById.get(productId) : undefined;
            return product ? {...prediction, product} : prediction;
        }),
    }));
}

function applyCityNewFilters(queries : string[], filter : CityNewsFilter) {
    if(filter.types.includes(CityNewType.EVENTS_ONLY)) {
        queries.push(
            Query.and(
                [
                    Query.isNotNull('eventCount'),
                    Query.greaterThan('eventCount', 0)
                ]
            )
        );
    }
    if(filter.types.includes(CityNewType.SANTA_FE)) {
        if(!filter.types.includes(CityNewType.SANTO_TOME)) {
            queries.push(Query.equal("city", City.SANTA_FE));
        }
    }
    if(filter.types.includes(CityNewType.SANTO_TOME)) {
        if(!filter.types.includes(CityNewType.SANTA_FE)) {
            queries.push(Query.equal("city", City.SANTO_TOME));
        }
    }
    if(filter.selectedCategories?.length) {
        queries.push(Query.isNotNull("categories"));
        queries.push(Query.contains('categories', filter.selectedCategories))
    }
    if(filter.titleFilter) {
        let cleanFilter = filter.titleFilter.trim();
        cleanFilter = cleanFilter.toLowerCase();
        const words = cleanFilter.split(' ').flatMap(word => word.split(','));
        words.forEach(word => {
            queries.push(Query.contains('normalizedTitle', word))
        })
    }
}

function applyUserPhotoFilters(queries : string[], filter : PhotoFilter) {
    if(!filter.allSelected) {
        if(filter.classFilters?.length) {
            queries.push(Query.isNotNull("categories"));
            queries.push(Query.contains('categories', filter.classFilters))
        }
    }
}

function convertRows<T>(operation : { rows : unknown[] }) : T[] {
    return operation.rows.map(r => JSON.parse(JSON.stringify(r)) as T);
}

function convertRow<T>(row : unknown) : T {
    return JSON.parse(JSON.stringify(row)) as T;
}

// Strictly a save (not update) function; rowId must not exist.
async function saveEntity<T>(tableId : string, entity : AppwriteUploadType<T>) : Promise<T | null>  {

    try {
        const operation = await tablesDb.createRow({
            databaseId: appwriteProjectIds.DATABASE_ID,
            tableId,
            rowId: ID.unique(),
            data: entity
        })

        if (operation) {
            return {
                $id: operation.$id,
                ...convertRow<T>(operation)
            };
        } else return null;
    }
    catch {
        return null;
    }
}

async function updateEntity<T>(tableId: string, entity: T & Identifiable): Promise<T | null> {

    try {
        const operation = await tablesDb.updateRow({
            databaseId: appwriteProjectIds.DATABASE_ID,
            tableId,
            rowId: entity.$id,
            data: entity as AppwriteUploadType<T>
        })

        if (operation) {
            return convertRow<T>(operation);
        }
        else return null;
    } catch {
        return null;
    }
}

async function findEntity<T>(tableId : string, rowId : string) : Promise<T | null>  {
    try {
        const operation = await tablesDb.getRow({
            databaseId: appwriteProjectIds.DATABASE_ID,
            tableId,
            rowId,
        });
        return convertRow<T>(operation);
    }
    catch {
        return null;
    }
}

async function findEntities<T>(tableId : string, queries? : string[]) : Promise<T[] | null>  {
    try {
        const operation = await tablesDb.listRows({
            databaseId: appwriteProjectIds.DATABASE_ID,
            tableId,
            queries : queries ? queries : [Query.limit(50)],
        });

        return convertRows<T>(operation);
    }
    catch {
        return null;
    }
}

function isMissingResourceError(error : unknown) {
    return typeof error === 'object'
        && error !== null
        && 'code' in error
        && error.code === 404;
}

async function removeEntity(collectionName : string, rowId : string, missingIsSuccess = false) : Promise<boolean | null>  {
    try {
        await tablesDb.deleteRow({
            databaseId: appwriteProjectIds.DATABASE_ID,
            tableId: collectionName,
            rowId
        })
        return true;
    } catch (error) {
        if(missingIsSuccess && isMissingResourceError(error)) {
            return true;
        }
        console.log('An error removing entity:', error);
        return null;
    }
}

export function createInitialUserData(userId: string): AppwriteUploadType<UserData> {
    return {
        lastKnownLocation: null,
        userId,
        targetId: null,
        catSubscriptions: totalCategories,
        citySubscriptions: totalCities,
        lastCityNewPushDate: null,
        notifyNearbyEvents: true,
        notifyNearbyOutages: true,
        notifyNewData: true,
        pendingRemoval: false,
        discoveredProductIds: [],
    };
}

export async function findUserData(userId : string) : Promise<UserData> {
    try {
        const operation = await tablesDb.getRow({
            databaseId: appwriteProjectIds.DATABASE_ID,
            tableId: tableIds.USER_DATA,
            rowId: userId,
        });

        return convertRow<UserData>(operation);
    }
    catch (error) {
        if (isMissingResourceError(error)) {
            throw new UserDataNotFoundError();
        }
        throw error;
    }
}

export async function updateUserData(userData : UserData) : Promise<UserData | null> {
    const data = {...userData};
    delete data.pendingRemoval;
    return updateEntity<UserData>(tableIds.USER_DATA, data);
}

export async function updateUserLocation(userId: string, location: AppWritePoint): Promise<boolean> {
    try {
        await tablesDb.updateRow({
            databaseId: appwriteProjectIds.DATABASE_ID,
            tableId: tableIds.USER_DATA,
            rowId: userId,
            data: {lastKnownLocation: location}
        });
        return true;
    } catch {
        return false;
    }
}

export async function clearUserPushTarget(userId: string): Promise<boolean> {
    try {
        await tablesDb.updateRow({
            databaseId: appwriteProjectIds.DATABASE_ID,
            tableId: tableIds.USER_DATA,
            rowId: userId,
            data: {targetId: null}
        });
        return true;
    } catch {
        return false;
    }
}

export async function findZones() : Promise<Zone[] | null>  {
    const items = [];
    if (!items.length) {
        const entities = await findEntities<Zone>(tableIds.ZONES);
        if(entities) {
            items.push(...entities.map(entity => ({
                ...entity,
                startTime: safeParseTime(entity.startTime),
                endTime: safeParseTime(entity.endTime),
                pickups: safeParsePickups(entity.pickups),
            })));
        }
        else return null;
    }

    return items;
}

export async function findEcoPuntos() : Promise<EcoPunto[] | null>  {
    const items = [];
    if (!items.length) {
        const entities = await findEntities<EcoPunto>(tableIds.ECOPUNTOS);
        if(entities) {
            items.push(...entities.map(entity => ({
                ...entity,
                startTime: safeParseTime(entity.startTime),
                endTime: safeParseTime(entity.endTime),
            })));
        }
        else return null;
    }

    return items;
}

// Find CityNews according to page. Also fills CityNew.userSave if user has saved it.
export async function findCityNews(filter : CityNewsFilter) : Promise<CityNew[] | null> {
    const queries = [
        Query.limit(filter.page.limit),
        Query.offset(filter.page.offset),
        Query.select(['*', 'events.*']),
        Query.orderDesc('date')
    ];
    applyCityNewFilters(queries, filter);
    const items = await findEntities<CityNew>(tableIds.NEWS, queries);
    const ids = items?.map(c => c.$id) ?? [];
    if(ids.length) {
        const userNews = await findUserNews(ids, filter.userId ?? '-1');
        if(userNews) {
            items?.forEach(it => {
                const userNew = userNews.find(u => u.cityNew.$id === it.$id);
                if(userNew) {
                    it.userSave = userNew;
                }
            })
        }
    }
    return items;
}

export async function findUserNews(cityNewIds : string[], userId : string) : Promise<UserNew[] | null> {
    const queries = [
        Query.equal('userId', userId ?? '-1'),
        Query.equal('cityNew', cityNewIds),
        Query.orderDesc('date'),
        Query.select(['*', 'cityNew.*'])
    ]
    return findEntities<UserNew>(tableIds.USER_NEW, queries);
}

// Find CityNew by their relationship with UserNew. This method will fill CityNew.userSave with related entity
export async function findCityNewsByUserSave(page : AppwritePage, userId : string, eventsOnly : boolean) : Promise<CityNew[] | null> {
    const queries = [
        Query.limit(page.limit),
        Query.offset(page.offset),
        Query.equal('userId', userId ?? '-1'),
        Query.select(['*', 'cityNew.*', "cityNew.events.*]"]),
        Query.orderDesc('date'),
    ];

    if(eventsOnly) {
        queries.push(Query.equal('containsEvents', true));
    }

    const userNews = await findEntities<UserNew>(tableIds.USER_NEW, queries);
    if(userNews) {
        return userNews.map(u => {
            const cityNew = u.cityNew;
            cityNew.userSave = u;
            return cityNew;
        });
    }
    else return null;
}

export async function findMapEvents() : Promise<CityNewEvent[]> {
    const MAX_SANTA_FE_EVENTS = 100;
    const MAX_SANTO_TOME_EVENTS = 50;
    const MAX_START_DATE_AGE = 20 * 24 * 60 * 60 * 1000; // 20 days

    const cityQueries = [
        Query.select(['*', 'cityNew.*']),
        Query.isNotNull("cityNew"),
        Query.orderDesc('startDate'),
        Query.greaterThan('startDate', Date.now() - MAX_START_DATE_AGE),
    ]

    const cityEvents = await Promise.all([
        findCityNewEvents([
            ...cityQueries,
            Query.limit(MAX_SANTA_FE_EVENTS),
            Query.equal('cityNew.city', City.SANTA_FE),
        ]),
        findCityNewEvents([
            ...cityQueries,
            Query.limit(MAX_SANTO_TOME_EVENTS),
            Query.equal('cityNew.city', City.SANTO_TOME),
        ])
    ]);

    return cityEvents.flat().filter(ev => ev != null);
}

export async function findCityNewEvents(queries? : string[]) {
    const defQueries = [
        Query.select(['*', 'cityNew.*']),
        Query.isNotNull("cityNew"),
        Query.orderDesc('startDate'),
        Query.limit(CITY_NEW_EVENTS_LIMIT),
    ];

    return await findEntities<CityNewEvent>(tableIds.NEW_EVENTS, queries ?? defQueries);
}

export async function findProducts(category? : Recyclable) : Promise<Product[] | null> {
    const queries = [
        Query.limit(500),
        Query.orderAsc('name'),
        Query.select(['*', 'recyclingProcess.*']),
    ];

    if(category) {
        queries.push(Query.equal('category', category));
    }

    return findEntities<Product>(tableIds.PRODUCT, queries);
}

export async function findUserPhoto(rowId : string) : Promise<UserPhoto | null> {
    const items = await findEntities<UserPhoto>(
        tableIds.PHOTOS_METADATA,
        [
            Query.equal('$id', rowId),
            Query.limit(1),
            Query.select([
                '*',
                'predictions.*',
                'predictions.product.*',
                'predictions.product.recyclingProcess.*',
            ]),
        ],
    );

    if(!items?.[0]) {
        return null;
    }

    const [photo] = await hydrateUserPhotoProducts([
        hydrateUserPhotoPredictionBoxes(items[0]),
    ]);
    return photo ?? null;
}

export async function findUserPhotos(filter : PhotoFilter) : Promise<UserPhoto[] | null> {
    const queries = [
        Query.limit(filter.page.limit),
        Query.offset(filter.page.offset),
        Query.equal('userId', filter.userId),
        Query.select([
            '*',
            'predictions.*',
            'predictions.product.*',
            'predictions.product.recyclingProcess.*',
        ]),
        Query.orderDesc('date')
    ];
    applyUserPhotoFilters(queries, filter);

    const photos = await findEntities<UserPhoto>(tableIds.PHOTOS_METADATA, queries);

    return photos
        ? hydrateUserPhotoProducts(photos.map(hydrateUserPhotoPredictionBoxes))
        : null;
}

export async function findPowerOutages(queries? : string[]) {
    const MAX_END_DATE_AGE = 1 * 24 * 60 * 60 * 1000; // 1 day
    const defQueries = [
        Query.orderDesc('startDate'),
        Query.greaterThan('endDate', Date.now() - MAX_END_DATE_AGE),
        Query.limit(POWER_OUTAGES_LIMIT),
    ];

    return findEntities<PowerOutage>(tableIds.POWER_OUTAGES, queries ?? defQueries);
}

export async function saveUserNew(userId : string, cityNew : CityNew) {
    // First check if user has already saved this news
    const userNews = await findUserNews([cityNew.$id], userId);
    if(userNews?.length) {
        return userNews[0];
    }
    const item : AppwriteUploadType<UserNew> = {
        userId,
        containsEvents: ((cityNew.eventCount ?? 0) > 0),
        //@ts-ignore
        cityNew: cityNew.$id,
        date : Date.now()
    };

    return saveEntity(tableIds.USER_NEW, item);
}

export function removeUserNew(id : string) : Promise<null | boolean> {
    return removeEntity(tableIds.USER_NEW, id);
}

// Does a complete removal (metadata and file) for a photo
export async function removePhoto(rowId : string, fileId : string) {
    const userPhoto = await findEntity<UserPhoto>(tableIds.PHOTOS_METADATA, rowId);
    const metadataResult = await removeUserPhoto(rowId);
    if(!metadataResult) {
        return null;
    }

    const photoResult = await removePhotoFile(fileId);
    if(!photoResult) {
        return null;
    }

    if(userPhoto?.userId) {
        try {
            await refreshDiscoveredProductsByUser(userPhoto.userId);
        }
        catch (error) {
            console.log('An error refreshing discovered products:', error);
        }
    }

    return true;
}

export async function findPhotoFileSource(fileId : string) : Promise<RemoteImageSource | null> {
    try {
        const [url, jwt] = await Promise.all([
            storage.getFileViewURL(appwriteProjectIds.STORAGE_BUCKET, fileId),
            getFileAccessJwt(),
        ]);
        return {
            uri: url.toString(),
            headers: {'X-Appwrite-JWT': jwt},
        };
    } catch (error) {
        console.log('An error loading photo file:', error);
        return null;
    }
}

// Pages through every photo, since a single listRows call returns at most 25 rows by default.
// Returns null if any page fails, so a partial result never overwrites the user's progress.
async function findDiscoveredProductIds(userId : string) : Promise<ProductId[] | null> {
    const discovered = new Set<ProductId>();
    let cursor : string | undefined;
    let photos : Pick<UserPhoto, '$id' | 'productIds'>[] | null;

    do {
        const queries = [
            Query.equal('userId', userId),
            Query.select(['$id', 'productIds']),
            Query.limit(DISCOVERED_PRODUCTS_PAGE_SIZE),
        ];
        if(cursor) {
            queries.push(Query.cursorAfter(cursor));
        }

        photos = await findEntities<Pick<UserPhoto, '$id' | 'productIds'>>(tableIds.PHOTOS_METADATA, queries);
        if(!photos) {
            return null;
        }
        photos.forEach(photo => photo.productIds?.forEach(productId => discovered.add(productId)));
        cursor = photos[photos.length - 1]?.$id;
    } while(photos.length === DISCOVERED_PRODUCTS_PAGE_SIZE);

    return Array.from(discovered);
}

async function refreshDiscoveredProductsByUser(userId : string) {
    const discoveredProductIds = await findDiscoveredProductIds(userId);
    if(!discoveredProductIds) {
        return;
    }

    const userData = await findUserData(userId);
    if(!userData) {
        return;
    }

    userData.discoveredProductIds = discoveredProductIds;
    await updateEntity<UserData>(tableIds.USER_DATA, userData);
}

function removeUserPhoto(rowId : string) : Promise<boolean | null> {
    return removeEntity(tableIds.PHOTOS_METADATA, rowId, true);
}

async function removePhotoFile(fileId : string) {
    try {
        await storage.deleteFile({
            bucketId: appwriteProjectIds.STORAGE_BUCKET,
            fileId,
        });
        return true;
    }
    catch (error) {
        if(isMissingResourceError(error)) {
            return true;
        }
        console.log('An error removing photo file:', error);
        return null;
    }
}

