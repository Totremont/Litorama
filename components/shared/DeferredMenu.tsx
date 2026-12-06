import {ReactElement, ComponentProps, useState} from 'react';
import {Platform, View} from 'react-native';
import {Menu} from 'react-native-paper';

type DeferredMenuProps = Omit<ComponentProps<typeof Menu>, 'anchor'> & {anchor: ReactElement};

export default function DeferredMenu({visible, anchor, ...props}: DeferredMenuProps) {
    const [activated, setActivated] = useState(visible);
    if (visible && !activated) {
        setActivated(true);
    }
    if (Platform.OS === 'web' && !activated && !visible) {
        return <View collapsable={false}>{anchor}</View>;
    }
    return <Menu {...props} visible={visible} anchor={anchor}/>;
}
