import {AnyMapDataType, getColorForZone, getItemTitle, getMapaDataType, getMapPointGroupLabelKey, getMarkerOpacity, groupMapPoints, MapData, MapPointGroup} from "@/services/map-service";
import {AppWritePoint, LatLng, MapDataType, NewCategory, Transient} from "@/utils/types/shared-types";
import {GeoJSONSource, Images, Layer, type CircleLayerSpecification, type FilterSpecification, type SymbolLayerSpecification,} from "@maplibre/maplibre-react-native";
import {View} from "react-native";
import {getIcon} from "@/utils/resources";
import {convertFromPoint, convertToPoint} from "@/utils/appwrite";
import {CityNew, CityNewEvent, EcoPunto, PowerOutage, Zone} from "@/utils/types/database";
import {customColors} from "@/utils/react";
import {ReactElement, useMemo, useState} from "react";
import i18n from "@/i18n";
import { formatDay, getDayFromDate, getHoursDiffFrom } from "@/utils/times";
import useCurrentTime from "@/utils/useCurrentTime";

const POWER_OUTAGE_MARKER_ANCHOR_LAYER_ID = 'power-outage-markers-anchor';
const POINT_MARKER_ANCHOR_LAYER_ID = 'point-markers-anchor';

export interface MarkerDrawerProps {
    data?: MapData,
    selectedItem?: AnyMapDataType,
    selectedGroupKey?: string,
}

export interface MarkerProps<T> {
    item : Transient<T>,
    selected : boolean
}

export interface MarkerFeatureTarget {
    target: AnyMapDataType | MapPointGroup,
    coordinate: LatLng,
}

export function getSelectableIconLayerIds(data?: MapData): string[] {
    if (!data) {
        return [];
    }
    const ids: string[] = [];
    data.list.forEach(item => {
        const type = getMapaDataType(item);
        if (type === MapDataType.TRUCK_ZONES) {
            ids.push(`${item.$id}-icon`);
        } else if (type === MapDataType.POWER_OUTAGE_ZONES
            && (item as Transient<PowerOutage>).center && (item as Transient<PowerOutage>).polygon) {
            ids.push(`${item.$id}-icon`);
        }
    });
    groupMapPoints(data.list).forEach(group => {
        ids.push(group.items.length > 1
            ? `${group.key}-icon`
            : `${group.entries[0].item.$id}-p${group.entries[0].coordIdx}-icon`);
    });
    return ids;
}

export function resolveMarkerFeature(feature: GeoJSON.Feature, data?: MapData): MarkerFeatureTarget | undefined {
    if (feature.geometry?.type !== 'Point') {
        return undefined;
    }
    const coordinates = feature.geometry.coordinates;
    if (!Array.isArray(coordinates) || coordinates.length < 2) {
        return undefined;
    }
    const coordinate = convertFromPoint(coordinates as AppWritePoint);
    const properties = feature.properties ?? {};
    if (properties.groupKey) {
        const group = groupMapPoints(data?.list ?? []).find(g => g.key === properties.groupKey);
        return group ? {target: group, coordinate} : undefined;
    }
    const item = data?.list.find(i => i.$id === properties.itemId);
    return item ? {target: item, coordinate} : undefined;
}

