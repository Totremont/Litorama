import i18n from "@/i18n";

export function formatDistance(kmDistance: number) {
    const unit = kmDistance < 1 ? i18n.t('home.announcements.distanceUnits.meters') :  i18n.t('home.announcements.distanceUnits.km');
    return `${kmDistance < 1 ? (kmDistance * 1000).toFixed(0) : (kmDistance).toFixed(2)} ${unit}`;
}