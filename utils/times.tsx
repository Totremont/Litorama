import {DateTime, Time, WeekDay} from "@/utils/types/shared-types";
import CustomText from "@/components/shared/CustomText";
import i18n from "@/i18n";

export const allWeekDays = [
    WeekDay.SUNDAY,
    WeekDay.MONDAY,
    WeekDay.TUESDAY,
    WeekDay.WEDNESDAY,
    WeekDay.THURSDAY,
    WeekDay.FRIDAY,
    WeekDay.SATURDAY
];

export type DateFormatter = {
    date? : number,
    withYear? : boolean,
    withTime? : boolean,
    withDay? : boolean
}

// Timezone constant. DateTime is always constructed in this timezone
const TIMEZONE : string = 'America/Argentina/Buenos_Aires';
const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const dateTimeFormat = new Intl.DateTimeFormat('en-US', {
    timeZone : TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
});

export function getDayFromDate(date : number) : WeekDay {
    const weekday = new Intl.DateTimeFormat("en-US", {
        weekday: "short",
        timeZone: "America/Argentina/Buenos_Aires",
    }).format(date);
    const index = days.indexOf(weekday);

    return allWeekDays[index];
}

// Convert epoch timestamp to DateTime object in Argentina timezone
export function convertToDate(timestamp : number) : DateTime {
    const weekDay = getDayFromDate(timestamp);
    const date = new Date(timestamp);
    const parts = dateTimeFormat.formatToParts(date);
    const get = (type: string) => Number(parts.find(p => p.type === type)?.value ?? 0);

    return {
        weekDay,
        year: get('year'),
        month: get('month'),
        day: get('day'),
        time: {
            hours: get('hour'),
            minutes: get('minute'),
            seconds: get('second'),
        },
    } as DateTime;
}

export function formatTime(time : Time, includeSeconds? : boolean) : string {
    const result = `${withZero(time.hours)}:${withZero(time.minutes)}`;
    return includeSeconds ? (result + `:${withZero(time.seconds)}`) : result;
}

export function formatDateTime(
    args : DateFormatter
) {
    if(!args.date) return '';
    const withTime = args.withTime !== false;
    const withDay = args.withDay !== false;
    const withYear = args.withYear !== false;
    const date = convertToDate(args.date);
    const formattedDate = withZero(date.day) + '-' + withZero(date.month) + (withYear ? '-' + date.year : '');
    const formattedTime = withTime ? formatTime(date.time, false) : '';
    const formattedDay = args.withDay ? formatDay(getDayFromDate(args.date)) : '';
    const dateTime= withTime ? (formattedDate + ' : ' + formattedTime) : formattedDate;
    return withDay ? (formattedDay + ' | ' + dateTime) : dateTime;
}

export function DayFormat(props: DateFormatter) {
    return (
        <CustomText variant={'labelLarge'}>
            {
                props.date ? (
                    <>
                        <CustomText variant={'labelLarge'} bold>
                            {formatDay(getDayFromDate(props.date))}
                        </CustomText>
                        {formatDateTime(props)}
                    </>
                ) : i18n.t('common.notSpecified')
            }
        </CustomText>
    )
}

// 1 : first is after second , -1 is before, 0 equals
export function compareTimes(first : Time, second : Time): number {
    const firstValue = first.hours * 10000 + first.minutes * 100 + first.seconds;
    const secondValue = second.hours * 10000 + second.minutes * 100 + second.seconds;
    const diff = firstValue - secondValue;
    if(diff !== 0) return diff / Math.abs(diff);
    else return diff;
}

function withZero(value : number) : string {
    return value > 9 ? value.toString() : "0" + value.toString();
}

// Translation key suffix for each day, shared by common.days and common.daysShort
export const weekDayKeys : Record<WeekDay, string> = {
    [WeekDay.MONDAY]: 'monday',
    [WeekDay.TUESDAY]: 'tuesday',
    [WeekDay.WEDNESDAY]: 'wednesday',
    [WeekDay.THURSDAY]: 'thursday',
    [WeekDay.FRIDAY]: 'friday',
    [WeekDay.SATURDAY]: 'saturday',
    [WeekDay.SUNDAY]: 'sunday',
};

export function formatDay(day : WeekDay) {
    return i18n.t(`common.days.${weekDayKeys[day]}`);
}

// Returns the difference in days between two dates in Argentina timezone.
// This may return a negative number if date1 is before date2
export function getDayDiffFrom(date1 : number, date2 : number) : number {
    const hourDiff = getHoursDiffFrom(date1, date2);
    if(Math.abs(hourDiff) < 24) {
        const day1 = getDayFromDate(date1);
        const day2 = getDayFromDate(date2);
        if(day1 === day2) {
            return 0;
        }
    }
    return Math.floor((hourDiff / 24) + 1);
}

// Hour difference between two dates. This may return a negative number if date1 is before date2.
export function getHoursDiffFrom(date1 : number, date2 : number) {
    const msDiff = date1 - date2;
    const hoursDiff = msDiff / (1000 * 60 * 60);

    return hoursDiff;
}