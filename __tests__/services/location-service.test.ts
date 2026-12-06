import {getCurrentUserPosition, getUserPosition} from '@/services/location-service';

jest.mock('expo-location', () => ({
    Accuracy: {Balanced: 3},
    getLastKnownPositionAsync: jest.fn(),
    getCurrentPositionAsync: jest.fn(),
}));

import * as Location from 'expo-location';

const mockGetLastKnown = Location.getLastKnownPositionAsync as jest.Mock;
const mockGetCurrent = Location.getCurrentPositionAsync as jest.Mock;

beforeEach(() => {
    jest.resetAllMocks();
});

describe('getCurrentUserPosition', () => {
    it('requests the current position with balanced accuracy', async () => {
        mockGetCurrent.mockResolvedValue({coords: {latitude: -31.6, longitude: -60.7}});
        await expect(getCurrentUserPosition()).resolves.toEqual({
            coords: {latitude: -31.6, longitude: -60.7},
        });
        expect(mockGetCurrent).toHaveBeenCalledWith({accuracy: 3});
    });
});

describe('getUserPosition', () => {
    it('returns the cached position without requesting the current one', async () => {
        mockGetLastKnown.mockResolvedValue({coords: {latitude: -31.6, longitude: -60.7}});
        await expect(getUserPosition()).resolves.toEqual({
            coords: {latitude: -31.6, longitude: -60.7},
        });
        expect(mockGetCurrent).not.toHaveBeenCalled();
    });

    it('falls back to the current position when there is no cached one', async () => {
        mockGetLastKnown.mockResolvedValue(null);
        mockGetCurrent.mockResolvedValue({coords: {latitude: -31.0, longitude: -60.0}});
        await expect(getUserPosition()).resolves.toEqual({
            coords: {latitude: -31.0, longitude: -60.0},
        });
        expect(mockGetCurrent).toHaveBeenCalled();
    });

    it('propagates a rejection from the current position request', async () => {
        mockGetLastKnown.mockResolvedValue(null);
        mockGetCurrent.mockRejectedValue(new Error('denied'));
        await expect(getUserPosition()).rejects.toThrow('denied');
    });
});
