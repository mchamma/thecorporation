import type { CountryDef } from '../engine/types';

/**
 * The playable markets: five world regions. Fictional, normalized parameters, not real market data.
 * (The names COUNTRIES / countryId are kept from when markets were single countries.)
 */
export const COUNTRIES: CountryDef[] = [
    {
        id: 'na',
        code: 'N. America',
        name: 'North America',
        neighbours: ['sa', 'eu'],
        marketSize: 85000,
        purchasingPower: 1.2,
        growth: 0.02
    },
    {
        id: 'eu',
        code: 'Europe',
        name: 'Europe',
        neighbours: ['na', 'af', 'as'],
        marketSize: 95000,
        purchasingPower: 1.1,
        growth: 0.015
    },
    {
        id: 'as',
        code: 'Asia',
        name: 'Asia',
        neighbours: ['eu', 'af'],
        marketSize: 150000,
        purchasingPower: 0.95,
        growth: 0.05
    },
    {
        id: 'sa',
        code: 'S. America',
        name: 'South America',
        neighbours: ['na'],
        marketSize: 35000,
        purchasingPower: 0.8,
        growth: 0.04
    },
    {
        id: 'af',
        code: 'Africa',
        name: 'Africa',
        neighbours: ['eu', 'as'],
        marketSize: 25000,
        purchasingPower: 0.7,
        growth: 0.07
    }
];

export const COUNTRY_BY_ID: Record<string, CountryDef> = Object.fromEntries(COUNTRIES.map((c) => [c.id, c]));

/** Markets that need regulatory licences (Compliance level 2) before a company can enter. */
export const REGULATED_IDS = new Set(['as', 'af']);
