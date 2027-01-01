/** Where each headquarters city is, as [longitude, latitude], and the flag that flies over it. */
export const HQ_CITIES: Record<string, { at: [number, number]; flag: string }> = {
    'Cupertino, United States': { at: [-122.03, 37.32], flag: 'us' },
    'Waterloo, Canada': { at: [-80.52, 43.46], flag: 'ca' },
    'Guadalajara, Mexico': { at: [-103.35, 20.66], flag: 'mx' },
    'Cambridge, United Kingdom': { at: [0.12, 52.2], flag: 'gb' },
    'Munich, Germany': { at: [11.58, 48.14], flag: 'de' },
    'Paris, France': { at: [2.35, 48.86], flag: 'fr' },
    'Eindhoven, Netherlands': { at: [5.47, 51.44], flag: 'nl' },
    'Stockholm, Sweden': { at: [18.07, 59.33], flag: 'se' },
    'Espoo, Finland': { at: [24.66, 60.21], flag: 'fi' }
};
