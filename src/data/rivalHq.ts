/**
 * Where each rival has its headquarters, by the region it starts in: the city, its position as
 * [longitude, latitude], and the flag that flies over it.
 */
export const RIVAL_HQ: Record<string, Record<string, { city: string; at: [number, number]; flag: string }>> = {
    rival1: {
        as: { city: 'Shenzhen, China', at: [114.06, 22.54], flag: 'cn' },
        eu: { city: 'Berlin, Germany', at: [13.4, 52.52], flag: 'de' },
        na: { city: 'Austin, United States', at: [-97.74, 30.27], flag: 'us' }
    },
    rival2: {
        eu: { city: 'Zurich, Switzerland', at: [8.54, 47.38], flag: 'ch' },
        na: { city: 'Toronto, Canada', at: [-79.38, 43.65], flag: 'ca' },
        as: { city: 'Seoul, South Korea', at: [126.98, 37.57], flag: 'kr' }
    }
};
