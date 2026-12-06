import {getAnnouncementStatus, getCityNews, getUserZoneByLocation} from '@/services/home-service';
import {CityNewType} from '@/utils/types/shared-types';
import type {Zone} from '@/utils/types/database';

jest.mock('@/services/location-service', () => ({
    getUserPosition: jest.fn(),
}));
jest.mock('@/services/map-service', () => ({
    convertUserLocation: jest.fn(),
    pointInsideZone: jest.fn(),
}));
jest.mock('@/services/data-service', () => ({
    findCityNews: jest.fn(),
    findCityNewsByUserSave: jest.fn(),
    findZones: jest.fn(),
}));
jest.mock('@/i18n', () => ({
    __esModule: true,
    default: {t: (key: string) => key},
}));

import {getUserPosition} from '@/services/location-service';
import * as MapService from '@/services/map-service';
import * as DataService from '@/services/data-service';

const mockGetUserPosition = getUserPosition as jest.Mock;
const mockConvertUserLocation = MapService.convertUserLocation as jest.Mock;
const mockPointInsideZone = MapService.pointInsideZone as jest.Mock;
const mockFindCityNews = DataService.findCityNews as jest.Mock;
const mockFindCityNewsByUserSave = DataService.findCityNewsByUserSave as jest.Mock;
const mockFindZones = DataService.findZones as jest.Mock;

beforeEach(() => {
    jest.resetAllMocks();
});

describe('getAnnouncementStatus', () => {
    // now = 2026-08-30T15:00:00Z == 12:00 Argentina (UTC-3)
    const NOW = new Date('2026-08-30T15:00:00Z');

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
    });
    afterEach(() => {
        jest.useRealTimers();
    });

    it('días (>1) cuando el evento está a varios días', () => {
        const startDate = NOW.getTime() + 3 * 24 * 60 * 60 * 1000;
        const badge = getAnnouncementStatus(startDate);
        expect(badge).not.toBeNull();
        expect(badge!.isClose).toBe(false);
        expect(badge!.text).toBe('home.announcements.status.days');
    });

    it('mañana cuando el evento es al día siguiente (mismo rango <24h, día distinto)', () => {
        // 00:30 Argentina on 08/31 == 03:30 UTC on 08/31
        const startDate = new Date('2026-08-31T03:30:00Z').getTime();
        const badge = getAnnouncementStatus(startDate);
        expect(badge).not.toBeNull();
        expect(badge!.isClose).toBe(false);
        expect(badge!.text).toBe('home.announcements.status.tomorrow');
    });

    it('hoy cuando faltan más de 8 horas el mismo día', () => {
        // 22:00 Argentina on 08/30 == 01:00 UTC on 08/31 (same day in Argentina)
        const startDate = new Date('2026-08-31T01:00:00Z').getTime();
        const badge = getAnnouncementStatus(startDate);
        expect(badge).not.toBeNull();
        expect(badge!.isClose).toBe(true);
        expect(badge!.text).toBe('home.announcements.status.today');
    });

    it('cercano cuando faltan entre 1 y 8 horas', () => {
        // +5h: 17:00 Argentina
        const startDate = NOW.getTime() + 5 * 60 * 60 * 1000;
        const badge = getAnnouncementStatus(startDate);
        expect(badge).not.toBeNull();
        expect(badge!.isClose).toBe(true);
        expect(badge!.icon).toBe('alert-decagram');
        expect(badge!.text).toBe('home.announcements.status.close');
    });

    it('inminente cuando faltan 1 hora o menos', () => {
        const startDate = NOW.getTime() + 30 * 60 * 1000;
        const badge = getAnnouncementStatus(startDate);
        expect(badge).not.toBeNull();
        expect(badge!.isClose).toBe(true);
        expect(badge!.icon).toBe('alert-decagram');
        expect(badge!.text).toBe('home.announcements.status.almost');
    });

    it('en curso cuando ya empezó y no terminó', () => {
        const startDate = NOW.getTime() - 60 * 60 * 1000;
        const endDate = NOW.getTime() + 60 * 60 * 1000;
        const badge = getAnnouncementStatus(startDate, endDate);
        expect(badge).not.toBeNull();
        expect(badge!.isClose).toBe(true);
        expect(badge!.text).toBe('home.announcements.status.now');
    });

    it('finalizado cuando endDate ya pasó', () => {
        const endDate = NOW.getTime() - 60 * 60 * 1000;
        const badge = getAnnouncementStatus(undefined, endDate);
        expect(badge).not.toBeNull();
        expect(badge!.isClose).toBe(false);
        expect(badge!.contrast).toBe(false);
        expect(badge!.icon).toBe('information');
        expect(badge!.text).toBe('home.announcements.status.finished');
    });

    it('null cuando no hay fechas', () => {
        expect(getAnnouncementStatus()).toBeNull();
    });
});