export default function MarkerDrawer(props: MarkerDrawerProps) {
    const now = useCurrentTime(props.data);

    const markers = useMemo(() => {
        if(props.data) {
            const polygonMarkers : ReactElement[] = [];
            const pointMarkers : ReactElement[] = [];

            props.data.list.forEach(item => {
                const type = getMapaDataType(item);
                const selected = (props.selectedItem && props.selectedItem.$id === item.$id) as boolean;

                switch(type) {
                    case MapDataType.TRUCK_ZONES:
                        const truckZone = (item as Transient<Zone>);
                        polygonMarkers.push(<TruckZoneMarker item={truckZone} key={truckZone.$id} selected={selected}/>);
                        break;
                    case MapDataType.POWER_OUTAGE_ZONES:
                        const powerOutageZone = (item as Transient<PowerOutage>);
                        if(powerOutageZone.center && powerOutageZone.polygon) {
                            polygonMarkers.push(<PowerOutageMarker item={powerOutageZone} key={powerOutageZone.$id} selected={selected} now={now}/>);
                        }
                        break;
                    default:
                        // Point items are rendered below via coordinate groups
                        break;
                }
            });

            // Co-located points collapse into a single group marker
            groupMapPoints(props.data.list).forEach(group => {
                if (group.items.length > 1) {
                    pointMarkers.push(
                        <GroupMarker key={group.key} group={group} selectedItem={props.selectedItem} selectedGroupKey={props.selectedGroupKey} now={now}/>
                    );
                } else {
                    const entry = group.entries[0];
                    const selected = props.selectedItem?.$id === entry.item.$id;
                    pointMarkers.push(
                        <PointMarker
                            key={`${entry.item.$id}-p${entry.coordIdx}`}
                            markerKey={`${entry.item.$id}-p${entry.coordIdx}`}
                            item={entry.item}
                            point={entry.point}
                            selected={selected}
                            now={now}
                        />
                    );
                }
            });

            if(props.data.home) {
                pointMarkers.push(<HomeMarker key={'home'} location={convertToPoint(props.data.home)}/>);
            }

            // Polygons render below points; power outages first
            polygonMarkers.reverse();
            return [...polygonMarkers, ...pointMarkers];
        }
        else return null;
    }, [props.data, props.selectedItem, props.selectedGroupKey, now]);

    return (
        <View>
            <Images images={{
                'bolt-filled': getIcon('bolt-filled'),
                'bolt-inverted': getIcon('bolt-inverted'),
                'bolt-urgent': getIcon('bolt-urgent'),
                'recycle': getIcon('recycle-filled'),
                'recycle-carga': getIcon('recycle-carga-filled'),
                'truck-zone': getIcon('truck-filled'),
                'newspaper': getIcon('newspaper-filled'),
                'home-filled': getIcon('home-filled'),
                'book': getIcon('book'),
                'assignment': getIcon('assignment'),
                'building': getIcon('building'),
                'bus': getIcon('bus'),
                'ball': getIcon('ball'),
                'event' : getIcon('event'),
                'gender' : getIcon('gender'),
                'graduate' : getIcon('graduate'),
                'handshake' : getIcon('handshake'),
                'health' : getIcon('health'),
                'law' : getIcon('law'),
                'leaves' : getIcon('leaves'),
                'mosquito' : getIcon('mosquito'),
                'mask' : getIcon('mask'),
                'newspaper-cat' : getIcon('newspaper-cat'),
                'police' : getIcon('police'),
                'road-closed' : getIcon('road-closed'),
                'shield' : getIcon('shield'),
                'siren' : getIcon('siren'),
                'tools' : getIcon('tools'),
                'luggage' : getIcon('luggage'),
                'marker' : getIcon('marker')
            }}
            />
            <GeoJSONSource id={'point-markers-anchor-source'} data={getFeatureCollection([])}>
                <Layer type="symbol" id={POWER_OUTAGE_MARKER_ANCHOR_LAYER_ID}/>
                <Layer type="symbol" id={POINT_MARKER_ANCHOR_LAYER_ID}/>
            </GeoJSONSource>
            {markers}
        </View>
    )
}

interface PointMarkerProps {
    markerKey: string;
    item: AnyMapDataType;
    point: AppWritePoint;
    selected: boolean;
    now: number;
}

