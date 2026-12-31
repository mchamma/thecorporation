import { RULES } from '../industries/consumer-electronics';
import type { ProductState } from './types';

export type LifecyclePhase = 'Launch' | 'Growth' | 'Maturity' | 'Decline';

export function lifecyclePhase(ageMonths: number): LifecyclePhase {
    if (ageMonths < 6) return 'Launch';
    if (ageMonths < 24) return 'Growth';
    if (ageMonths < 48) return 'Maturity';
    return 'Decline';
}

/** Appeal multiplier over the product's life: ramps up at launch, fades as it ages. */
export function lifecycleMultiplier(ageMonths: number): number {
    if (ageMonths < 6) return 0.85 + 0.025 * ageMonths;
    if (ageMonths < 24) return 1;
    if (ageMonths < 48) return 1 - (0.15 * (ageMonths - 24)) / 24;
    return Math.max(0.4, 0.85 - 0.012 * (ageMonths - 48));
}

/** Appeal a phone loses for being generations behind the newest one on sale. */
export function datedPenalty(genBehind: number): number {
    const N = RULES.newModel;
    return Math.min(N.behindMax, N.behindAppeal * Math.max(0, genBehind));
}

/** The phone's age after a hardware refresh (a finished Product design level). A phone still ramping up is left alone. */
export function refreshedAge(ageMonths: number): number {
    const T = RULES.tracks;
    return ageMonths <= T.designRefreshFloor ? ageMonths : Math.max(T.designRefreshFloor, ageMonths - T.designRefresh);
}

export function effectiveAppeal(product: ProductState): number {
    return product.baseAppeal * lifecycleMultiplier(product.ageMonths);
}
