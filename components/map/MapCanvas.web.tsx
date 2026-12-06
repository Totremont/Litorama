import {forwardRef, useCallback, useEffect, useEffectEvent, useImperativeHandle, useRef} from "react";
import {StyleSheet, View} from "react-native";
import {convertFromPoint, parsePoint} from "@/utils/appwrite";
import {customColors} from "@/utils/react";
import {getIcon} from "@/utils/resources";
import {getHoursDiffFrom} from "@/utils/times";
import {LatLng, MapDataType} from "@/utils/types/shared-types";
import {AnyMapDataType, getColorForZone, getItemTitle, getMapaDataType, getMapPointGroupLabelKey, getMapStyleObject, getMarkerOpacity, groupMapPoints, MAP_BOUNDS_CONFIG, MAP_CENTER, MAP_ZOOM, MapData, MapPointGroup, MapTileProvider, resolveMapTileProvider} from "@/services/map-service";
import {CityNewEvent, EcoPunto, PowerOutage, Zone} from "@/utils/types/database";
import {getCityNewIcon} from "./MarkerDrawer.web";
import useCurrentTime from "@/utils/useCurrentTime";
import 'maplibre-gl/dist/maplibre-gl.css';
import i18n from "@/i18n";

export interface MapCanvasProps {
    data?: MapData,
    selectedItem?: AnyMapDataType,
    selectedGroupKey?: string,
    onMapPress : (selectedItem?: AnyMapDataType | MapPointGroup, coordinate?: LatLng) => any,
    // Reports the tile source the map ends up using, so its credits can be shown
    onTileProviderChange? : (provider: MapTileProvider) => void,
}

export interface MapCanvasHandle {
    moveToRegion : (region: LatLng, zoom?: number) => void,
}

type MapLibreModule = typeof import('maplibre-gl');
type MapLibreMap = import('maplibre-gl').Map;
type MapLibreMarker = import('maplibre-gl').Marker;

const styles = StyleSheet.create({
    container : {
        flex : 1,
    }
});

const POINT_MARKER_SIZE = 35;

const CONTAINER_STYLE = {
    width : '100%',
    height : '100%',
} as const;

const MARKER_CLASS = 'map-pt-marker';
const MARKER_SELECTED_CLASS = 'map-pt-selected';
const MARKER_TITLE_CLASS = 'map-pt-title';
const MARKER_PIN_CLASS = 'map-pt-pin';
const MARKER_COUNT_CLASS = 'map-pt-count';

function isUrgentOutage(item: PowerOutage, now = Date.now()) {
    const hoursLeft = getHoursDiffFrom(item.endDate, now);
    return hoursLeft >= 0 && hoursLeft <= 12;
}

function getMarkerIconUri(icon: string | undefined): string | undefined {
    const source = icon ? getIcon(icon) : undefined;
    if (typeof source === 'string') {
        return source;
    }
    return source?.uri;
}

// Static source/layer IDs (created once)
const SOURCE_ZONES = 'zones-source';
const SOURCE_OUTAGES = 'outages-source';
const LAYER_ZONES_FILL = 'zones-fill';
const LAYER_ZONES_LINE = 'zones-line';
const LAYER_OUTAGES_FILL = 'outages-fill';
const LAYER_OUTAGES_LINE = 'outages-line';