// A single point marker (ecopunto or one location of a city event)
function PointMarker(props: PointMarkerProps) {
    const opacity = getMarkerOpacity([props.item], props.selected, props.now);
    const ids = useMemo(() => [
        props.markerKey + '-source',
        props.markerKey + '-icon',
        props.markerKey + '-label',
        props.markerKey + '-pin'
    ], [props.markerKey]);

    const type = getMapaDataType(props.item);
    const icon = type === MapDataType.ECOPUNTOS
        ? ((props.item as EcoPunto).isEcoCarga ? 'recycle-carga' : 'recycle')
        : getCityNewIcon((props.item as CityNewEvent).cityNew);
    const title = useMemo(() => getItemTitle(props.item), [props.item]);

    return (
        <GeoJSONSource
            id={ids[0]}
            data={getPointFeature(props.point, undefined, {itemId: props.item.$id})}
        >
            {getDecorationLayers(props.markerKey, props.selected, undefined, false, opacity)}
            <Layer
                type="symbol"
                id={ids[1]}
                layout={getIconLayout(icon)}
                paint={{'icon-opacity': opacity}}
            />
            <Layer
                type="symbol"
                id={ids[2]}
                layout={getLabelLayout(title)}
                paint={getLabelPaint()}
            />
            <Layer
                type="symbol"
                id={ids[3]}
                layout={getPinLayout(props.selected)}
            />
        </GeoJSONSource>
    )
}

// Marker shown for several items sharing the same coordinate
function GroupMarker(props: {group: MapPointGroup, selectedItem?: AnyMapDataType, selectedGroupKey?: string, now: number}) {
    const group = props.group;
    const count = group.items.length;

    const selectedMember = useMemo(
        () => props.selectedItem ? group.items.find(i => i.$id === props.selectedItem!.$id) : undefined,
        [props.selectedItem, group]
    );
    const highlighted = !!selectedMember || props.selectedGroupKey === group.key;
    const opacity = getMarkerOpacity(group.items, highlighted, props.now);

    const memberTypes = useMemo(() => new Set(group.items.map(i => getMapaDataType(i))), [group]);
    const singleType = memberTypes.size === 1 ? [...memberTypes][0] : null;

    const icon = singleType === MapDataType.CITY_EVENTS
        ? getCityNewIcon((group.items[0] as CityNewEvent).cityNew)
        : singleType === MapDataType.ECOPUNTOS ? 'recycle' : 'marker';
    const countSprite = singleType === MapDataType.ECOPUNTOS ? 'count-green' : 'count-blue';

    // Show the selected member's title, otherwise the group count label
    const label = selectedMember
        ? getItemTitle(selectedMember)
        : i18n.t(getMapPointGroupLabelKey(group), {count});

    const ids = useMemo(() => [
        group.key + '-source',
        group.key + '-icon',
        group.key + '-label',
        group.key + '-count',
        group.key + '-pin'
    ], [group.key]);

    return (
        <GeoJSONSource
            id={ids[0]}
            data={getPointFeature(group.point, undefined, {groupKey: group.key})}
        >
            {getDecorationLayers(group.key, highlighted, undefined, false, opacity)}
            <Layer
                type="symbol"
                id={ids[1]}
                layout={getIconLayout(icon)}
                paint={{'icon-opacity': opacity}}
            />
            <Layer
                type="symbol"
                id={ids[2]}
                layout={getLabelLayout(label)}
                paint={getLabelPaint()}
            />
            <Layer
                type="symbol"
                id={ids[3]}
                layout={{
                    'icon-image': countSprite,
                    'icon-text-fit': 'both',
                    'icon-text-fit-padding': [2, 8, 2, 8],
                    'icon-anchor': 'center',
                    'icon-allow-overlap': true,
                    'icon-ignore-placement': true,
                    'text-field': `${count}`,
                    'text-size': 9,
                    'text-font': ['Noto Sans Bold'],
                    'text-anchor': 'center',
                    'text-offset': [0, 0],
                    'text-allow-overlap': true,
                    'text-ignore-placement': true,
                }}
                paint={{
                    'text-color': '#ffffff',
                    'icon-translate': [12, -12],
                    'icon-translate-anchor': 'viewport',
                    'text-translate': [12, -12],
                    'text-translate-anchor': 'viewport',
                }}
            />
            <Layer
                type="symbol"
                id={ids[4]}
                layout={getPinLayout(highlighted)}
            />
        </GeoJSONSource>
    )
}

