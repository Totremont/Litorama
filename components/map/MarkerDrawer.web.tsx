import {CityNew} from "@/utils/types/database";
import {NewCategory} from "@/utils/types/shared-types";
import {View} from "react-native";

export default function MarkerDrawer() {
    return (<View/>)
}

export function getCityNewCategory(item : CityNew) : NewCategory | null {
    const catCount = item.categories.length;
    let category = catCount ? item.categories[0] : null;
    let index = 0;

    while(index < catCount && (category === NewCategory.SANTA_FE || category === NewCategory.SANTO_TOME)) {
        category = item.categories[index];
        index++;
    }

    return category;
}

export function getCityNewIcon(item : CityNew) {
    const category = getCityNewCategory(item);
    if(!category) {
        return 'newspaper-cat'
    }
    switch (category) {
        case NewCategory.SANTA_FE:
        case NewCategory.SANTO_TOME:
            return 'building';
        case NewCategory.DENGUE:
            return 'mosquito';
        case NewCategory.SALUD:
            return 'health';
        case NewCategory.SEGURIDAD:
            return 'shield';
        case NewCategory.OBRAS:
            return 'road-closed';
        case NewCategory.AMBIENTE:
            return 'leaves';
        case NewCategory.EDUCACION:
            return 'graduate';
        case NewCategory.ECONOMIA_SOCIAL:
            return 'handshake';
        case NewCategory.GENERO:
            return 'gender';
        case NewCategory.DEPORTE:
            return 'ball';
        case NewCategory.CULTURA:
            return 'mask';
        case NewCategory.LICITACIONES:
            return 'law';
        case NewCategory.TRAMITES:
            return 'assignment';
        case NewCategory.SERVICIOS:
            return 'tools';
        case NewCategory.CAPACITACIONES:
            return 'book';
        case NewCategory.TRANSPORTE:
            return 'bus';
        case NewCategory.TURISMO:
            return 'luggage';
        case NewCategory.ALERTA:
            return 'siren';
        case NewCategory.EVENTO:
            return 'event';
        case NewCategory.CONTROL:
            return 'police';
        default:
            return 'newspaper-cat';
    }
}
