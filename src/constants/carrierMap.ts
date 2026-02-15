export type CarrierCode =
    | 'gls'
    | 'dpd'
    | 'inpost-kurier'
    | 'inpost-minikurier'
    | 'inpost-paczkomat'
    | 'allegro-one-box'
    | 'orlen-paczka'
    | 'olza-logistics';

export const carrierMap: {
    key: CarrierCode;
    patterns: string[];
    includes: string[];
}[] = [
    {
        key: 'gls',
        patterns: [
            'Kurier GLS',
            'Przesyłka kurierska',
            'Kurier GLS pobranie',
            'Kurier GLS Pobranie',
            'Allegro Kurier DPD',
            'Allegro Kurier DPD Czechy',
            'Allegro Kurier DPD pobranie',
            'Kurier DPD Pobranie',
            'Allegro Kurier DPD Słowacja',
            'Allegro Kurier DPD Łotwa',
            'Allegro Kurier DPD Chorwacja',
            'Allegro Kurier DPD Węgry',
            'Kurier DPD',
            'Kurier DPD pobranie',
            'Allegro Kurier DHL',
            'Allegro Kurier DHL Czechy',
            'Allegro Kurier DPD (AD)',
            'Allegro Kurier DPD pobranie (AD)',
            'Allegro Automaty Paczkowe DPD (AD)',
            'Allegro One Punkt, DPD',
            'DPD Pobranie',
            'ERLI DPD Kurier - 10 kg',
            'DPD',
            'Allegro Kurier DHL (AD)',
            'Allegro Kurier DHL Słowacja',
            'Allegro Kurier DHL Węgry',
            'Allegro Odbiór w Punkcie DHL',
            "Allegro Odbiór w Punkcie DHL (AD)",
            'Allegro Automaty Paczkowe DHL Słowacja',
            'Allegro International Automaty Paczkowe Czechy',
            'Allegro Odbiór w Punkcie DHL Słowacja',
        ],
        includes: ['gls'],
    },

    {
        key: 'dpd',
        patterns: ['Allegro Odbiór w Punkcie DPD Pickup pobranie'],
        includes: ['dpd'],
    },

    {
        key: 'inpost-kurier',
        patterns: [
            'Kurier InPost',
            'ERLI InPost Kurier - 30 kg',
            'Kurier InPost Pobranie',
            'Kurier InPost pobranie',
        ],
        includes: ['inpost'],
    },

    {
        key: 'inpost-minikurier',
        patterns: [
            'Allegro miniKurier24 InPost pobranie',
            'Allegro miniKurier24 InPost',
        ],
        includes: ['minikurier'],
    },

    {
        key: 'inpost-paczkomat',
        patterns: [
            'ERLI InPost Paczkomaty 24/7 - 25 kg',
            'Allegro Paczkomaty InPost',
            'Allegro Paczkomaty InPost pobranie',
            'Paczkomaty InPost',
            'Paczkomaty InPost pobranie',
        ],
        includes: ['paczkomat'],
    },

    {
        key: 'allegro-one-box',
        patterns: [
            'Allegro One Box, DPD',
            'Allegro One Box, UPS',
            'Allegro Automat DHL BOX 24/7',
            'Allegro Automat DHL BOX 24/7 (AD)',
        ],
        includes: ['allegro one box'],
    },

    {
        key: 'orlen-paczka',
        patterns: [
            'Allegro Automat ORLEN Paczka',
            'Allegro Odbiór w Punkcie ORLEN Paczka',
        ],
        includes: ['orlen paczka'],
    },

    {
        key: 'olza-logistics',
        patterns: [
            'Czechy pobranie (allegro.cz)',
            'Allegro Kurier DHL Czechy pobranie (allegro.cz) (PLN)',
            'Allegro International Kurier Czechy pobranie, InPost (allegro.cz) (CZK)',
            'Allegro Kurier DPD Czechy pobranie (allegro.cz) (EUR)',
            'Allegro Kurier DPD Słowacja pobranie (allegro.sk) (CZK)',
            'Allegro Kurier DHL Słowacja pobranie (allegro.sk) (PLN)',
            'Allegro International Kurier Słowacja pobranie (allegro.sk) (EUR)',
            'Allegro Kurier DPD Czechy pobranie (allegro.cz) (PLN)',
            'Allegro Kurier DPD Słowacja pobranie (allegro.sk) (PLN)',
            'Allegro Kurier DPD Czechy pobranie (allegro.cz) (HUF)',
            'Allegro Kurier DPD Słowacja pobranie (allegro.sk) (HUF)',
            "Allegro Odbiór w Punkcie DHL Słowacja pobranie",
            'Czechy pobranie',
            'Węgry pobranie',
            'Słowacja pobranie',
            'Allegro Kurier UPS Słowacja pobranie',
            'Allegro Kurier UPS Węgry pobranie',
            'Allegro Kurier UPS Czechy pobranie',
            'Allegro Kurier DHL Węgry pobranie',
            'Allegro Kurier DHL Słowacja pobranie',
            'Allegro Kurier DHL Czechy pobranie',
            'Allegro Kurier DPD Słowacja pobranie',
            'Allegro Kurier DPD Czechy pobranie',
            'Allegro Kurier DPD Węgry pobranie',
            'Courier COD',
            'Courier',
        ],
        includes: ['olza'],
    },
];