// Fixed-size button so the absolute title/pin never shift the marker anchor
export function createMarkerElement(label : string, color : string, selected : boolean, title : string, icon? : string, count? : number) {
    const container = document.createElement('button');
    container.type = 'button';
    container.className = MARKER_CLASS + (selected ? ` ${MARKER_SELECTED_CLASS}` : '');
    container.setAttribute('aria-label', title);
    container.style.position = 'absolute';
    container.style.top = '0';
    container.style.left = '0';
    container.style.background = 'transparent';
    container.style.border = 'none';
    container.style.padding = '0';
    container.style.cursor = 'pointer';
    container.style.width = `${POINT_MARKER_SIZE}px`;
    container.style.height = `${POINT_MARKER_SIZE}px`;
    container.style.display = 'flex';
    container.style.alignItems = 'center';
    container.style.justifyContent = 'center';

    const pin = document.createElement('div');
    pin.className = MARKER_PIN_CLASS;
    pin.style.position = 'absolute';
    pin.style.left = '50%';
    pin.style.bottom = '100%';
    pin.style.marginBottom = '6px';
    pin.style.width = '16px';
    pin.style.height = '16px';
    pin.style.background = customColors.onCherry;
    pin.style.border = '2px solid #ffffff';
    pin.style.borderRadius = '50% 50% 50% 0';
    pin.style.transform = 'translateX(-50%) rotate(-45deg)';
    pin.style.boxShadow = '0 2px 6px rgba(0, 0, 0, 0.3)';
    pin.style.boxSizing = 'border-box';
    pin.style.display = selected ? 'block' : 'none';

    const marker = document.createElement('div');
    const iconUri = getMarkerIconUri(icon);
    marker.style.width = `${POINT_MARKER_SIZE}px`;
    marker.style.height = `${POINT_MARKER_SIZE}px`;
    marker.style.borderRadius = '999px';
    marker.style.background = iconUri ? 'transparent' : color;
    marker.style.border = selected ? '3px solid #000000' : '2px solid rgba(0, 0, 0, 0.15)';
    marker.style.display = 'flex';
    marker.style.alignItems = 'center';
    marker.style.justifyContent = 'center';
    marker.style.boxSizing = 'border-box';
    marker.style.color = '#ffffff';
    marker.style.fontSize = '18px';
    marker.style.fontWeight = '700';
    marker.style.boxShadow = '0 4px 10px rgba(0, 0, 0, 0.18)';

    let badge: HTMLDivElement | undefined;
    if (iconUri) {
        const image = document.createElement('img');
        image.src = iconUri;
        image.alt = '';
        image.draggable = false;
        image.style.width = '100%';
        image.style.height = '100%';
        image.style.objectFit = 'contain';
        image.style.pointerEvents = 'none';
        image.addEventListener('error', () => {
            image.remove();
            badge?.remove();
            marker.style.background = color;
            marker.textContent = label;
        });
        marker.appendChild(image);
    } else {
        marker.textContent = label;
    }

    if (iconUri && count && count > 1) {
        badge = document.createElement('div');
        badge.className = MARKER_COUNT_CLASS;
        badge.style.position = 'absolute';
        badge.style.top = '0';
        badge.style.right = '0';
        badge.style.transform = 'translate(30%, -30%)';
        badge.style.minWidth = '16px';
        badge.style.height = '16px';
        badge.style.padding = '0 4px';
        badge.style.borderRadius = '999px';
        badge.style.background = color;
        badge.style.border = '1px solid #ffffff';
        badge.style.color = '#ffffff';
        badge.style.fontSize = '10px';
        badge.style.fontWeight = '700';
        badge.style.display = 'flex';
        badge.style.alignItems = 'center';
        badge.style.justifyContent = 'center';
        badge.style.boxSizing = 'border-box';
        badge.style.pointerEvents = 'none';
        badge.textContent = `+${count}`;
    }

    const text = document.createElement('span');
    text.className = MARKER_TITLE_CLASS;
    text.style.position = 'absolute';
    text.style.top = '100%';
    text.style.left = '50%';
    text.style.transform = 'translateX(-50%)';
    text.style.marginTop = '4px';
    text.style.visibility = 'hidden';
    text.style.padding = '2px 6px';
    text.style.borderRadius = '999px';
    text.style.background = 'rgba(255, 255, 255, 0.92)';
    text.style.color = '#111827';
    text.style.fontSize = '11px';
    text.style.fontWeight = '600';
    text.style.maxWidth = '160px';
    text.style.whiteSpace = 'nowrap';
    text.style.overflow = 'hidden';
    text.style.textOverflow = 'ellipsis';
    text.style.pointerEvents = 'none';
    text.innerText = title;

    container.appendChild(pin);
    container.appendChild(marker);
    container.appendChild(text);
    if (badge) {
        container.appendChild(badge);
    }

    return {element: container, circle: marker, titleEl: text, pinEl: pin};
}

