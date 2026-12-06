import * as Location from 'expo-location';
import {Platform} from 'react-native';
import {
    AppWritePoint,
    ColorPair,
    LatLng,
    MapDataType,
    Time,
    Transient,
    WeekDay,
    ZoneScheduleType,
} from "@/utils/types/shared-types";
import {findEcoPuntos, findMapEvents, findPowerOutages, findZones} from "@/services/data-service";
import {CityNewEvent, EcoPunto, PowerOutage, Zone} from "@/utils/types/database";
import {convertFromPoint, convertFromPointsAsString, convertToPoint, parsePoint} from "@/utils/appwrite";
import {allWeekDays, compareTimes, convertToDate} from "@/utils/times";
import {customColors} from "@/utils/react";
import booleanPointInPolygon from "@turf/boolean-point-in-polygon";
import distance from "@turf/distance";
import {lineString, polygon} from "@turf/helpers";
import pointToLineDistance from "@turf/point-to-line-distance";
import { InitialViewState } from '@maplibre/maplibre-react-native';

export enum SheetState {
    HIDDEN, LIST, DETAILS
}

// Data passed to the map page
export type MapData = {
    ecopuntos: Transient<EcoPunto>[] | null,
    truckZones : Transient<Zone>[] | null,
    newsWithEvents : Transient<CityNewEvent>[] | null,
    powerOutageZones : Transient<PowerOutage>[] | null,
    home? : LatLng,
    list : AnyMapDataType[]
}

export type AnyMapDataType = Transient<EcoPunto| Zone | CityNewEvent | PowerOutage>;

export const INITIAL_FILTER = [MapDataType.TRUCK_ZONES, MapDataType.POWER_OUTAGE_ZONES, MapDataType.CITY_EVENTS];

// Greater is closer
export const MAP_ZOOM = {
    CLOSE : 15,
    FAR : 11,
    MIN : 9,
    MAX : 19
}

export const MAP_CENTER = {
    latitude : -31.66563441407189,
    longitude : -60.74315904729786
}

const MAP_MAX_DIFF = 0.14;

const MAP_BOUNDS = {
    northEast :  {
        latitude : MAP_CENTER.latitude + MAP_MAX_DIFF,
        longitude : MAP_CENTER.longitude + MAP_MAX_DIFF
    },
    southWest : {
        latitude : MAP_CENTER.latitude - MAP_MAX_DIFF,
        longitude : MAP_CENTER.longitude - MAP_MAX_DIFF
    }
}

export type MapBounds = [number, number, number, number];

export const MAP_BOUNDS_CONFIG: MapBounds = [
    MAP_BOUNDS.southWest.longitude,  // west
    MAP_BOUNDS.southWest.latitude,   // south  
    MAP_BOUNDS.northEast.longitude,  // east
    MAP_BOUNDS.northEast.latitude    // north
];

export const MAP_INITIAL_VIEW_STATE: InitialViewState = {
    center : [MAP_CENTER.longitude, MAP_CENTER.latitude],
    zoom : MAP_ZOOM.FAR
}

const MAPTILER_KEY = process.env.EXPO_PUBLIC_MAPTILER_KEY ?? '';
const MAPTILER_TILE_URL = `https://api.maptiler.com/maps/openstreetmap/{z}/{x}/{y}.png?key=${MAPTILER_KEY}`;
export const OPENSTREETMAP_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const MAPTILER_CHECK_TIMEOUT = 5000;

export enum MapTileProvider {
    MAPTILER = 'maptiler',
    OPENSTREETMAP = 'openstreetmap',
}

// MapTiler is preferred while its key works; the public OpenStreetMap servers are the fallback
export const DEFAULT_MAP_TILE_PROVIDER = MAPTILER_KEY.length ? MapTileProvider.MAPTILER : MapTileProvider.OPENSTREETMAP;

function getMapTileSource(provider: MapTileProvider) {
    if (provider === MapTileProvider.MAPTILER) {
        return {
            type : 'raster',
            tiles : [MAPTILER_TILE_URL],
            tileSize : 512,
        };
    }

    return {
        type : 'raster',
        tiles : [OPENSTREETMAP_TILE_URL],
        tileSize : 256,
    };
}

export function getMapStyleObject(provider: MapTileProvider = DEFAULT_MAP_TILE_PROVIDER) {
    return {
        version : 8,
        glyphs : 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf',
        sources : {
            'raster-tiles' : getMapTileSource(provider),
        },
        layers : [
            {
                id : 'raster-layer',
                type : 'raster',
                source : 'raster-tiles',
            }
        ]
    };
}

