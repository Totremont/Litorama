import * as Calendar from 'expo-calendar';
import {Platform} from 'react-native';

export type CalendarEventParams = {
    title : string,
    startDate : Date,
    endDate : Date,
    notes : string,
    reminderHours : number[],
}

const APP_CALENDAR_NAME = 'Litorama';
const APP_CALENDAR_TITLE = 'Litorama';
const TIME_ZONE = 'America/Argentina/Buenos_Aires';

export async function getCalendarPermission() {
    const result = await Calendar.getCalendarPermissions();
    return result.granted;
}

async function ensureCalendarPermission() {
    const current = await Calendar.getCalendarPermissions();
    if (current.granted) {
        return true;
    }
    if (current.canAskAgain) {
        const requested = await Calendar.requestCalendarPermissions();
        return requested.granted;
    }
    return false;
}

function isGoogleSource(calendar: Calendar.ExpoCalendar) {
    const sourceType = String(calendar.source?.type ?? '').toLowerCase();
    const sourceName = String(calendar.source?.name ?? '').toLowerCase();
    const ownerAccount = String(calendar.ownerAccount ?? '').toLowerCase();
    return sourceType.includes('google')
        || sourceName.includes('google')
        || ownerAccount.includes('gmail')
        || ownerAccount.includes('google');
}

async function getWritableCalendar() {
    // entityType is iOS-only; on Android pass nothing.
    const calendars = Platform.OS === 'ios'
        ? await Calendar.getCalendars(Calendar.EntityTypes.EVENT)
        : await Calendar.getCalendars();
    const writable = calendars.filter(calendar => calendar.allowsModifications);

    return writable.find(calendar => calendar.isPrimary && isGoogleSource(calendar))
        ?? writable.find(calendar => isGoogleSource(calendar))
        ?? writable.find(calendar => calendar.isPrimary)
        ?? writable.find(calendar => calendar.title === APP_CALENDAR_TITLE || calendar.name === APP_CALENDAR_NAME)
        ?? writable[0]
        ?? null;
}

async function getOrCreateWritableCalendar() {
    const existing = await getWritableCalendar();
    if (existing) {
        return existing;
    }

    // Android emulators often have no account calendars. Create a local one.
    if (Platform.OS === 'android') {
        return Calendar.createCalendar({
            title: APP_CALENDAR_TITLE,
            name: APP_CALENDAR_NAME,
            color: '#2E7D32',
            entityType: Calendar.EntityTypes.EVENT,
            source: {
                isLocalAccount: true,
                name: APP_CALENDAR_NAME,
            } as Calendar.Source,
            ownerAccount: APP_CALENDAR_NAME,
            accessLevel: Calendar.CalendarAccessLevel.OWNER,
            timeZone: TIME_ZONE,
        });
    }

    // iOS exposes a default calendar when permissions are granted.
    return Calendar.getDefaultCalendarSync();
}

export async function createCalendarEvent(params : CalendarEventParams) {
    const granted = await ensureCalendarPermission();
    if (!granted) {
        return null;
    }

    const calendar = await getOrCreateWritableCalendar();
    if (!calendar) {
        return null;
    }

    const alarms = params.reminderHours.map(hour => ({
        relativeOffset: (Platform.OS === 'android' ? 1 : -1) * hour * 60,
        method: Calendar.AlarmMethod.ALERT,
    }));

    try {
        const event = await calendar.createEvent({
            title: params.title,
            startDate: params.startDate,
            endDate: params.endDate,
            timeZone: TIME_ZONE,
            notes: params.notes,
            alarms,
        });
        return event.id;
    } catch {
        // Some calendars reject alarm methods; retry without alarms.
        const event = await calendar.createEvent({
            title: params.title,
            startDate: params.startDate,
            endDate: params.endDate,
            timeZone: TIME_ZONE,
            notes: params.notes,
        });
        return event.id;
    }
}

export async function openCalendarEvent(eventId : string) {
    const event = await Calendar.ExpoCalendarEvent.get(eventId);
    await event.openInCalendar({});
}
