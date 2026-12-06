import {CityNewEvent, PowerOutage} from "@/utils/types/database";
import {LatLng} from "@/utils/types/shared-types";
import {getDistanceFromPointToZone} from "@/services/map-service";

type SortableAnnouncement = {
    startDate: number | null,
    endDate: number | null,
    $createdAt: string,
}

// Active announcements first (in progress by nearest end, upcoming by nearest start),
// then finished ones, most recently ended first.
export function sortPowerOutages(items: PowerOutage[], home: LatLng | undefined, now: number) {
    return sortAnnouncements(items, now, (first, second) => compareOutageProximity(first, second, home));
}

export function sortCityEvents(items: CityNewEvent[], now: number) {
    return sortAnnouncements(items, now, () => 0);
}

function sortAnnouncements<T extends SortableAnnouncement>(
    items: T[],
    now: number,
    compareProximity: (first: T, second: T) => number,
) {
    return [...items].sort((first, second) => {
        const firstFinished = isFinished(first, now);
        if (firstFinished !== isFinished(second, now)) {
            return firstFinished ? 1 : -1;
        }
        if (firstFinished) {
            return compareNullableDates(second.endDate, first.endDate) || compareFallback(first, second);
        }

        const firstInProgress = isInProgress(first, now);
        const secondInProgress = isInProgress(second, now);
        if (firstInProgress !== secondInProgress) {
            return firstInProgress ? -1 : 1;
        }

        // In-progress announcements end soonest first; upcoming ones start soonest first.
        const dateComparison = firstInProgress
            ? compareNullableDates(first.endDate, second.endDate)
            : compareNullableDates(first.startDate, second.startDate);
        if (dateComparison !== 0) {
            return dateComparison;
        }

        const proximityComparison = compareProximity(first, second);
        if (proximityComparison !== 0) {
            return proximityComparison;
        }

        return compareFallback(first, second);
    });
}

// Items with a measurable distance go nearest first; without one, items with a
// recognized location still precede those without.
function compareOutageProximity(first: PowerOutage, second: PowerOutage, home?: LatLng) {
    const firstDistance = getPowerOutageDistance(first, home);
    const secondDistance = getPowerOutageDistance(second, home);
    if (firstDistance !== undefined && secondDistance !== undefined && firstDistance !== secondDistance) {
        return firstDistance - secondDistance;
    }
    if (firstDistance !== undefined) {
        return -1;
    }
    if (secondDistance !== undefined) {
        return 1;
    }
    const firstLocated = Boolean(first.polygon?.length);
    if (firstLocated !== Boolean(second.polygon?.length)) {
        return firstLocated ? -1 : 1;
    }
    return 0;
}

function getPowerOutageDistance(item: PowerOutage, home?: LatLng) {
    if (!home || !item.polygon?.length) {
        return undefined;
    }
    return getDistanceFromPointToZone(home, item.polygon[0]);
}

function isFinished(item: SortableAnnouncement, now: number) {
    return item.endDate !== null && item.endDate !== undefined && item.endDate < now;
}

function isInProgress(item: SortableAnnouncement, now: number) {
    return item.startDate !== null && item.startDate !== undefined && item.startDate <= now;
}

function compareNullableDates(first?: number | null, second?: number | null) {
    if (first !== null && first !== undefined && second !== null && second !== undefined) {
        return first - second;
    }
    if (first !== null && first !== undefined) {
        return -1;
    }
    if (second !== null && second !== undefined) {
        return 1;
    }
    return 0;
}

function compareFallback(first: SortableAnnouncement, second: SortableAnnouncement) {
    const startComparison = compareNullableDates(first.startDate, second.startDate);
    if (startComparison !== 0) {
        return startComparison;
    }
    const endComparison = compareNullableDates(first.endDate, second.endDate);
    if (endComparison !== 0) {
        return endComparison;
    }
    return Date.parse(second.$createdAt) - Date.parse(first.$createdAt);
}