export function getPointMarkerConfig(item : AnyMapDataType) {
    switch (getMapaDataType(item)) {
        case MapDataType.ECOPUNTOS: {
            const ecopunto = item as EcoPunto;
            return {
                label : '♻',
                title : ecopunto.name,
                color : ecopunto.isEcoCarga ? customColors.blue : customColors.green,
                icon : ecopunto.isEcoCarga ? 'recycle-carga-filled' : 'recycle-filled',
                coordinates : [convertFromPoint(ecopunto.location)],
            };
        }
        case MapDataType.CITY_EVENTS:
            return {
                label : '•',
                title : (item as CityNewEvent).title,
                color : customColors.blue,
                icon : getCityNewIcon((item as CityNewEvent).cityNew),
                coordinates : (item as CityNewEvent).locations.map(loc => parsePoint(loc)).map(convertFromPoint),
            };
        case MapDataType.TRUCK_ZONES:
            return {
                label : 'R',
                title : (item as Zone).name,
                color : getColorForZone(item as Zone).color,
                icon : 'truck-filled',
                coordinates : (item as Zone).center ? [convertFromPoint((item as Zone).center)] : [],
            };
        case MapDataType.POWER_OUTAGE_ZONES: {
            const urgent = isUrgentOutage(item as PowerOutage);
            return {
                label : '⚡',
                title : (item as PowerOutage).name,
                color : urgent ? customColors.cherry : customColors.amber,
                icon : urgent ? 'bolt-urgent' : 'bolt-inverted',
                coordinates : (item as PowerOutage).center ? [convertFromPoint((item as PowerOutage).center!)] : [],
            };
        }
    }
}

// Marker config for a coordinate group. Single-entry groups reuse the
// per-item config; multi-entry groups get a "+N" bubble colored by type.
export function getGroupMarkerConfig(group : MapPointGroup) {
    const first = group.entries[0];
    if (group.items.length === 1) {
        const cfg = getPointMarkerConfig(first.item);
        if (!cfg) {
            return null;
        }
        return {label: cfg.label, title: cfg.title, color: cfg.color, icon: cfg.icon};
    }

    const types = new Set(group.items.map(getMapaDataType));
    const singleType = types.size === 1 ? [...types][0] : null;
    const color = singleType === MapDataType.ECOPUNTOS
        ? customColors.green
        : singleType === MapDataType.CITY_EVENTS ? customColors.blue : customColors.slate;
    const icon = singleType === MapDataType.CITY_EVENTS
        ? getCityNewIcon((group.items[0] as CityNewEvent).cityNew)
        : singleType === MapDataType.ECOPUNTOS ? 'recycle-filled' : 'marker';

    return {
        label : `+${group.items.length}`,
        title : i18n.t(getMapPointGroupLabelKey(group), {count: group.items.length}),
        color,
        icon,
    };
}

function applyMarkerSelected(entry: MarkerEntry, selected: boolean, now = Date.now()) {
    entry.element.classList.toggle(MARKER_SELECTED_CLASS, selected);
    entry.circleDiv.style.border = selected
        ? '3px solid #000000'
        : '2px solid rgba(0, 0, 0, 0.15)';
    entry.pinEl.style.display = selected ? 'block' : 'none';
    entry.circleDiv.style.opacity = String(getMarkerOpacity(entry.items, selected, now));
}

function getZonePolygonConfig(item : Zone) {
    const zoneColors = getColorForZone(item);
    return {
        polygon : item.polygon,
        fill : customColors.withOpacity(0.45, zoneColors.color),
        line : customColors.withOpacity(0.8, zoneColors.onColor),
    };
}

export function getOutagePolygonConfig(item : PowerOutage) {
    const urgent = isUrgentOutage(item);
    return {
        polygon : item.polygon,
        fill : customColors.withOpacity(0.35, urgent ? customColors.cherry : customColors.amber),
        line : customColors.withOpacity(0.7, urgent ? customColors.onCherry : customColors.onAmber),
    };
}

