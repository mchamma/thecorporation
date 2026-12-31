/* Headless balance report (bash): VITE_BALANCE=1 npx vitest run balance */
import { describe, it } from 'vitest';
import { presentMarkets } from '../engine/market';
import { globalShare } from '../engine/scoring';
import { createGame, tick } from '../engine/simulation';
import { RULES } from '../industries/consumer-electronics';
import { botTurn, runBot } from './bot';

describe.runIf(import.meta.env.VITE_BALANCE)('balance report', () => {
    it('prints outcomes per home market and seed', () => {
        for (const home of ['na', 'eu']) {
            for (const seed of [1, 2, 3, 4, 5, 6]) {
                const s = runBot(seed, home);
                const line = s.companies
                    .map(
                        (c) =>
                            `${c.name.slice(0, 6)} sh=${(globalShare(s, c) * 100).toFixed(1)}% mk=${presentMarkets(c).length} cash=${(c.cash / 1e6).toFixed(1)}M debt=${(c.debt / 1e6).toFixed(1)}M cap=${c.capacity} g${c.product.generation}${c.bankrupt ? ' BUST' : ''}`
                    )
                    .join(' | ');
                console.log(
                    `home=${home} seed=${seed} ${s.status} m=${s.month} $${s.stock.price} ipo=${s.stock.ipoMonth} div=${(s.stock.dividends / 1e6).toFixed(0)}M board=${Math.round(s.board.sentiment)} staff=${Object.values(s.companies[0].staff).join('/')} :: ${line}`
                );
            }
        }
    });
});

/* Strong-play reference for rules/expectations.json (bash): VITE_REFERENCE=1 npx vitest run balance */
describe.runIf(import.meta.env.VITE_REFERENCE)('share price reference', () => {
    it('prints the share price of strong play at each year end, by home region', { timeout: 3_600_000 }, () => {
        const YEARS = 25;
        const SEEDS = 8;
        // The board cannot fire the scripted CEO here, or the path would be cut short by what it measures.
        (RULES.board as { fireMonths: number }).fireMonths = 99999;
        const pick = (a: number[], q: number) =>
            [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))];
        for (const home of ['na', 'eu', 'as', 'sa', 'af']) {
            // A small home region only survives by selling shares when cash runs short.
            const sellShares = home === 'sa' || home === 'af';
            const byYear: number[][] = Array.from({ length: YEARS }, () => []);
            let alive = 0;
            for (let seed = 1; seed <= SEEDS; seed++) {
                let s = createGame({ seed, homeId: home });
                while (s.status === 'playing' && s.month < YEARS * 12) {
                    s = tick(botTurn(s, 600_000, sellShares)).state;
                    if (s.month % 12 === 0) byYear[s.month / 12 - 1].push(s.stock.price);
                }
                if (s.status === 'playing') alive++;
                // A game that ended early counts as worthless from then on.
                for (const prices of byYear) if (prices.length < seed) prices.push(0);
            }
            const line = (q: number) => byYear.map((a) => pick(a, q).toFixed(2)).join(' ');
            console.log(`${home} alive ${alive}/${SEEDS}\n  p75: ${line(0.75)}\n  p90: ${line(0.9)}`);
        }
    });
});
