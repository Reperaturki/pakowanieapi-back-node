import { CarrierCode } from './carrierMap';
import { INPOST_LOCKERS, LockerDetails } from './lockersDimensions';

interface BaseCarrierDetails {
    maxWeight: number;
    maxVolume: number;
    nameForBaselinker: string;
}

export interface CourierCarrierDetails extends BaseCarrierDetails {
    type: 'courier';
    maxLongestSide: number;
    maxTotalDimensionsSum: number;
}

export interface LockerCarrierDetails extends BaseCarrierDetails {
    type: 'locker';
    lockerDetails: LockerDetails[];
}

export type CarrierDetails = CourierCarrierDetails | LockerCarrierDetails;

export const carriersDetails: Record<CarrierCode, CarrierDetails> = {
    gls: {
        type: 'courier',
        maxLongestSide: 200,
        maxTotalDimensionsSum: 300,
        maxWeight: 31,
        maxVolume: 300 ** 3 / 6,
        nameForBaselinker: 'GLS',
    },
    dpd: {
        type: 'courier',
        maxLongestSide: 150,
        maxTotalDimensionsSum: 300,
        maxWeight: 31,
        maxVolume: 300 ** 3 / 6,
        nameForBaselinker: 'DPD',
    },
    'olza-logistics': {
        type: 'courier',
        maxLongestSide: 200,
        maxTotalDimensionsSum: 300,
        maxWeight: 31,
        maxVolume: 300 ** 3 / 6,
        nameForBaselinker: 'Olza Logistics',
    },
    'inpost-kurier': {
        type: 'courier',
        maxLongestSide: 120,
        maxTotalDimensionsSum: 220,
        maxWeight: 30,
        maxVolume: 220 ** 3 / 6,
        nameForBaselinker: 'Kurier InPost',
    },
    'inpost-minikurier': {
        type: 'courier',
        maxLongestSide: 80,
        maxTotalDimensionsSum: 160,
        maxWeight: 10,
        maxVolume: 160 ** 3 / 6,
        nameForBaselinker: 'Minikurier InPost',
    },
    'inpost-paczkomat': {
        type: 'locker',
        maxWeight: 25,
        maxVolume: 64 ** 3 / 6,
        nameForBaselinker: 'Paczkomaty: ',
        lockerDetails: INPOST_LOCKERS,
    },
    'allegro-one-box': {
        type: 'locker',
        maxWeight: 25,
        maxVolume: 64 ** 3 / 6,
        nameForBaselinker: 'Allegro One Box: ',
        lockerDetails: INPOST_LOCKERS,
    },
    'orlen-paczka': {
        type: 'locker',
        maxWeight: 20,
        maxVolume: 150 ** 3 / 6,
        nameForBaselinker: 'Orlen Paczka: ',
        lockerDetails: INPOST_LOCKERS,
    },
};