// A configured key may still be unusable (quota exhausted, revoked), so MapTiler is kept only if it serves a tile.
export async function resolveMapTileProvider(): Promise<MapTileProvider> {
    if (!MAPTILER_KEY.length) {
        return MapTileProvider.OPENSTREETMAP;
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), MAPTILER_CHECK_TIMEOUT);
    try {
        const response = await fetch(MAPTILER_TILE_URL.replace('{z}/{x}/{y}', '0/0/0'), {signal: controller.signal});
        return response.ok ? MapTileProvider.MAPTILER : MapTileProvider.OPENSTREETMAP;
    } catch {
        // No answer (offline or slow network) says nothing about the key
        return MapTileProvider.MAPTILER;
    } finally {
        clearTimeout(timeout);
    }
}

export async function getMapData() {
    const result = await Promise.all([
        findEcoPuntos(),
        findZones(),
        findMapEvents(),
        findPowerOutages()
    ]);

    const ecopuntos = result[0];
    const truckZones = result[1];
    const newsWithEvents = result[2];
    const powerOutageZones = result[3];

    const data : MapData = {
        ecopuntos : [],
        truckZones : [],
        newsWithEvents : [],
        powerOutageZones : [],
        list : [],
    }

    const getIndexed = <T extends (EcoPunto | Zone | PowerOutage | CityNewEvent)>(item : T) => {
        const indexed = {
            ...item,
            index : 0,
        } as Transient<T>;
        indexed.index = data.list.push(indexed) - 1;
        return indexed;
    }

    newsWithEvents?.forEach(n => data.newsWithEvents!.push(getIndexed(n)))
    powerOutageZones?.forEach(p => data.powerOutageZones!.push(getIndexed(p)))
    ecopuntos?.forEach(e => data.ecopuntos!.push(getIndexed(e)))
    truckZones?.forEach(z => data.truckZones!.push(getIndexed(z)))

    return data;
}

// Filter map data by the selected types and reindex into a single display list
export function applyFilter(data : MapData, filter : MapDataType[], home? : LatLng) : MapData {

    const ecopuntos : (Transient<EcoPunto>)[] = [];
    const truckZones : (Transient<Zone>)[] = [];
    const newsWithEvents : (Transient<CityNewEvent>)[] = [];
    const powerOutageZones : (Transient<PowerOutage>)[] = [];

    const list : AnyMapDataType[] = [];

    filter.forEach(f => {
        switch (f) {
            case MapDataType.ECOPUNTOS:
                data.ecopuntos?.forEach(item => {
                    item.distance = getItemDistance(item, home);
                    ecopuntos.push(item);
                })
                break;
            case MapDataType.TRUCK_ZONES:
                data.truckZones?.forEach(item => {
                    item.distance = getItemDistance(item, home);
                    truckZones.push(item);
                })
                break;
            case MapDataType.CITY_EVENTS:
                data.newsWithEvents?.forEach(item => {
                    item.distance = getItemDistance(item, home);
                    newsWithEvents.push(item);
                })
                break;
            case MapDataType.POWER_OUTAGE_ZONES:
                data.powerOutageZones?.forEach(item => {
                    item.distance = getItemDistance(item, home);
                    powerOutageZones.push(item);
                })
                break;
        }
    });

    const comparator = (a : AnyMapDataType, b : AnyMapDataType) => {
        if(!a.distance) {
            if(!b.distance) return 0;
            else return 1;
        }
        else if(!b.distance) return -1;
        else return a.distance - b.distance;
    }

    ecopuntos.sort(comparator);
    truckZones.sort(comparator);
    newsWithEvents.sort(comparator);
    powerOutageZones.sort(comparator);

    newsWithEvents.forEach(item => {
        item.index = list.push(item) - 1;
    });
    powerOutageZones.forEach(item => {
        item.index = list.push(item) - 1;
    });
    truckZones.forEach(item => {
        item.index = list.push(item) - 1;
    });
    ecopuntos.forEach(item => {
        item.index = list.push(item) - 1;
    })

    return {
        newsWithEvents,
        powerOutageZones,
        truckZones,
        ecopuntos,
        list,
        home
    } as MapData
}

export function convertUserLocation(location: Location.LocationObject) : LatLng {
    return {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
    }
}

export function getMapaDataType(item : AnyMapDataType) {
    if('location' in item) return MapDataType.ECOPUNTOS;
    if('polygon' in item && 'schedule' in item) return MapDataType.TRUCK_ZONES;
    if('polygon' in item && 'reason' in item) return MapDataType.POWER_OUTAGE_ZONES;
    if('cityNew' in item) return MapDataType.CITY_EVENTS;
    throw new Error('Unknown map data type');
}

export function getMarkerOpacity(items: AnyMapDataType[], selected: boolean, now: number): number {
    if (selected || !items.length) {
        return 1;
    }
    const expired = items.every(item => {
        const type = getMapaDataType(item);
        if (type !== MapDataType.CITY_EVENTS && type !== MapDataType.POWER_OUTAGE_ZONES) {
            return false;
        }
        const endDate = (item as CityNewEvent | PowerOutage).endDate;
        return endDate != null && endDate < now;
    });
    return expired ? 0.7 : 1;
}

