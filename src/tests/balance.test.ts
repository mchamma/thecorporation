/* Headless balance report (bash): VITE_BALANCE=1 npx vitest run balance */
import { describe, it } from 'vitest';
import { presentMarkets } from '../engine/market';
import { globalShare } from '../engine/scoring';
import { runBot } from './bot';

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
