/**
 * Sea ports of each region, as [longitude, latitude] just off the coast. Ships on the map sail
 * between the pair of ports that lie closest to each other, so a route starts and ends at a coastline
 * and not in the middle of a continent.
 */
export const PORTS: Record<string, [number, number][]> = {
    na: [
        [-73.2, 40.0], // New York
        [-119.2, 33.4], // Los Angeles
        [-94.6, 28.6], // Houston
        [-123.9, 48.6] // Vancouver
    ],
    sa: [
        [-45.6, -24.6], // Santos
        [-78.0, -12.2], // Callao
        [-75.8, 11.0], // Cartagena
        [-34.2, -8.2] // Recife
    ],
    eu: [
        [3.2, 52.4], // Rotterdam
        [-6.2, 35.9], // Algeciras
        [23.4, 37.4], // Piraeus
        [-9.8, 38.6] // Lisbon
    ],
    af: [
        [3.3, 5.8], // Lagos
        [31.8, -30.2], // Durban
        [29.8, 31.8], // Alexandria
        [40.4, -4.2], // Mombasa
        [-18.0, 14.6] // Dakar
    ],
    as: [
        [122.6, 30.8], // Shanghai
        [72.0, 18.8], // Mumbai
        [54.6, 25.6], // Dubai
        [104.2, 1.0], // Singapore
        [151.8, -34.0] // Sydney
    ]
};