function HomeMarker(props: { location: AppWritePoint }) {
    return (
        <GeoJSONSource
            id={'home-marker'}
            data={getPointFeature(props.location)}
        >
            {getDecorationLayers('home-marker', false)}
            <Layer
                type="symbol"
                id={'home-marker-icon'}
                layout={getIconLayout('home-filled')}
            />
            <Layer
                type="symbol"
                id={'home-marker-label'}
                layout={getLabelLayout(i18n.t('map.item.yourLocation'))}
                paint={getLabelPaint()}
            />
        </GeoJSONSource>
    );
}

function TruckZoneMarker(props : MarkerProps<Zone>) {
    const colors = useMemo(() => {
        const colors = getColorForZone(props.item);
        colors.color = customColors.withOpacity(0.35, colors.color);
        colors.onColor = customColors.withOpacity(0.7, colors.onColor);
        return colors;
    }, [props.item]);
    

    const ids = useMemo(() => [
        props.item.$id + '-fill',
        props.item.$id + '-line',
        props.item.$id + '-icon',
        props.item.$id + '-label',
        props.item.$id + '-pin',
    ], [props.item.$id]);

    const title = useMemo(() => props.item.name, [props.item.name]);

    return (
        <GeoJSONSource
            id={props.item.$id}
            data={getFeatureCollection([
                getPolygonFeature(props.item.polygon),
                getPointFeature(props.item.center, title, {itemId: props.item.$id})
            ])}
        >
            <Layer
                type="fill"
                id={ids[0]}
                beforeId={POWER_OUTAGE_MARKER_ANCHOR_LAYER_ID}
                filter={['==', ['geometry-type'], 'Polygon']}
                paint={getPolygonStyle(colors.color)}
            />
            <Layer
                type="line"
                id={ids[1]}
                beforeId={POWER_OUTAGE_MARKER_ANCHOR_LAYER_ID}
                filter={['==', ['geometry-type'], 'Polygon']}
                paint={getLineStyle(colors.onColor)}
            />
            {getDecorationLayers(props.item.$id, props.selected, POWER_OUTAGE_MARKER_ANCHOR_LAYER_ID, true)}
            <Layer
                type="symbol"
                id={ids[2]}
                beforeId={POWER_OUTAGE_MARKER_ANCHOR_LAYER_ID}
                // Only show the symbol on the center point, not the polygon
                filter={['==', ['geometry-type'], 'Point']}
                layout={getIconLayout('truck-zone')}
            />
            <Layer
                type="symbol"
                id={ids[3]}
                beforeId={POWER_OUTAGE_MARKER_ANCHOR_LAYER_ID}
                filter={['==', ['geometry-type'], 'Point']}
                layout={getLabelLayout(title)}
                paint={getLabelPaint()}
            />
            <Layer
                type="symbol"
                id={ids[4]}
                beforeId={POWER_OUTAGE_MARKER_ANCHOR_LAYER_ID}
                filter={['==', ['geometry-type'], 'Point']}
                layout={getPinLayout(props.selected)}
            />
        </GeoJSONSource>
    )
}

