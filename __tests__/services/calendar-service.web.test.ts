import {createCalendarEvent, getCalendarPermission, openCalendarEvent} from '@/services/calendar-service.web';

jest.mock('expo-linking', () => ({openURL: jest.fn()}));

import * as Linking from 'expo-linking';
const mockOpenURL = Linking.openURL as jest.Mock;

beforeEach(() => {
    jest.resetAllMocks();
});

describe('calendar-service.web - getCalendarPermission', () => {
    it('siempre devuelve true en web', async () => {
        await expect(getCalendarPermission()).resolves.toBe(true);
    });
});

describe('calendar-service.web - createCalendarEvent', () => {
    it('genera una URL de Google Calendar con text, dates y details', async () => {
        const start = new Date('2026-08-30T15:00:00Z');
        const end = new Date('2026-08-30T17:00:00Z');
        const url = await createCalendarEvent({title: 'Reunión', startDate: start, endDate: end, notes: 'Notas', reminderHours: []});
        expect(typeof url).toBe('string');
        expect(url).toContain('calendar.google.com/calendar/render');
        expect(url).toContain('action=TEMPLATE');
        expect(url).toContain('text=Reuni%C3%B3n');
        expect(url).toContain('dates=20260830T150000Z%2F20260830T170000Z');
        expect(url).toContain('details=Notas');
    });
});

describe('calendar-service.web - openCalendarEvent', () => {
    it('abre la URL mediante Linking', async () => {
        await openCalendarEvent('https://example.com/event');
        expect(mockOpenURL).toHaveBeenCalledWith('https://example.com/event');
    });
});
