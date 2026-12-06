import {Platform} from 'react-native';
import {createCalendarEvent, getCalendarPermission, openCalendarEvent} from '@/services/calendar-service.native';

jest.mock('expo-calendar', () => ({
    getCalendarPermissions: jest.fn(),
    requestCalendarPermissions: jest.fn(),
    getCalendars: jest.fn(),
    createCalendar: jest.fn(),
    getDefaultCalendarSync: jest.fn(),
    EntityTypes: {EVENT: 'EVENT'},
    AlarmMethod: {ALERT: 'ALERT'},
    CalendarAccessLevel: {OWNER: 'OWNER'},
    ExpoCalendarEvent: {get: jest.fn()},
}));
jest.mock('react-native', () => ({Platform: {OS: 'ios'}}));

import * as Calendar from 'expo-calendar';

const mockGetCalendarPermissions = Calendar.getCalendarPermissions as jest.Mock;
const mockGetCalendars = Calendar.getCalendars as jest.Mock;
const mockGetDefaultCalendarSync = Calendar.getDefaultCalendarSync as jest.Mock;

beforeEach(() => {
    jest.resetAllMocks();
});

afterEach(() => {
    jest.restoreAllMocks();
});

describe('calendar-service.native - getCalendarPermission', () => {
    it('devuelve true cuando el permiso está concedido', async () => {
        mockGetCalendarPermissions.mockResolvedValue({granted: true});
        await expect(getCalendarPermission()).resolves.toBe(true);
    });
    it('devuelve false cuando el permiso está denegado', async () => {
        mockGetCalendarPermissions.mockResolvedValue({granted: false});
        await expect(getCalendarPermission()).resolves.toBe(false);
    });
});

describe('calendar-service.native - createCalendarEvent', () => {
    const params = {
        title: 'Evento',
        startDate: new Date('2026-08-30T15:00:00Z'),
        endDate: new Date('2026-08-30T17:00:00Z'),
        notes: 'Notas',
        reminderHours: [1],
    };

    it('devuelve null si el permiso está denegado y no se puede volver a pedir', async () => {
        mockGetCalendarPermissions.mockResolvedValue({granted: false, canAskAgain: false});
        await expect(createCalendarEvent(params)).resolves.toBeNull();
    });

    it('devuelve null si no hay calendario writable (getDefaultCalendarSync devuelve null)', async () => {
        mockGetCalendarPermissions.mockResolvedValue({granted: true});
        mockGetCalendars.mockResolvedValue([]);
        mockGetDefaultCalendarSync.mockReturnValue(null);
        await expect(createCalendarEvent(params)).resolves.toBeNull();
    });

    it('devuelve el id del evento cuando la creación es exitosa', async () => {
        const mockCreateEvent = jest.fn().mockResolvedValue({id: 'evt-1'});
        mockGetCalendarPermissions.mockResolvedValue({granted: true});
        mockGetCalendars.mockResolvedValue([{id: 'cal1', allowsModifications: true, isPrimary: true, createEvent: mockCreateEvent}]);
        await expect(createCalendarEvent(params)).resolves.toBe('evt-1');
        expect(mockCreateEvent).toHaveBeenCalledWith(expect.objectContaining({title: 'Evento', timeZone: 'America/Argentina/Buenos_Aires'}));
    });

    it('reintenta sin alarmas si createEvent falla con alarmas', async () => {
        const mockCreateEvent = jest.fn()
            .mockRejectedValueOnce(new Error('alarm not supported'))
            .mockResolvedValueOnce({id: 'evt-2'});
        mockGetCalendarPermissions.mockResolvedValue({granted: true});
        mockGetCalendars.mockResolvedValue([{id: 'cal1', allowsModifications: true, isPrimary: true, createEvent: mockCreateEvent}]);
        await expect(createCalendarEvent(params)).resolves.toBe('evt-2');
        expect(mockCreateEvent).toHaveBeenCalledTimes(2);
        // The retry must not include alarms
        expect(mockCreateEvent).toHaveBeenNthCalledWith(2, expect.not.objectContaining({alarms: expect.anything()}));
    });

    function stubWritableCalendar() {
        const mockCreateEvent = jest.fn().mockResolvedValue({id: 'evt-alarms'});
        mockGetCalendarPermissions.mockResolvedValue({granted: true});
        mockGetCalendars.mockResolvedValue([{id: 'cal1', allowsModifications: true, isPrimary: true, createEvent: mockCreateEvent}]);
        return mockCreateEvent;
    }

    it('Android envía relativeOffset positivo en minutos antes del evento', async () => {
        jest.replaceProperty(Platform, 'OS', 'android');
        const mockCreateEvent = stubWritableCalendar();
        await expect(createCalendarEvent({...params, reminderHours: [1, 3]})).resolves.toBe('evt-alarms');
        expect(mockCreateEvent).toHaveBeenCalledWith(expect.objectContaining({
            alarms: [
                {relativeOffset: 60, method: 'ALERT'},
                {relativeOffset: 180, method: 'ALERT'},
            ],
        }));
    });

    it('iOS envía relativeOffset negativo en minutos antes del evento', async () => {
        jest.replaceProperty(Platform, 'OS', 'ios');
        const mockCreateEvent = stubWritableCalendar();
        await expect(createCalendarEvent({...params, reminderHours: [1, 3]})).resolves.toBe('evt-alarms');
        expect(mockCreateEvent).toHaveBeenCalledWith(expect.objectContaining({
            alarms: [
                {relativeOffset: -60, method: 'ALERT'},
                {relativeOffset: -180, method: 'ALERT'},
            ],
        }));
    });
});

describe('calendar-service.native - openCalendarEvent', () => {
    const mockGetEvent = Calendar.ExpoCalendarEvent.get as jest.Mock;

    it('obtiene el evento por id y lo abre pasando un objeto de opciones', async () => {
        const openInCalendar = jest.fn().mockImplementation((params: unknown) => {
            if (typeof params !== 'object' || params === null) {
                return Promise.reject(new Error('cannot cast ViewedEventOptions'));
            }
            return Promise.resolve(undefined);
        });
        mockGetEvent.mockResolvedValue({openInCalendar});
        await openCalendarEvent('evt-123');
        expect(mockGetEvent).toHaveBeenCalledWith('evt-123');
        expect(openInCalendar).toHaveBeenCalledWith({});
        expect(openInCalendar).toHaveBeenCalledTimes(1);
    });

    it('propaga el error si el evento no existe', async () => {
        mockGetEvent.mockRejectedValue(new Error('not found'));
        await expect(openCalendarEvent('evt-missing')).rejects.toThrow('not found');
    });

    it('propaga el error si openInCalendar falla', async () => {
        const openInCalendar = jest.fn().mockRejectedValue(new Error('cannot open'));
        mockGetEvent.mockResolvedValue({openInCalendar});
        await expect(openCalendarEvent('evt-1')).rejects.toThrow('cannot open');
    });
});
