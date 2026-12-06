import * as Location from 'expo-location';

const options = {accuracy: Location.Accuracy.Balanced};

export function getCurrentUserPosition() {
    return Location.getCurrentPositionAsync(options);
}

export async function getUserPosition() {
    return (await Location.getLastKnownPositionAsync()) ?? getCurrentUserPosition();
}