function PowerOutageMarker(props: MarkerProps<PowerOutage> & {now: number}) {
    const opacity = getMarkerOpacity([props.item], props.selected, props.now);
    const [today] = useState(() => Date.now());
    const isUrgent = useMemo(() => {
        const hoursLeft = getHoursDiffFrom(props.item.endDate, today);
        return hoursLeft >= 0 && hoursLeft <= 12;
    }, [props.item.endDate, today]);

    const colors = useMemo(() => {
        return {
            color : customColors.withOpacity(0.35, isUrgent ? customColors.cherry : customColors.amber),
            onColor : customColors.withOpacity(0.7, isUrgent ? customColors.onCherry : customColors.onAmber)
        };
    }, [isUrgent]);

    const title = useMemo(() => i18n.t('map.powerOutage.markerTitle', { date: formatDay(getDayFromDate(props.item.startDate)) }), [props.item.startDate]);

    const ids = useMemo(() => [
        props.item.$id + '-fill',
        props.item.$id + '-line',
        props.item.$id + '-icon',
        props.item.$id + '-label',
        props.item.$id + '-pin',
    ], [props.item.$id])

    return (
        <GeoJSONSource
            id={props.item.$id}
            data={getFeatureCollection([
                getPolygonFeature(props.item.polygon!),
                getPointFeature(props.item.center!, undefined, {itemId: props.item.$id})
            ])}
        >
            <Layer
                type="fill"
                id={ids[0]}
                beforeId={POINT_MARKER_ANCHOR_LAYER_ID}
                filter={['==', ['geometry-type'], 'Polygon']}
                paint={getPolygonStyle(colors.color)}
            />
            <Layer
                type="line"
                id={ids[1]}
                beforeId={POINT_MARKER_ANCHOR_LAYER_ID}
                filter={['==', ['geometry-type'], 'Polygon']}
                paint={getLineStyle(colors.onColor)}
            />
            {getDecorationLayers(props.item.$id, props.selected, POINT_MARKER_ANCHOR_LAYER_ID, true, opacity)}
            <Layer
                type="symbol"
                id={ids[2]}
                beforeId={POINT_MARKER_ANCHOR_LAYER_ID}
                // Only show the symbol on the center point, not the polygon
                filter={['==', ['geometry-type'], 'Point']}
                layout={getIconLayout(isUrgent ? 'bolt-urgent' : 'bolt-inverted')}
                paint={{'icon-opacity': opacity}}
            />
            <Layer
                type="symbol"
                id={ids[3]}
                beforeId={POINT_MARKER_ANCHOR_LAYER_ID}
                filter={['==', ['geometry-type'], 'Point']}
                layout={getLabelLayout(title)}
                paint={getLabelPaint()}
            />
            <Layer
                type="symbol"
                id={ids[4]}
                beforeId={POINT_MARKER_ANCHOR_LAYER_ID}
                filter={['==', ['geometry-type'], 'Point']}
                layout={getPinLayout(props.selected)}
            />
        </GeoJSONSource>
    )
}

function formatMarkerLabel(title : string) {
    const chars = Array.from(title.replace(/\s+/g, ' ').trim());
    return chars.length > 28
        ? chars.slice(0, 27).join('') + '…'
        : chars.join('');
}

function getFeatureCollection(features: any[]) {
    return {
        type: 'FeatureCollection',
        features: features,
    } as any;
}

function getPointFeature(location: AppWritePoint, label? : string, properties: Record<string, unknown> = {}) {
    return {
        type: 'Feature',
        geometry: {
            type: 'Point',
            coordinates: location,
        },
        properties : {
            label,
            ...properties,
        }
    } as any
}

function getPolygonFeature(polygon: AppWritePoint[][], label? : string) {
    return {
        type: 'Feature',
        geometry: {
            type: 'Polygon',
            coordinates: polygon,
        },
        properties : {
            label
        }
    } as any;
}

type SymbolLayout = NonNullable<SymbolLayerSpecification['layout']>;
type SymbolPaint = NonNullable<SymbolLayerSpecification['paint']>;

// Icons always render, even when they collide with other symbols
function getIconLayout(iconImage: string): SymbolLayout {
    return {
        'icon-image': iconImage,
        'icon-size': 0.65,
        'icon-anchor': 'center',
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
    };
}

type CirclePaint = NonNullable<CircleLayerSpecification['paint']>;

function getShadowPaint(opacity: number): CirclePaint {
    return {
        'circle-radius': 17,
        'circle-color': 'rgba(0, 0, 0, 0.18)',
        'circle-blur': 0.35,
        'circle-translate': [0, 4],
        'circle-opacity': opacity,
    };
}

