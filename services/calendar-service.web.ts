import * as Linking from 'expo-linking';

export type CalendarEventParams = {
    title : string,
    startDate : Date,
    endDate : Date,
    notes : string,
    reminderHours : number[],
}

function formatCalendarDate(date : Date) {
    return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/g, '');
}

export async function getCalendarPermission() {
    return true;
}

export async function createCalendarEvent(params : CalendarEventParams) {
    const url = new URL('https://calendar.google.com/calendar/render');
    url.searchParams.set('action', 'TEMPLATE');
    url.searchParams.set('text', params.title);
    url.searchParams.set('dates', `${formatCalendarDate(params.startDate)}/${formatCalendarDate(params.endDate)}`);
    url.searchParams.set('details', params.notes);
    return url.toString();
}

export async function openCalendarEvent(eventId : string) {
    await Linking.openURL(eventId);
}
