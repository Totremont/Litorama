import {ProgressBar} from "react-native-paper";
import {View} from "react-native";
import {ComponentProps} from "react";
import {spacing} from "@/utils/react";

type CustomProgressBarProps = ComponentProps<typeof ProgressBar>;

// On web Paper's ProgressBar wrapper grows to fill its parent; a fixed-height View bounds it.
export default function CustomProgressBar(props: CustomProgressBarProps) {
    return (
        <View style={{height: spacing.SMALL_EXTRA}}>
            <ProgressBar {...props} />
        </View>
    );
}
