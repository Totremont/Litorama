import {Dimensions, Platform} from "react-native";
import {Image} from 'expo-image';
import {iconSize} from "@/utils/react";

const iconsMap : Record<string, any> = {
    'foil-roll' : require('@/assets/icons/foil-roll.png'),
    'cereal' : require('@/assets/icons/cereal.png'),
    'coffee-cup' : require('@/assets/icons/coffee-cup.png'),
    'glass-jar' : require('@/assets/icons/glass-jar.png'),
    'pant' : require('@/assets/icons/pant.png'),
    'soda-can' : require('@/assets/icons/soda-can.png'),
    'tin-can' : require('@/assets/icons/tin-can.png'),
    'link-broken' : require('@/assets/icons/link-broken.png'),
    'beer-bottle' : require('@/assets/icons/beer-bottle.png'),
    'water-bottle' : require('@/assets/icons/water-bottle.png'),
    'dispenser' : require('@/assets/icons/dispenser.png'),
    'bolt-inverted' : require('@/assets/icons/bolt-inverted.png'),
    'bolt-filled' : require('@/assets/icons/bolt-filled.png'),
    'bolt-urgent' : require('@/assets/icons/bolt-urgent.png'),
    'newspaper' : require('@/assets/icons/newspaper.png'),
    'recycle' : require('@/assets/icons/recycle.png'),
    'home' : require('@/assets/icons/home.png'),
    'recycle-filled' : require('@/assets/icons/recycle-filled.png'),
    'recycle-carga-filled' : require('@/assets/icons/recycle-carga-filled.png'),
    'truck-filled' : require('@/assets/icons/truck-filled.png'),
    'newspaper-filled' : require('@/assets/icons/newspaper-filled.png'),
    'assignment' : require('@/assets/icons/categories/assignment.png'),
    'ball' : require('@/assets/icons/categories/ball.png'),
    'bell' : require('@/assets/icons/categories/bell.png'),
    'book' : require('@/assets/icons/categories/book.png'),
    'building' : require('@/assets/icons/categories/building.png'),
    'bus' : require('@/assets/icons/categories/bus.png'),
    'gender' : require('@/assets/icons/categories/gender.png'),
    'graduate' : require('@/assets/icons/categories/graduate.png'),
    'handshake' : require('@/assets/icons/categories/handshake.png'),
    'health' : require('@/assets/icons/categories/health.png'),
    'law' : require('@/assets/icons/categories/law.png'),
    'leaves' : require('@/assets/icons/categories/leaves.png'),
    'mosquito' : require('@/assets/icons/categories/mosquito.png'),
    'mask' : require('@/assets/icons/categories/mask.png'),
    'newspaper-cat' : require('@/assets/icons/categories/newspaper.png'),
    'police' : require('@/assets/icons/categories/police.png'),
    'road-closed' : require('@/assets/icons/categories/road-closed.png'),
    'shield' : require('@/assets/icons/categories/shield.png'),
    'siren' : require('@/assets/icons/categories/siren.png'),
    'tools' : require('@/assets/icons/categories/tools.png'),
    'event' : require('@/assets/icons/categories/event.png'),
    'luggage' : require('@/assets/icons/categories/luggage.png'),
    'home-filled' : require('@/assets/icons/home-filled.png'),
    'marker' : require('@/assets/icons/categories/marker.png'),
    'label-pill' : require('@/assets/icons/label-pill.png'),

}

const shapesMap : Record<string, any> = {
    'shape-3' : require('@/assets/shapes/shape-3.png'),
}

const imagesMap : Record<string, any> = {
    'new-placeholder' : require('@/assets/images/new-placeholder.png'),
    'image-placeholder' : require('@/assets/images/image-placeholder.png'),
    'map' : require('@/assets/images/map.jpg'),
    'santa-fe' : require('@/assets/images/santa-fe.jpg'),
    'ecopunto' : require('@/assets/images/ecopunto.jpg'),
    'ecocarga' : require('@/assets/images/ecocarga.jpg'),
    'truck-zone' : require('@/assets/images/truck-zone.jpg'),
    'power-outage' : require('@/assets/images/power-outage.jpg'),
    'photo-gif' : require('@/assets/gifs/photo-gallery.svg'),
    'notification-icon' : require('@/assets/images/notification-icon.png'),
    'maptiler-logo' : require('@/assets/images/maptiler-logo.png'),
}

// The channel name and description are translated in app.notificationChannel
export const notifications = {
    CHANNEL_ID : 'litorama-channel'
}

export const network = {
    TIMEOUT : 10000
}

export const externalWebSites = {
    powerOutage : 'https://epe.santafe.gov.ar/institucional/trabajos-programados',
    reportIssue : 'https://github.com/Totremont/litorama/issues/new',
    santaFe : {
        site : 'https://santafeciudad.gov.ar/',
        instagram : 'https://www.instagram.com/santafecapitalok/',
        youtube : 'https://www.youtube.com/user/santafeciudadvideos',
    },
    santoTome : {
        site : 'https://www.santotome.gob.ar/',
        facebook : 'https://www.facebook.com/municipalidad.st',
        instagram : 'https://www.instagram.com/santotome.municipalidad/',
    },
    author : {
        github : 'https://github.com/Totremont',
        linkedin : 'https://www.linkedin.com/in/ezequielizaguirre/',
    },
}

export function thisOrThat(first : any, fallback : any) {
    return first ? first : fallback;
}

export function actionByPlatform<T>(
    androidAction : () => T, webAction : () => T
) {
    if (Platform.OS === 'android') {
        if(androidAction) {
            return androidAction();
        }
    } if(Platform.OS == 'web') {
        if(webAction) {
            return webAction();
        }
    } else {
        throw new Error('Unsupported platform');
    }
}

// Retry a promise-based action a specified number of times if it results in an error value
export function withRetry<T, Z>(action: () => Promise<T | Z>, errorValue: Z, retries: number = 3): Promise<T | Z> {
    return action().then(r => {
        if (r !== errorValue) {
            return r;
        } else if (retries > 0) {
            return withRetry(action, errorValue, retries - 1);
        } else {
            return errorValue;
        }
    }, _ => {
        if (retries > 0) {
            return withRetry(action, errorValue, retries - 1);
        } else {
            return errorValue;
        }
    })
}

// Can be used in the paper's 'icon' attribute to add custom icons
export function CustomIcon(props: { src: string, color: string, size?: number }) {
    return (
        <Image
            source={iconsMap[props.src] ? iconsMap[props.src] : iconsMap['link-broken']}
            style={{width: props.size ?? iconSize.NORMAL, height: props.size ?? iconSize.NORMAL, tintColor: props.color}}
        />
    );
}

export function getIcon(src : string) {
    return iconsMap[src];
}

export function getShape(src : string) {
    return shapesMap[src];
}

export function getImage(src : string) {
    return imagesMap[src];
}

export function imageBlur() {
    return '|rF?hV%2WCj[ayj[a|j[az_NaeWBj@ayfRayfQfQM{M|azj[azf6fQfQfQIpWXofj[ayj[j[fQayWCoeoeaya}j[ayfQa{oLj?j[WVj[ayayj[fQoff7azayj[ayj[j[ayofayayayj[fQj[ayayj[ayfjj[j[ayjuayj[';
}

export function getScreenHeight() {
    return Dimensions.get('window').height;
}

export function isEnumValue<T extends Record<string, string | number>>(
    enumObj: T,
    value: unknown
): value is T[keyof T] {
    return Object.values(enumObj).includes(value as T[keyof T]);
}