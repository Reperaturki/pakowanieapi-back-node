export interface LockerDetails {
    dimensions: [number, number, number];
    maxWeight: number;
    maxVolume: number;
    name: 'A' | 'B' | 'C';
}

export const INPOST_LOCKERS: LockerDetails[] = [
    {
        dimensions: [6, 36, 62],
        maxWeight: 20,
        maxVolume: 8 * 38 * 64,
        name: 'A',
    },
    {
        dimensions: [17, 36, 62],
        maxWeight: 20,
        maxVolume: 19 * 38 * 64,
        name: 'B',
    },
    {
        dimensions: [39, 36, 62],
        maxWeight: 20,
        maxVolume: 41 * 38 * 64,
        name: 'C',
    },
];
