import {getUserPosition} from "@/services/location-service";
import {convertUserLocation, pointInsideZone} from "@/services/map-service";
import {findCityNews, findCityNewsByUserSave, findZones} from "@/services/data-service";
import {CityNew} from "@/utils/types/database";
import {CityNewsFilter, CityNewType} from "@/utils/types/shared-types";
import i18n from "@/i18n";
import {getDayDiffFrom, getHoursDiffFrom} from "@/utils/times";

type BadgeState = {
    text: string,
    contrast: boolean,
    icon? : string,
    isClose : boolean
}

export async function getUserZoneByLocation() {
    try {
        const userLocation = await getUserPosition();
        if(userLocation) {
            const region = convertUserLocation(userLocation);
            let zones = await findZones();
            if(zones) {
                for (let zone of zones) {
                    if (pointInsideZone(region, zone.polygon[0])) return zone;
                }
            }
        }
    } catch (_) {
    }
    return null;
}

export async function getCityNews(filter : CityNewsFilter) : Promise<CityNew[] | null> {
    if(filter.types.includes(CityNewType.SAVED_ONLY)) {
        return findCityNewsByUserSave(filter.page, filter.userId ?? '-1', filter.types.includes(CityNewType.EVENTS_ONLY));
    }
    else {
        return findCityNews(filter);
    }
}

export function getAnnouncementStatus(startDate?: number | null, endDate?: number | null): BadgeState | null {
    const now = new Date().getTime();
    const CLOSE_HOURS = 8;
    const ALMOST_HOURS = 1;

    if(startDate) {
        if(startDate > now) {
            const dayDiff = getDayDiffFrom(startDate, now);
            if(dayDiff > 1) {
                return {text: i18n.t('home.announcements.status.days', {count: dayDiff}), contrast: true, isClose: false};
            }
            else if(dayDiff) {
                return {text: i18n.t('home.announcements.status.tomorrow'), contrast: true, isClose: false};
            }
            else {
                const hoursDiff = getHoursDiffFrom(startDate, now);
                if(hoursDiff > CLOSE_HOURS) {
                    return {text: i18n.t('home.announcements.status.today'), contrast: true, isClose: true};
                }
                else if(hoursDiff > ALMOST_HOURS) {
                    return {text: i18n.t('home.announcements.status.close', {count: Math.ceil(hoursDiff)}), contrast: true, icon : 'alert-decagram', isClose: true};
                }
                else {
                    return {text: i18n.t('home.announcements.status.almost'), contrast: true, icon : 'alert-decagram', isClose: true};
                }
            }
        }
        else if(endDate && now < endDate) {
            return {text: i18n.t('home.announcements.status.now'), contrast: true, icon : 'alert-decagram', isClose: true};
        }
    }
    if(endDate && endDate < now) {
        return {text: i18n.t('home.announcements.status.finished'), contrast: false, icon : 'information', isClose: false};
    }

    return null;
}

export const NEWS_SITE = "https://santafenoticias.gob.ar/";
export const INSTAGRAM = "https://www.instagram.com/santafecapitalok/";