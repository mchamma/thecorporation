/**
 * Which playable region each country on the world map belongs to, by ISO 3166-1 numeric id
 * (the ids used by world-atlas). Anything not listed is part of Asia, which here also covers
 * the Middle East, Russia and Oceania.
 */
const NORTH_AMERICA = '840 124 484 304 320 084 222 340 558 188 591 192 332 214 388 044 630 780';
const SOUTH_AMERICA = '032 068 076 152 170 218 238 328 600 604 740 858 862';
const EUROPE =
    '008 040 112 056 070 100 191 196 203 208 233 246 250 276 300 348 352 372 380 428 440 442 807 498 499 528 578 616 620 642 688 703 705 724 752 756 804 826';
const AFRICA =
    '012 024 204 072 854 108 120 140 148 178 180 384 262 818 226 232 748 231 266 270 288 324 624 404 426 430 434 450 454 466 478 504 508 516 562 566 646 686 694 706 710 728 729 834 768 788 800 732 894 716';
/** Not part of any market. */
const NONE = '010 260';

/** A few map features have no ISO id; they are placed by name. */
const BY_NAME: Record<string, string> = { Kosovo: 'eu', 'N. Cyprus': 'eu', Somaliland: 'af' };

const LOOKUP = new Map<string, string | null>();
for (const [region, ids] of [
    ['na', NORTH_AMERICA],
    ['sa', SOUTH_AMERICA],
    ['eu', EUROPE],
    ['af', AFRICA]
] as const) {
    for (const id of ids.split(' ')) LOOKUP.set(id, region);
}
for (const id of NONE.split(' ')) LOOKUP.set(id, null);

export function regionOfCountry(id: string | undefined, name: string): string | null {
    if (id === undefined) return BY_NAME[name] ?? 'as';
    return LOOKUP.has(id) ? LOOKUP.get(id)! : 'as';
}
