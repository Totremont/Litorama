import {forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState} from "react";
import {Map, Camera, CameraRef, MapRef, TransformRequestManager} from "@maplibre/maplibre-react-native";
import {NativeSyntheticEvent} from "react-native";
import type {PressEvent} from "@maplibre/maplibre-react-native";
import {File, Paths} from "expo-file-system";
import {MAP_PILLS_HASH, MAP_PILLS_PNG_BASE64} from "@/assets/icons/map-pills-png";
import {spacing} from "@/utils/react";
import {LatLng} from "@/utils/types/shared-types";
import {
    AnyMapDataType,
    DEFAULT_MAP_TILE_PROVIDER,
    getMapStyleObject,
    MAP_BOUNDS_CONFIG,
    MAP_INITIAL_VIEW_STATE,
    MAP_ZOOM,
    MapData,
    MapPointGroup,
    MapTileProvider,
    resolveMapTileProvider,
} from "@/services/map-service";
import MarkerDrawer, {getSelectableIconLayerIds, resolveMarkerFeature} from "@/components/map/MarkerDrawer";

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

let markerSpritePromise: Promise<string> | undefined;

// OpenStreetMap's tile policy requires a custom User-Agent; re-adding the id updates it
export function registerOpenStreetMapUserAgent() {
    TransformRequestManager.addHeader({
        id: 'openstreetmap-user-agent',
        name: 'User-Agent',
        value: 'Litorama (+https://litorama.com.ar)',
        match: /^https:\/\/tile\.openstreetmap\.org\//,
    });
}

// Embedded as base64: release Android builds ship images as drawables that expo-asset cannot copy
export function prepareMarkerSprite(): Promise<string> {
    markerSpritePromise ??= (async () => {
        const prefix = new File(Paths.cache, `map-pills-${MAP_PILLS_HASH}`).uri;
        const metadata = JSON.stringify(require('../../assets/icons/map-pills.json'));
        for (const suffix of ['', '@2x']) {
            const image = new File(`${prefix}${suffix}.png`);
            if (!image.exists) {
                image.write(MAP_PILLS_PNG_BASE64, {encoding: 'base64'});
            }
            const json = new File(`${prefix}${suffix}.json`);
            json.write(metadata);
        }
        return prefix;
    })().catch(error => {
        markerSpritePromise = undefined;
        console.warn(`map: could not prepare map-pills sprite: ${error}`);
        throw error;
    });
    return markerSpritePromise;
}

const MapCanvas = forwardRef<MapCanvasHandle, MapCanvasProps>((props, ref) => {
    const cameraRef = useRef<CameraRef>(null);
    const mapRef = useRef<MapRef>(null);
    // Starts with the preferred provider and switches without remounting the map
    const [tileProvider, setTileProvider] = useState(DEFAULT_MAP_TILE_PROVIDER);
    const [spritePrefix, setSpritePrefix] = useState<string>();
    const mapStyle = useMemo(() => JSON.stringify({
        ...getMapStyleObject(tileProvider),
        ...(spritePrefix ? {sprite: spritePrefix} : {}),
    }), [tileProvider, spritePrefix]);
    const {onMapPress} = props;
    const dataRef = useRef(props.data);
    useEffect(() => {
        dataRef.current = props.data;
    });

    useImperativeHandle(ref, () => ({
        moveToRegion(region: LatLng, zoom = MAP_ZOOM.CLOSE) {
            cameraRef.current?.flyTo({center : [region.longitude, region.latitude], duration : 600, zoom})
        },
    }), []);

    useEffect(() => {
        let mounted = true;
        prepareMarkerSprite().then(prefix => {
            if (mounted) {
                setSpritePrefix(prefix);
            }
        }).catch(() => {});
        return () => {
            mounted = false;
        };
    }, []);

    const {onTileProviderChange} = props;
    useEffect(() => {
        onTileProviderChange?.(tileProvider);
    }, [tileProvider, onTileProviderChange]);

    useEffect(() => {
        let mounted = true;
        registerOpenStreetMapUserAgent();
        void resolveMapTileProvider().then(provider => {
            if (mounted) {
                setTileProvider(provider);
            }
        });
        return () => {
            mounted = false;
        };
    }, []);

    const onMapTapped = useCallback((event: NativeSyntheticEvent<PressEvent>) => {
        const layerIds = getSelectableIconLayerIds(dataRef.current);
        if (!layerIds.length) {
            onMapPress();
            return;
        }
        const point = event.nativeEvent.point;
        mapRef.current?.queryRenderedFeatures(point, {layers: layerIds})
            .then(features => {
                const resolved = features.length
                    ? resolveMarkerFeature(features[0], dataRef.current)
                    : undefined;
                if (resolved) {
                    onMapPress(resolved.target, resolved.coordinate);
                } else {
                    onMapPress();
                }
            })
            .catch(() => onMapPress());
    }, [onMapPress]);

    return (
        <Map
            ref={mapRef}
            attribution={false}
            style={{height: "100%"}}
            mapStyle={mapStyle}
            onPress={onMapTapped}
            compassHiddenFacingNorth={false}
            compassPosition={{top: spacing.CUSTOM(20), right: spacing.NORMAL}}
        >
            <Camera
                ref={cameraRef}
                initialViewState={MAP_INITIAL_VIEW_STATE}
                minZoom={MAP_ZOOM.MIN}
                maxZoom={MAP_ZOOM.MAX}
                maxBounds={MAP_BOUNDS_CONFIG}
            />
            <MarkerDrawer data={props.data} selectedItem={props.selectedItem} selectedGroupKey={props.selectedGroupKey}/>
        </Map>
    )
});

MapCanvas.displayName = 'MapCanvas';

export default MapCanvas;
