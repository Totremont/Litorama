import {Platform} from 'react-native';

const calendarService = Platform.OS === 'web'
    ? require('./calendar-service.web')
    : require('./calendar-service.native');

export const getCalendarPermission = calendarService.getCalendarPermission;
export const createCalendarEvent = calendarService.createCalendarEvent;
export const openCalendarEvent = calendarService.openCalendarEvent;
