import {sortCityEvents, sortPowerOutages} from '@/utils/announcements';
import {CityNew, CityNewEvent, PowerOutage} from '@/utils/types/database';
import {City, LatLng} from '@/utils/types/shared-types';

const HOUR = 60 * 60 * 1000;
const NOW = Date.parse('2025-06-15T12:00:00.000Z');

const HOME: LatLng = {latitude: -31.6, longitude: -60.7};
// Ring containing HOME -> distance 0.
const NEAR_POLYGON = [
    [-60.8, -31.7], [-60.6, -31.7], [-60.6, -31.5], [-60.8, -31.5], [-60.8, -31.7],
];
// Ring roughly 110 km away from HOME.
const FAR_POLYGON = [
    [-59.7, -31.7], [-59.5, -31.7], [-59.5, -31.5], [-59.7, -31.5], [-59.7, -31.7],
];

let nextId = 0;

function event(overrides: Partial<CityNewEvent> = {}): CityNewEvent {
    return {
        $id: `event-${nextId++}`,
        $createdAt: '2025-01-01T00:00:00.000Z',
        locations: [],
        addresses: [],
        summary: '',
        notification: null,
        title: '',
        emoji: null,
        startDate: null,
        endDate: null,
        cityNew: {} as CityNew,
        ...overrides,
    } as CityNewEvent;
}

function outage(overrides: Partial<PowerOutage> = {}): PowerOutage {
    return {
        $id: `outage-${nextId++}`,
        $createdAt: '2025-01-01T00:00:00.000Z',
        polygon: null,
        center: null,
        name: '',
        addresses: [],
        rawAddresses: [],
        city: City.SANTA_FE,
        reason: null,
        zoneType: null,
        geometryMethod: null,
        startDate: NOW - 2 * HOUR,
        endDate: NOW + 2 * HOUR,
        ...overrides,
    } as PowerOutage;
}

const ids = (items: {$id: string}[]) => items.map(item => item.$id);

describe('sortCityEvents', () => {
    it('puts active events before finished ones', () => {
        const finished = event({startDate: NOW - 3 * HOUR, endDate: NOW - HOUR});
        const active = event({startDate: NOW - HOUR, endDate: NOW + HOUR});
        expect(ids(sortCityEvents([finished, active], NOW))).toEqual([active.$id, finished.$id]);
    });

    it('orders in-progress events by nearest end date', () => {
        const endsLater = event({startDate: NOW - 3 * HOUR, endDate: NOW + 3 * HOUR});
        const endsSooner = event({startDate: NOW - 4 * HOUR, endDate: NOW + HOUR});
        expect(ids(sortCityEvents([endsLater, endsSooner], NOW))).toEqual([endsSooner.$id, endsLater.$id]);
    });

    it('orders upcoming events by nearest start date after in-progress ones', () => {
        const inProgress = event({startDate: NOW - 2 * HOUR, endDate: NOW + 3 * HOUR});
        const startsSooner = event({startDate: NOW + HOUR, endDate: NOW + 4 * HOUR});
        const startsLater = event({startDate: NOW + 2 * HOUR, endDate: NOW + 5 * HOUR});
        expect(ids(sortCityEvents([startsLater, inProgress, startsSooner], NOW)))
            .toEqual([inProgress.$id, startsSooner.$id, startsLater.$id]);
    });

    it('treats a null end date as still active', () => {
        const finished = event({startDate: NOW - 3 * HOUR, endDate: NOW - HOUR});
        const noEnd = event({startDate: NOW - 2 * HOUR, endDate: null});
        const result = sortCityEvents([finished, noEnd], NOW);
        expect(ids(result)).toEqual([noEnd.$id, finished.$id]);
    });

    it('orders finished events by most recent end date', () => {
        const endedEarlier = event({startDate: NOW - 5 * HOUR, endDate: NOW - 3 * HOUR});
        const endedRecently = event({startDate: NOW - 6 * HOUR, endDate: NOW - HOUR});
        expect(ids(sortCityEvents([endedEarlier, endedRecently], NOW)))
            .toEqual([endedRecently.$id, endedEarlier.$id]);
    });
});

describe('sortPowerOutages', () => {
    it('puts active outages before finished ones, finished by most recent end', () => {
        const finishedOld = outage({startDate: NOW - 6 * HOUR, endDate: NOW - 3 * HOUR});
        const finishedRecent = outage({startDate: NOW - 5 * HOUR, endDate: NOW - HOUR});
        const active = outage({startDate: NOW + HOUR, endDate: NOW + 2 * HOUR});
        expect(ids(sortPowerOutages([finishedRecent, active, finishedOld], HOME, NOW)))
            .toEqual([active.$id, finishedRecent.$id, finishedOld.$id]);
    });

    it('orders upcoming outages by nearest start date', () => {
        const startsLater = outage({startDate: NOW + 2 * HOUR, endDate: NOW + 4 * HOUR});
        const startsSooner = outage({startDate: NOW + HOUR, endDate: NOW + 3 * HOUR});
        expect(ids(sortPowerOutages([startsLater, startsSooner], HOME, NOW)))
            .toEqual([startsSooner.$id, startsLater.$id]);
    });

    it('uses proximity only as a tie-break for the same date', () => {
        const farButSooner = outage({
            startDate: NOW + HOUR,
            endDate: NOW + 4 * HOUR,
            polygon: [FAR_POLYGON],
        });
        const nearButLater = outage({
            startDate: NOW + 2 * HOUR,
            endDate: NOW + 4 * HOUR,
            polygon: [NEAR_POLYGON],
        });
        expect(ids(sortPowerOutages([nearButLater, farButSooner], HOME, NOW)))
            .toEqual([farButSooner.$id, nearButLater.$id]);
    });

    it('orders same-date outages by proximity to the user', () => {
        const far = outage({polygon: [FAR_POLYGON]});
        const near = outage({polygon: [NEAR_POLYGON]});
        expect(ids(sortPowerOutages([far, near], HOME, NOW))).toEqual([near.$id, far.$id]);
    });

    it('puts located outages before unlocated ones when distance cannot be measured', () => {
        const unlocated = outage({polygon: null});
        const located = outage({polygon: [FAR_POLYGON]});
        expect(ids(sortPowerOutages([unlocated, located], undefined, NOW)))
            .toEqual([located.$id, unlocated.$id]);
    });
});