// A single point on the map produced by an item (an item can produce several)
export interface MapPointEntry {
    item: AnyMapDataType;
    point: AppWritePoint;
    coordIdx: number;
}

// Points within the group radius render as one group marker
export interface MapPointGroup {
    key: string;
    point: AppWritePoint;
    entries: MapPointEntry[];
    items: AnyMapDataType[];
}

export function isMapPointGroup(value: unknown): value is MapPointGroup {
    return !!value && typeof value === 'object'
        && 'key' in value && 'point' in value && 'entries' in value && 'items' in value;
}

// i18n key describing a group marker
export function getMapPointGroupLabelKey(group: MapPointGroup): string {
    const types = new Set(group.items.map(getMapaDataType));
    if (types.size === 1) {
        const type = [...types][0];
        if (type === MapDataType.CITY_EVENTS) return 'map.group.events';
        if (type === MapDataType.ECOPUNTOS) return 'map.group.ecoPuntos';
    }
    return 'map.group.mixed';
}

// Points of an item that render as map markers (zones/outages center points excluded)
function getItemMarkerPoints(item: AnyMapDataType): AppWritePoint[] {
    switch (getMapaDataType(item)) {
        case MapDataType.ECOPUNTOS:
            return [(item as EcoPunto).location];
        case MapDataType.CITY_EVENTS:
            return (item as CityNewEvent).locations.map(parsePoint);
        default:
            return [];
    }
}

// Display title for any map item
export function getItemTitle(item: AnyMapDataType): string {
    switch (getMapaDataType(item)) {
        case MapDataType.ECOPUNTOS: return (item as EcoPunto).name;
        case MapDataType.CITY_EVENTS: return (item as CityNewEvent).title;
        case MapDataType.TRUCK_ZONES: return (item as Zone).name;
        case MapDataType.POWER_OUTAGE_ZONES: return (item as PowerOutage).name;
    }
}

// Radius in meters around a group anchor that pulls nearby points into it
export const MAP_POINT_GROUP_RADIUS_METERS = 20;

function isValidMarkerPoint(point: AppWritePoint): boolean {
    const lng = point?.[0];
    const lat = point?.[1];
    return Number.isFinite(lng) && Number.isFinite(lat)
        && Math.abs(lng) <= 180 && Math.abs(lat) <= 90;
}

// Groups point markers by first-seen anchors within `radiusMeters` (zones/outages excluded)
export function groupMapPoints(list: AnyMapDataType[], radiusMeters = MAP_POINT_GROUP_RADIUS_METERS): MapPointGroup[] {
    const radius = Number.isFinite(radiusMeters) && radiusMeters > 0 ? radiusMeters : 0;

    const entries: MapPointEntry[] = [];
    list.forEach(item => {
        getItemMarkerPoints(item).forEach((point, coordIdx) => {
            if (isValidMarkerPoint(point)) {
                entries.push({item, point, coordIdx});
            }
        });
    });

    const entryKey = (entry: MapPointEntry) =>
        `${getMapaDataType(entry.item)}:${entry.item.$id}:${entry.point[0]},${entry.point[1]}`;
    entries.sort((a, b) => entryKey(a) < entryKey(b) ? -1 : entryKey(a) > entryKey(b) ? 1 : 0);

    const groups: MapPointGroup[] = [];
    entries.forEach(entry => {
        let group = groups.find(g => distance(g.point, entry.point, {units: 'meters'}) <= radius);
        if (!group) {
            group = {
                key: `${entry.point[0]},${entry.point[1]}`,
                point: entry.point,
                entries: [],
                items: [],
            };
            groups.push(group);
        }
        // An item contributes at most one entry per group
        const key = `${getMapaDataType(entry.item)}:${entry.item.$id}`;
        const alreadyInGroup = group.entries.some(e =>
            `${getMapaDataType(e.item)}:${e.item.$id}` === key);
        if (!alreadyInGroup) {
            group.entries.push(entry);
            group.items.push(entry.item);
        }
    });

    return groups;
}

// Item distance in km from home; zones return 0 when home is inside, undefined when not applicable.
export function getItemDistance(item: AnyMapDataType, home? : LatLng): number | undefined {
    if(!home) {
        return undefined;
    }
    switch (getMapaDataType(item)) {
        case MapDataType.ECOPUNTOS:
            const location = convertFromPoint((item as EcoPunto).location);
            return getDistanceBetweenPoints(location, home);
        case MapDataType.TRUCK_ZONES:
            const zone = (item as Zone).polygon[0];
            return pointInsideZone(home, zone) ? 0 : undefined;
        case MapDataType.POWER_OUTAGE_ZONES:
            const outage = (item as PowerOutage).polygon?.[0];
            if(outage) {
                return getDistanceFromPointToZone(home, outage);
            }
            else return undefined;
        case MapDataType.CITY_EVENTS:
            return getClosestEventLocation(item as CityNewEvent, home)?.distance;
        default:
            return undefined;
    }
}