function getOutlinePaint(selected: boolean, opacity: number): CirclePaint {
    return {
        'circle-radius': 16,
        'circle-color': 'rgba(0, 0, 0, 0)',
        'circle-stroke-color': selected ? '#000000' : 'rgba(0, 0, 0, 0.15)',
        'circle-stroke-width': selected ? 3 : 2,
        'circle-stroke-opacity': opacity,
    };
}

function getDecorationLayers(prefix: string, selected: boolean, beforeId?: string, polygon = false, opacity = 1): ReactElement[] {
    const shared = {
        type: 'circle' as const,
        beforeId,
        filter: polygon ? ['==', ['geometry-type'], 'Point'] as FilterSpecification : undefined,
    };
    return [
        <Layer key={prefix + '-shadow'} {...shared} id={prefix + '-shadow'} paint={getShadowPaint(opacity)}/>,
        <Layer key={prefix + '-outline'} {...shared} id={prefix + '-outline'} paint={getOutlinePaint(selected, opacity)}/>,
    ];
}

// Labels are hidden on collision; zooming in lets them reappear
function getLabelLayout(label: string): SymbolLayout {
    return {
        'icon-image': 'label-capsule',
        'icon-text-fit': 'both',
        'icon-text-fit-padding': [2, 6, 2, 6],
        'icon-allow-overlap': false,
        'text-field': formatMarkerLabel(label),
        'text-max-width': 60,
        'text-size': 10,
        'text-font': ['Noto Sans Bold'],
        'text-anchor': 'top',
        'text-offset': [0, 2.1],
        'text-allow-overlap': false,
        'text-ignore-placement': false,
    };
}

function getLabelPaint(): SymbolPaint {
    return {
        'text-color': customColors.black,
    };
}

// Selection pin floats above the base icon, which stays visible
function getPinLayout(visible: boolean): SymbolLayout {
    return {
        'icon-image': 'marker',
        'icon-size': 0.6,
        'icon-anchor': 'bottom',
        'icon-offset': [0, -30],
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
        'visibility': visible ? 'visible' : 'none',
    };
}

function getPolygonStyle(fillColor: string) {
    return {
        fillColor,
    } as any
}

function getLineStyle(lineColor: string) {
    return {
        lineColor,
        lineWidth: 2,
    } as any
}

export function getCityNewCategory(item : CityNew) : NewCategory | null {
    const catCount = item.categories.length;
    let category = catCount ? item.categories[0] : null;
    let index = 0;

    while(index < catCount && (category === NewCategory.SANTA_FE || category === NewCategory.SANTO_TOME)) {
        category = item.categories[index];
        index++;
    }

    return category;
}

export function getCityNewIcon(item : CityNew) {
    const category = getCityNewCategory(item);
    if(!category) {
        return 'newspaper-cat'
    }
    switch (category) {
        case NewCategory.SANTA_FE:
        case NewCategory.SANTO_TOME:
            return 'building';
        case NewCategory.DENGUE:
            return 'mosquito';
        case NewCategory.SALUD:
            return 'health';
        case NewCategory.SEGURIDAD:
            return 'shield';
        case NewCategory.OBRAS:
            return 'road-closed';
        case NewCategory.AMBIENTE:
            return 'leaves';
        case NewCategory.EDUCACION:
            return 'graduate';
        case NewCategory.ECONOMIA_SOCIAL:
            return 'handshake';
        case NewCategory.GENERO:
            return 'gender';
        case NewCategory.DEPORTE:
            return 'ball';
        case NewCategory.CULTURA:
            return 'mask';
        case NewCategory.LICITACIONES:
            return 'law';
        case NewCategory.TRAMITES:
            return 'assignment';
        case NewCategory.SERVICIOS:
            return 'tools';
        case NewCategory.CAPACITACIONES:
            return 'book';
        case NewCategory.TRANSPORTE:
            return 'bus';
        case NewCategory.TURISMO:
            return 'luggage';
        case NewCategory.ALERTA:
            return 'siren';
        case NewCategory.EVENTO:
            return 'event';
        case NewCategory.CONTROL:
            return 'police';
        default:
            return 'newspaper-cat';
    }
}