describe('getCityNews', () => {
    it('usa findCityNewsByUserSave cuando el filtro incluye SAVED_ONLY', async () => {
        mockFindCityNewsByUserSave.mockResolvedValue([]);
        const filter = {types: [CityNewType.SAVED_ONLY, CityNewType.EVENTS_ONLY], page: {limit: 25, offset: 0}, userId: 'u1'};
        await getCityNews(filter);
        expect(mockFindCityNewsByUserSave).toHaveBeenCalledWith({limit: 25, offset: 0}, 'u1', true);
        expect(mockFindCityNews).not.toHaveBeenCalled();
    });
    it('usa findCityNews cuando el filtro no incluye SAVED_ONLY', async () => {
        mockFindCityNews.mockResolvedValue([]);
        const filter = {types: [CityNewType.SANTA_FE], page: {limit: 25, offset: 0}, userId: 'u1'};
        await getCityNews(filter);
        expect(mockFindCityNews).toHaveBeenCalledWith(filter);
        expect(mockFindCityNewsByUserSave).not.toHaveBeenCalled();
    });
});

describe('getUserZoneByLocation', () => {
    it('devuelve null si la posición del usuario falla', async () => {
        mockGetUserPosition.mockRejectedValue(new Error('denied'));
        await expect(getUserZoneByLocation()).resolves.toBeNull();
    });
    it('devuelve null si no hay posición disponible', async () => {
        mockGetUserPosition.mockResolvedValue(null);
        await expect(getUserZoneByLocation()).resolves.toBeNull();
    });
    it('devuelve null si falla la búsqueda de zonas', async () => {
        mockGetUserPosition.mockResolvedValue({coords: {latitude: -31.6, longitude: -60.7}});
        mockConvertUserLocation.mockReturnValue({latitude: -31.6, longitude: -60.7});
        mockFindZones.mockRejectedValue(new Error('network'));
        await expect(getUserZoneByLocation()).resolves.toBeNull();
    });
    it('devuelve la zona cuando el usuario está dentro de ella', async () => {
        mockGetUserPosition.mockResolvedValue({coords: {latitude: -31.6, longitude: -60.7}});
        mockConvertUserLocation.mockReturnValue({latitude: -31.6, longitude: -60.7});
        const zone = {$id: 'z1', polygon: [[[-60.7, -31.6]]]} as Zone;
        mockFindZones.mockResolvedValue([zone]);
        mockPointInsideZone.mockReturnValue(true);
        const result = await getUserZoneByLocation();
        expect(result).toBe(zone);
    });
    it('devuelve null si hay zonas pero ninguna contiene al usuario', async () => {
        mockGetUserPosition.mockResolvedValue({coords: {latitude: -31.6, longitude: -60.7}});
        mockConvertUserLocation.mockReturnValue({latitude: -31.6, longitude: -60.7});
        mockFindZones.mockResolvedValue([{$id: 'z1', polygon: [[[-60.7, -31.6]]]} as Zone]);
        mockPointInsideZone.mockReturnValue(false);
        await expect(getUserZoneByLocation()).resolves.toBeNull();
    });
});
