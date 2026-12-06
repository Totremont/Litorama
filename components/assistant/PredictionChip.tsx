import {Prediction} from "@/utils/types/database";
import {getColorForPrediction, getIconForPrediction} from "@/services/assistant-service";
import {useMemo} from "react";
import HighText from "@/components/shared/HighText";

interface PredictionChipProps {
    item : Prediction,
}
// A chip representing a detection type, with color and icon.
export default function PredictionChip(props : PredictionChipProps) {
    const icon = useMemo(() => {
            return getIconForPrediction(props.item)
        },
        [props.item]
    );
    const colors = useMemo(() => {
            return getColorForPrediction(props.item)
        },
        [props.item]
    );
    return (
        <HighText
            color={colors.color}
            onColor={colors.onColor}
            icon={icon}
            text={props.item.product.name}
            compact={true}
            contrast={true}
        />
    )
}