export type ClosestLocation = {
    location : LatLng,
    distance : number
}

type MapExportTarget = {
    title: string,
    location: LatLng,
}

function getMapExportTarget(item: AnyMapDataType): MapExportTarget | null {
    switch (getMapaDataType(item)) {
        case MapDataType.ECOPUNTOS: {
            const ecopunto = item as EcoPunto;
            return {
                title: ecopunto.name,
                location: convertFromPoint(ecopunto.location),
            };
        }
        case MapDataType.CITY_EVENTS: {
            const event = item as CityNewEvent;
            const locations = convertFromPointsAsString(event.locations);
            if (locations.length !== 1) {
                return null;
            }
            return {
                title: event.title,
                location: locations[0],
            };
        }
        default:
            return null;
    }
}

function buildUniversalExportUrl(location: LatLng): string {
    const query = encodeURIComponent(`${location.latitude},${location.longitude}`);
    return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

export function getMapExportUniversalUrl(item: AnyMapDataType): string | null {
    const target = getMapExportTarget(item);
    return target ? buildUniversalExportUrl(target.location) : null;
}

export function getMapExportUrl(item: AnyMapDataType): string | null {
    const target = getMapExportTarget(item);
    if (!target) {
        return null;
    }

    if (Platform.OS === 'android') {
        const query = encodeURIComponent(`${target.location.latitude},${target.location.longitude}(${target.title})`);
        return `geo:0,0?q=${query}`;
    }

    return buildUniversalExportUrl(target.location);
}

export function getClosestEventLocation(item : CityNewEvent, home : LatLng | undefined) : ClosestLocation | undefined {
    if(!home) return undefined;
    const locations = convertFromPointsAsString((item as CityNewEvent).locations);
    if(locations.length) {
        let closest = locations[0];
        let closestDistance = getDistanceBetweenPoints(home, closest);
        for(let i = 1; i < locations.length; i++) {
            const distance = getDistanceBetweenPoints(home, locations[i]);
            if(distance < closestDistance) {
                closestDistance = distance;
                closest = locations[i];
            }
        }
        return {
            location : closest,
            distance : closestDistance
        }
    }
    else return undefined;
}

export function getColorForZone(zone : Zone) : ColorPair {
    switch(zone.scheduleType) {
        case ZoneScheduleType.NIGHT:
            return {color : customColors.slate, onColor : customColors.onSlate};
        case ZoneScheduleType.MORNING:
            return {color : customColors.blue, onColor : customColors.onBlue};
        case ZoneScheduleType.AFTERNOON:
            return {color : customColors.yellow, onColor : customColors.onYellow};
    }
}

export function getNearestSheetState(hiddenHeight : number, listHeight : number, offset : number){
    'worklet';
    const sensitivity = 1.6;
    if(offset < hiddenHeight * sensitivity * sensitivity) return SheetState.HIDDEN;
    if(offset < listHeight * sensitivity) return SheetState.LIST;
    else return SheetState.DETAILS;
}

export function getDistanceBetweenPoints(from: LatLng , to: LatLng): number {
    return distance(convertToPoint(from), convertToPoint(to), { units: "kilometers" });
}

export function pointInsideZone(point : LatLng, points : AppWritePoint[]) {
    return booleanPointInPolygon(convertToPoint(point), polygon([points]));
}

// Distance in kilometers; zero when the point is inside the zone.
export function getDistanceFromPointToZone(point : LatLng, points : AppWritePoint[]) {
    if (pointInsideZone(point, points)) {
        return 0;
    }

    const line = lineString(points, { units: "kilometres" });
    return pointToLineDistance(convertToPoint(point), line, { units: "kilometres" });
}

// 1 if current time is ahead interval, -1 before, 0 in between
// Interval is inclusive at start, exclusive at end
export function compareInterval(startTime : Time, endTime : Time) {
    const now = convertToDate(Date.now());
    if(compareTimes(now.time, startTime) >= 0) {
        if(compareTimes(now.time, endTime) < 0) return 0;
        else return 1;
    }
    else return -1;
}

export function getNextOperationalDay(schedule : WeekDay[], minTime : Time, maxTime : Time){
    if(!schedule.length) return null;
    const date = new Date();
    let searchDay = allWeekDays[compareInterval(minTime, maxTime) <= 0 ? date.getDay() : ((date.getDay() + 1) % 7)];
    while(!schedule.includes(searchDay)) {
        const index = allWeekDays.indexOf(searchDay);
        searchDay = allWeekDays[(index + 1) % 7];
    }

    return searchDay;
}

