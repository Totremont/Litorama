import {View} from "react-native";
import {HasParentStyle} from "@/utils/types/shared-types";

// Placeholder element for state that must hold a non-null Element
export default function EmptyView(props : HasParentStyle | {parentStyle : any, class : string}) {
    return (
        <View
            aria-label="empty-view"
            style={[{width: 0, height: 0},props.parentStyle]}
        />
    )
}