interface MarkerEntry {
    marker: MapLibreMarker;
    // All items represented by this marker (>1 for coordinate groups)
    itemIds: string[];
    items: AnyMapDataType[];
    element: HTMLButtonElement;
    circleDiv: HTMLDivElement;
    titleEl: HTMLSpanElement;
    pinEl: HTMLDivElement;
    contentKey: string;
    // Base pill text (member title is shown instead when one is selected)
    defaultTitle: string;
    group?: MapPointGroup;
}

const MapCanvas = forwardRef<MapCanvasHandle, MapCanvasProps>((props, ref) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const mapRef = useRef<MapLibreMap | null>(null);
    const maplibreRef = useRef<MapLibreModule | null>(null);
    const markersByKeyRef = useRef<Map<string, MarkerEntry>>(new Map());
    const onMapPressRef = useRef(props.onMapPress);
    const onTileProviderChangeRef = useRef(props.onTileProviderChange);
    const dataRef = useRef(props.data);
    const selectedItemRef = useRef(props.selectedItem);
    const selectedGroupKeyRef = useRef(props.selectedGroupKey);
    const labelRafRef = useRef(0);
    const now = useCurrentTime(props.data);

    // Sync refs first (effects run in declaration order) so the callbacks
    // below always read current values without needing them as deps.
    useEffect(() => {
        onMapPressRef.current = props.onMapPress;
        onTileProviderChangeRef.current = props.onTileProviderChange;
        dataRef.current = props.data;
        selectedItemRef.current = props.selectedItem;
        selectedGroupKeyRef.current = props.selectedGroupKey;
    });

    const isEntrySelected = useCallback((entry: MarkerEntry) => {
        return entry.itemIds.includes(selectedItemRef.current?.$id ?? '')
            || (!!selectedGroupKeyRef.current && entry.group?.key === selectedGroupKeyRef.current);
    }, []);

    // Reveals non-overlapping titles (selected first, stable key order; icons never collide)
    const updateLabelVisibility = useCallback(() => {
        if (!mapRef.current) {
            return;
        }
        const entries = [...markersByKeyRef.current.entries()]
            .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
        entries.sort((a, b) => Number(isEntrySelected(b[1])) - Number(isEntrySelected(a[1])));

        const accepted: {left: number, right: number, top: number, bottom: number}[] = [];
        for (const [, entry] of entries) {
            const el = entry.titleEl;
            el.style.visibility = 'hidden';
            const rect = el.getBoundingClientRect();
            const collides = accepted.some(r =>
                rect.left < r.right && rect.right > r.left
                && rect.top < r.bottom && rect.bottom > r.top);
            if (!collides && rect.width > 0) {
                el.style.visibility = 'visible';
                accepted.push(rect);
            }
        }
    }, [isEntrySelected]);

    // Coalesces label relayouts into a single frame
    const scheduleLabelLayout = useCallback(() => {
        if (labelRafRef.current) {
            return;
        }
        labelRafRef.current = requestAnimationFrame(() => {
            labelRafRef.current = 0;
            updateLabelVisibility();
        });
    }, [updateLabelVisibility]);

    /** Updates polygon data without recreating layers. */
    const updatePolygonSources = useCallback(() => {
        const map = mapRef.current;
        if (!map) {
            return;
        }

        const zones = dataRef.current?.truckZones ?? [];
        const outages = dataRef.current?.powerOutageZones ?? [];

        const zonesFeatures = zones
            .filter(z => z.polygon?.length)
            .map(z => {
                const cfg = getZonePolygonConfig(z);
                return {
                    type: 'Feature' as const,
                    geometry: {type: 'Polygon' as const, coordinates: cfg.polygon!},
                    properties: {itemId: z.$id, fill: cfg.fill, line: cfg.line},
                };
            });

        const outagesFeatures = outages
            .filter(o => o.polygon?.length)
            .map(o => {
                const cfg = getOutagePolygonConfig(o);
                return {
                    type: 'Feature' as const,
                    geometry: {type: 'Polygon' as const, coordinates: cfg.polygon!},
                    properties: {itemId: o.$id, fill: cfg.fill, line: cfg.line},
                };
            });

        const zonesData = {type: 'FeatureCollection' as const, features: zonesFeatures};
        const outagesData = {type: 'FeatureCollection' as const, features: outagesFeatures};

        if (!map.getSource(SOURCE_ZONES)) {
            map.addSource(SOURCE_ZONES, {type: 'geojson', data: zonesData as any});
            map.addLayer({
                id: LAYER_ZONES_FILL,
                type: 'fill',
                source: SOURCE_ZONES,
                paint: {
                    'fill-color': ['get', 'fill'],
                    'fill-opacity': ['case', ['==', ['get', 'itemId'], selectedItemRef.current?.$id ?? ''], 0.65, 0.45],
                },
            });
            map.addLayer({
                id: LAYER_ZONES_LINE,
                type: 'line',
                source: SOURCE_ZONES,
                paint: {
                    'line-color': ['get', 'line'],
                    'line-width': ['case', ['==', ['get', 'itemId'], selectedItemRef.current?.$id ?? ''], 4, 2],
                },
            });
        } else {
            (map.getSource(SOURCE_ZONES) as any).setData(zonesData);
        }

        if (!map.getSource(SOURCE_OUTAGES)) {
            map.addSource(SOURCE_OUTAGES, {type: 'geojson', data: outagesData as any});
            map.addLayer({
                id: LAYER_OUTAGES_FILL,
                type: 'fill',
                source: SOURCE_OUTAGES,
                paint: {
                    'fill-color': ['get', 'fill'],
                    'fill-opacity': ['case', ['==', ['get', 'itemId'], selectedItemRef.current?.$id ?? ''], 0.65, 0.38],
                },
            });
            map.addLayer({
                id: LAYER_OUTAGES_LINE,
                type: 'line',
                source: SOURCE_OUTAGES,
                paint: {
                    'line-color': ['get', 'line'],
                    'line-width': ['case', ['==', ['get', 'itemId'], selectedItemRef.current?.$id ?? ''], 4, 2],
                },
            });
        } else {
            (map.getSource(SOURCE_OUTAGES) as any).setData(outagesData);
        }
    }, []);

    /** Reuses unchanged DOM markers and updates their selection state. */
    const updateMarkers = useCallback(() => {
        const map = mapRef.current;
        const maplibre = maplibreRef.current;
        if (!map || !maplibre) {
            return;
        }

        const data = dataRef.current;
        const markersByKey = markersByKeyRef.current;
        const selectedId = selectedItemRef.current?.$id;
        const seenKeys = new Set<string>();

        // Home marker (fixed key)
        if (data?.home) {
            const homeKey = '__home__';
            seenKeys.add(homeKey);
            const homeLngLat: [number, number] = [data.home.longitude, data.home.latitude];
            const existingHome = markersByKey.get(homeKey);
            if (existingHome) {
                const current = existingHome.marker.getLngLat();
                if (current.lng !== homeLngLat[0] || current.lat !== homeLngLat[1]) {
                    existingHome.marker.setLngLat(homeLngLat);
                }
            } else {
                const homeTitle = i18n.t('map.item.yourLocation');
                const {element, circle, titleEl, pinEl} = createMarkerElement(
                    '⌂', customColors.pink, false, homeTitle, 'home');
                circle.style.background = customColors.pink;
                const homeImg = circle.querySelector('img');
                if (homeImg) {
                    homeImg.style.width = '70%';
                    homeImg.style.height = '70%';
                }
                const homeMarker = new maplibre.Marker({element, anchor: 'bottom'})
                    .setLngLat(homeLngLat)
                    .addTo(map);
                markersByKey.set(homeKey, {
                    marker: homeMarker,
                    itemIds: [],
                    items: [],
                    element,
                    circleDiv: circle,
                    titleEl,
                    pinEl,
                    contentKey: '__home__',
                    defaultTitle: homeTitle,
                });
            }
        }

        // Zones and outages keep one marker per item (at the polygon center)
        data?.list.forEach(item => {
            const type = getMapaDataType(item);
            if (type === MapDataType.ECOPUNTOS || type === MapDataType.CITY_EVENTS) {
                return;
            }
            const pointConfig = getPointMarkerConfig(item);
            if (!pointConfig) {
                return;
            }
            pointConfig.coordinates.forEach((location, coordIdx) => {
                const key = `${item.$id}-${coordIdx}`;
                seenKeys.add(key);
                const selected = selectedId === item.$id;
                const contentKey = `${pointConfig.icon}|${pointConfig.label}|${pointConfig.color}|${pointConfig.title}`;

                const existing = markersByKey.get(key);
                if (existing && existing.contentKey === contentKey) {
                    // Existing marker: update position and border only
                    const current = existing.marker.getLngLat();
                    if (current.lng !== location.longitude || current.lat !== location.latitude) {
                        existing.marker.setLngLat([location.longitude, location.latitude]);
                    }
                    existing.items = [item];
                    applyMarkerSelected(existing, selected);
                    return;
                }

                // Content changed or missing: recreate
                existing?.marker.remove();
                markersByKey.delete(key);
                const {element, circle, titleEl, pinEl} = createMarkerElement(
                    pointConfig.label, pointConfig.color, selected, pointConfig.title, pointConfig.icon);
                element.addEventListener('click', event => {
                    event.preventDefault();
                    event.stopPropagation();
                    const currentItem = dataRef.current?.list.find(d => d.$id === item.$id);
                    const current = markersByKeyRef.current.get(key)?.marker.getLngLat();
                    onMapPressRef.current(currentItem ?? item,
                        current ? {latitude: current.lat, longitude: current.lng} : location);
                });
                const marker = new maplibre.Marker({element, anchor: 'bottom'})
                    .setLngLat([location.longitude, location.latitude])
                    .addTo(map);
                const entry: MarkerEntry = {
                    marker,
                    itemIds: [item.$id],
                    items: [item],
                    element,
                    circleDiv: circle,
                    titleEl,
                    pinEl,
                    contentKey,
                    defaultTitle: pointConfig.title,
                };
                applyMarkerSelected(entry, selected);
                markersByKey.set(key, entry);
            });
        });

        // Point items: co-located ones collapse into a "+N" group marker
        groupMapPoints(data?.list ?? []).forEach(group => {
            const cfg = getGroupMarkerConfig(group);
            if (!cfg) {
                return;
            }
            const key = `g:${group.key}`;
            seenKeys.add(key);
            const itemIds = group.items.map(i => i.$id);
            const selected = (!!selectedId && itemIds.includes(selectedId))
                || group.key === selectedGroupKeyRef.current;
            const member = selectedId ? group.items.find(i => i.$id === selectedId) : undefined;
            const memberTitle = member ? getItemTitle(member) : cfg.title;
            const contentKey = `${cfg.icon}|${cfg.label}|${cfg.color}|${cfg.title}|${itemIds.join(',')}`;

            const existing = markersByKey.get(key);
            if (existing && existing.contentKey === contentKey) {
                const point = convertFromPoint(group.point);
                const current = existing.marker.getLngLat();
                if (current.lng !== point.longitude || current.lat !== point.latitude) {
                    existing.marker.setLngLat([point.longitude, point.latitude]);
                }
                // Refresh the snapshot so clicks/labels never go stale
                existing.group = group;
                existing.itemIds = itemIds;
                existing.items = group.items;
                existing.defaultTitle = cfg.title;
                applyMarkerSelected(existing, selected);
                existing.titleEl.innerText = memberTitle;
                existing.element.setAttribute('aria-label', memberTitle);
                return;
            }

            existing?.marker.remove();
            markersByKey.delete(key);
            const {element, circle, titleEl, pinEl} = createMarkerElement(
                cfg.label, cfg.color, selected, memberTitle, cfg.icon,
                group.items.length > 1 ? group.items.length : undefined);
            element.addEventListener('click', event => {
                event.preventDefault();
                event.stopPropagation();
                // Resolve members from the current entry/data snapshot
                const entry = markersByKeyRef.current.get(key);
                const currentGroup = entry?.group;
                if (!currentGroup) {
                    return;
                }
                const items = currentGroup.items.map(member =>
                    dataRef.current?.list.find(d => d.$id === member.$id) ?? member);
                if (!items.length) {
                    return;
                }
                onMapPressRef.current(items.length === 1 ? items[0] : {...currentGroup, items},
                    convertFromPoint(currentGroup.point));
            });
            const point = convertFromPoint(group.point);
            const marker = new maplibre.Marker({element, anchor: 'bottom'})
                .setLngLat([point.longitude, point.latitude])
                .addTo(map);
            const entry: MarkerEntry = {
                marker,
                itemIds,
                items: group.items,
                element,
                circleDiv: circle,
                titleEl,
                pinEl,
                contentKey,
                defaultTitle: cfg.title,
                group,
            };
            applyMarkerSelected(entry, selected);
            markersByKey.set(key, entry);
        });

        // Remove markers no longer present in data
        for (const [key, entry] of markersByKey) {
            if (!seenKeys.has(key)) {
                entry.marker.remove();
                markersByKey.delete(key);
            }
        }

        scheduleLabelLayout();
    }, [scheduleLabelLayout]);

    const renderData = useCallback(() => {
        updatePolygonSources();
        updateMarkers();
    }, [updatePolygonSources, updateMarkers]);

    const renderDataEvent = useEffectEvent(renderData);

    /** Updates selection without rebuilding map data. */
    const updateSelection = useCallback(() => {
        const map = mapRef.current;
        if (!map) {
            return;
        }
        const selectedId = props.selectedItem?.$id ?? '';
        const groupKey = props.selectedGroupKey ?? '';

        // Layers compare itemId against a literal in their paint
        // expressions; setPaintProperty updates the literal only.
        if (map.getLayer(LAYER_ZONES_FILL)) {
            map.setPaintProperty(LAYER_ZONES_FILL, 'fill-opacity',
                ['case', ['==', ['get', 'itemId'], selectedId], 0.65, 0.45]);
            map.setPaintProperty(LAYER_ZONES_LINE, 'line-width',
                ['case', ['==', ['get', 'itemId'], selectedId], 4, 2]);
        }
        if (map.getLayer(LAYER_OUTAGES_FILL)) {
            map.setPaintProperty(LAYER_OUTAGES_FILL, 'fill-opacity',
                ['case', ['==', ['get', 'itemId'], selectedId], 0.65, 0.38]);
            map.setPaintProperty(LAYER_OUTAGES_LINE, 'line-width',
                ['case', ['==', ['get', 'itemId'], selectedId], 4, 2]);
        }

        // Markers: toggle selected class and refresh group pill text
        const markersByKey = markersByKeyRef.current;
        for (const entry of markersByKey.values()) {
            const selected = entry.itemIds.includes(selectedId) || entry.group?.key === groupKey;
            applyMarkerSelected(entry, selected, now);
            if (entry.group) {
                const member = selectedId ? entry.group.items.find(i => i.$id === selectedId) : undefined;
                const title = member ? getItemTitle(member) : entry.defaultTitle;
                entry.titleEl.innerText = title;
                entry.element.setAttribute('aria-label', title);
            }
        }
        scheduleLabelLayout();
    }, [props.selectedItem?.$id, props.selectedGroupKey, scheduleLabelLayout, now]);

    const clearRenderedData = useCallback(() => {
        const map = mapRef.current;
        if (!map) {
            return;
        }

        markersByKeyRef.current.forEach(entry => entry.marker.remove());
        markersByKeyRef.current.clear();

        [LAYER_ZONES_FILL, LAYER_ZONES_LINE, LAYER_OUTAGES_FILL, LAYER_OUTAGES_LINE].forEach(layerId => {
            if (map.getLayer(layerId)) {
                map.removeLayer(layerId);
            }
        });

        [SOURCE_ZONES, SOURCE_OUTAGES].forEach(sourceId => {
            if (map.getSource(sourceId)) {
                map.removeSource(sourceId);
            }
        });
    }, []);

    useImperativeHandle(ref, () => ({
        moveToRegion(region: LatLng, zoom = MAP_ZOOM.CLOSE) {
            mapRef.current?.flyTo({
                center : [region.longitude, region.latitude],
                zoom,
                duration : 600,
            });
        },
    }), []);

    useEffect(() => {
        let mounted = true;

        const initializeMap = async () => {
            if (!containerRef.current || mapRef.current) {
                return;
            }

            // maplibre-gl v6 is ESM-only and Metro has packageExports disabled, so the bundle is imported by path.
            const [maplibre, tileProvider] = await Promise.all([
                import('maplibre-gl/dist/maplibre-gl.mjs'),
                resolveMapTileProvider(),
            ]);
            if (!mounted || !containerRef.current) {
                return;
            }
            onTileProviderChangeRef.current?.(tileProvider);

            // ESM worker is served as a static asset (see scripts/copy-maplibre-worker.js).
            maplibre.setWorkerUrl('/maplibre-gl-worker.mjs');
            maplibreRef.current = maplibre;

            const map = new maplibre.Map({
                container : containerRef.current,
                style : getMapStyleObject(tileProvider) as never,
                center : [MAP_CENTER.longitude, MAP_CENTER.latitude],
                zoom : MAP_ZOOM.FAR,
                minZoom : MAP_ZOOM.MIN,
                maxZoom : MAP_ZOOM.MAX,
                maxBounds : [
                    [MAP_BOUNDS_CONFIG[0], MAP_BOUNDS_CONFIG[1]],
                    [MAP_BOUNDS_CONFIG[2], MAP_BOUNDS_CONFIG[3]],
                ],
                attributionControl : false,
            });

            map.addControl(new maplibre.NavigationControl({showCompass : true, showZoom : true}), 'top-right');

            map.on('move', scheduleLabelLayout);

            map.on('click', () => {
                onMapPressRef.current();
            });

            mapRef.current = map;

            const onLoad = () => {
                renderDataEvent();
                map.resize();
            };

            if (map.isStyleLoaded()) {
                onLoad();
            }
            else {
                map.once('load', onLoad);
            }
        };

        void initializeMap();

        return () => {
            mounted = false;
            if (labelRafRef.current) {
                cancelAnimationFrame(labelRafRef.current);
                labelRafRef.current = 0;
            }
            clearRenderedData();
            mapRef.current?.remove();
            mapRef.current = null;
            maplibreRef.current = null;
        };
        // The map instance is created once; live data is read on load via the effect event.
    }, [clearRenderedData, scheduleLabelLayout]);

    // Update data when props.data changes (setData, no layer recreation)
    useEffect(() => {
        const map = mapRef.current;
        if (!map) {
            return;
        }

        if (map.isStyleLoaded()) {
            renderData();
            return;
        }

        map.once('load', renderData);
        return () => {
            map.off('load', renderData);
        };
    }, [props.data, renderData]);

    // Update selection only when props.selectedItem changes (no setData)
    useEffect(() => {
        const map = mapRef.current;
        if (!map || !map.isStyleLoaded()) {
            return;
        }
        updateSelection();
    }, [updateSelection]);

    useEffect(() => {
        const handleResize = () => {
            mapRef.current?.resize();
            scheduleLabelLayout();
        };
        window.addEventListener('resize', handleResize);
        return () => {
            window.removeEventListener('resize', handleResize);
        };
    }, [scheduleLabelLayout]);

    return (
        <View style={styles.container}>
            <div ref={containerRef} style={CONTAINER_STYLE}/>
        </View>
    )
});

MapCanvas.displayName = 'MapCanvas';

export default MapCanvas;
