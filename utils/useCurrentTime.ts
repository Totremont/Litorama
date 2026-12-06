import {useEffect, useState} from 'react';

export default function useCurrentTime(refreshKey: unknown) {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        let active = true;
        Promise.resolve().then(() => {
            if (active) {
                setNow(Date.now());
            }
        });
        return () => {
            active = false;
        };
    }, [refreshKey]);
    return now;
}
