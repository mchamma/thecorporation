import { COUNTRIES, COUNTRY_BY_ID } from '../data/countries';
import { TRACKS } from '../data/initiatives';
import { RULES } from '../industries/consumer-electronics';
import { initiativeBlocker } from './initiatives';
import { officerOf, ROLES } from './officers';
import { datedPenalty, effectiveAppeal } from './product';
import { SCRUTINY_KINDS } from './scrutiny';
import { earningsMultiple, expectedPrice, idleCash } from './stock';
import { lvl, lvlIn, scrutinyBand, trackAppeal } from './tracks';
import type { Company, GameEvent, GameState, MemoLink, Seat, TrackId } from './types';

const M = RULES.memo;
const K = RULES.supply;

const money = (n: number) => (Math.abs(n) >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : `$${Math.round(n / 1000)}k`);
const count = (n: number) => Math.round(n).toLocaleString('en-US');

interface Memo {
    /** What it is about: the same subject is not raised again for a while. */
    topic: string;
    title: string;
    text: string;
    go?: MemoLink;
    /** Figures sent with the memo, shown when it is opened. */
    rows?: GameEvent['rows'];
}

const building = (p: Company, id: string, region?: string) =>
    p.active.some((a) => a.defId === id && (!region || a.countryId === region));
/** Whether the company has, or is building, anything of this Marketing group in a region. */
const hasAny = (p: Company, region: string, group: string) =>
    TRACKS.some(
        (t) =>
            t.dept === 'growth' &&
            t.group === group &&
            (lvlIn(p, t.id as TrackId, region) > 0 || building(p, t.id, region))
    );
const present = (p: Company) => COUNTRIES.filter((c) => p.markets[c.id].present);
const percent = (n: number) => `${Math.round(n * 100)}%`;
const rivalsOf = (s: GameState) => s.companies.filter((c) => !c.isPlayer && !c.bankrupt);
/** A phone's appeal as buyers in the player's home market see it: the phone, less being dated, plus its tracks. */
export function phoneAppeal(c: Company, home: string): number {
    return effectiveAppeal(c.product) - datedPenalty(c.genBehind) + trackAppeal(c, COUNTRY_BY_ID[home]);
}

/**
 * What each chief officer would raise this month, most pressing first. These are advice, not
 * warnings: nothing happens when one is ignored, and each links to the screen that deals with it.
 */
const DESK: Record<Seat, (state: GameState, p: Company) => Memo[]> = {
    growth: (s, p) => {
        const out: Memo[] = [];
        for (const c of present(p)) {
            const m = p.markets[c.id];
            if (!hasAny(p, c.id, 'Awareness'))
                out.push({
                    topic: `ads:${c.id}`,
                    title: `Start advertising in ${c.name}`,
                    text: `Awareness in ${c.name} is only ${Math.round(m.awareness * 100)}% and we run no advertising there. I recommend starting the first advertising level: nothing else we do in the region pays off until awareness rises.`,
                    go: { panel: 'growth', region: c.id, label: 'Open Marketing' }
                });
            else if (!hasAny(p, c.id, 'Reach'))
                out.push({
                    topic: `reach:${c.id}`,
                    title: `Sign sales channels in ${c.name}`,
                    text: `Awareness in ${c.name} is ${Math.round(m.awareness * 100)}%, but reach is only ${Math.round(m.reach * 100)}%. I recommend signing our first sales channel there so the advertising has somewhere to send buyers.`,
                    go: { panel: 'growth', region: c.id, label: 'Open Marketing' }
                });
        }
        const next = COUNTRIES.find(
            (c) => !p.markets[c.id].present && !building(p, 'entry', c.id) && !initiativeBlocker(p, 'entry', c.id)
        );
        if (next && !building(p, 'entry'))
            out.push({
                topic: `enter:${next.id}`,
                title: `${next.name} is open to us`,
                text: `Everything we need to enter ${next.name} is in place: the officers, the systems, the compliance and the people to lend. I recommend opening sales offices there while rivals are still thin on the ground.`,
                go: { panel: 'projects', region: next.id, label: 'Open the checklist' }
            });
        // Regions where a competitor sells more than we do: raised again each year for as long as it is so.
        const rivals = rivalsOf(s);
        const losing = present(p).filter((c) => rivals.some((k) => k.markets[c.id].share > p.markets[c.id].share));
        if (losing.length) {
            const names = losing.map((c) => c.name);
            const list =
                names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
            out.push({
                topic: 'rivals-share',
                title: 'Competitor Analysis',
                text: `A competitor holds a larger share than we do in ${list}. Share follows awareness, reach, appeal and price: the Rivals view of each region shows which of them we are losing on. I recommend closing the biggest gap first.`,
                go: { panel: 'growth', region: losing[0].id, label: 'Open Marketing' },
                rows: present(p).map((c) => ({
                    name: c.name,
                    value: [
                        `You ${percent(p.markets[c.id].share)}`,
                        ...rivals
                            .filter((k) => k.markets[c.id].share > 0)
                            .sort((a, b) => b.markets[c.id].share - a.markets[c.id].share)
                            .map((k) => `${k.name} ${percent(k.markets[c.id].share)}`)
                    ].join(' · '),
                    me: !losing.includes(c)
                }))
            });
        }
        return out;
    },

    product: (s, p) => {
        const out: Memo[] = [];
        const age = Math.round(p.product.ageMonths);
        if (p.genBehind > 0 && !building(p, 'nextgen'))
            out.push({
                topic: 'behind',
                title: 'Rivals have a newer phone than ours',
                text: `A competitor is selling a phone ${p.genBehind === 1 ? 'one generation' : `${p.genBehind} generations`} ahead of our Generation ${p.product.generation}. Buyers notice. I recommend starting the next generation now.`,
                go: { panel: 'product', region: p.homeId, label: 'Open Engineering' }
            });
        else if (age >= M.phoneAge && !building(p, 'nextgen'))
            out.push({
                topic: 'nextgen',
                title: 'Time to plan the next generation',
                text: `Generation ${p.product.generation} is ${age} months old and a successor takes a long time to build. I recommend starting it before the phone begins to lose buyers, not after.`,
                go: { panel: 'product', region: p.homeId, label: 'Open Engineering' }
            });
        if (lvl(p, 'os') === 0 && age >= M.osAge && !building(p, 'os'))
            out.push({
                topic: 'os',
                title: 'Software updates would keep the phone fresh',
                text: `Our phone is ${age} months old and has had no operating system work. I recommend the first Operating system level: updates slow how fast an older phone ages.`,
                go: { panel: 'product', region: p.homeId, tile: 'os', label: 'Open Engineering' }
            });
        // A competitor's phone that buyers like better than ours: raised again each year for as long as it is so.
        const mine = phoneAppeal(p, p.homeId);
        const phones = [p, ...rivalsOf(s)]
            .map((c) => ({ c, appeal: phoneAppeal(c, p.homeId) }))
            .sort((a, b) => b.appeal - a.appeal);
        const ahead = phones.filter((x) => !x.c.isPlayer && x.appeal >= mine + M.appealGap);
        if (ahead.length)
            out.push({
                topic: 'rivals-phone',
                title: 'Competitor Analysis',
                text: `Our Generation ${p.product.generation} scores ${Math.round(mine)} for appeal; ${ahead.length === 1 ? `${ahead[0].c.name}'s phone scores` : `${ahead.length} competitors score higher, led by ${ahead[0].c.name} at`} ${Math.round(ahead[0].appeal)}. Appeal counts twice over in every sale. I recommend Design and Performance work now, and the next generation as soon as we can.`,
                go: { panel: 'product', region: p.homeId, label: 'Open Engineering' },
                rows: phones.map((x) => ({
                    name: x.c.isPlayer ? 'You' : x.c.name,
                    value: `G${x.c.product.generation} · appeal ${Math.round(x.appeal)} · ${Math.round(x.c.product.ageMonths)} mo old`,
                    me: x.c.isPlayer
                }))
            });
        return out;
    },

    operations: (_s, p) => {
        const out: Memo[] = [];
        const { unitsDemanded: wanted, unitsSold: sold } = p.last;
        if (wanted > sold * M.shortfall && !building(p, 'factory') && !building(p, 'line'))
            out.push({
                topic: 'capacity',
                title: 'We are turning buyers away',
                text: `Last month buyers wanted ${count(wanted)} phones and we could supply ${count(sold)}. I recommend adding a production line or a shift before we advertise any harder.`,
                go: { panel: 'operations', region: p.homeId, tile: 'plant', label: 'Open Operations' }
            });
        for (const c of present(p)) {
            const m = p.markets[c.id];
            const freight = m.shipped * K.shippingCostPerUnit;
            if (c.id === p.homeId || m.factories > 0 || building(p, 'factory', c.id) || freight < M.freight) continue;
            out.push({
                topic: `freight:${c.id}`,
                title: `${c.name} could use its own factory`,
                text: `We shipped ${count(m.shipped)} phones from ${COUNTRY_BY_ID[p.homeId].name} to ${c.name} last month, about ${money(freight)} in freight. I recommend a factory in the region: it ends the freight and frees capacity at home.`,
                go: { panel: 'operations', region: c.id, tile: 'plant', label: 'Open Operations' }
            });
        }
        return out;
    },

    legal: (_s, p) => {
        const out: Memo[] = [];
        const claims = p.claims ?? [];
        const urgent = claims.filter((c) => c.left <= M.claimMonths);
        if (urgent.length)
            out.push({
                topic: 'claims',
                title:
                    urgent.length === 1
                        ? 'A case is about to settle itself'
                        : `${urgent.length} cases are about to settle themselves`,
                text: `${urgent[0].title} has ${urgent[0].left === 1 ? 'one month' : `${urgent[0].left} months`} left to answer${urgent.length > 1 ? ', and it is not the only one' : ''}. Unanswered, a case is settled at full price. I recommend deciding which to settle and which to contest.`,
                go: { panel: 'news', label: 'Open the cases' }
            });
        for (const k of SCRUTINY_KINDS) {
            if (k.track === 'audit') continue;
            if (scrutinyBand(p, k.id) < 1 || lvl(p, k.track) >= 3 || building(p, k.track)) continue;
            const track = TRACKS.find((t) => t.id === k.track)?.name ?? k.track;
            out.push({
                topic: `scrutiny:${k.id}`,
                title: `${k.name} are watching us`,
                text: `Attention from ${k.name.toLowerCase()} stands at ${Math.round(p.scrutiny[k.id])} out of 100. Past 60 it starts to cost us: ${k.action.toLowerCase()}. I recommend the next ${track} level now, while it is still cheap to stay ahead.`,
                go: { panel: 'governance', region: p.homeId, tile: k.track, label: 'Open Legal' }
            });
        }
        return out;
    },

    governance: (state, p) => {
        const out: Memo[] = [];
        if (lvl(p, 'audit') === 0 && !building(p, 'audit') && state.month >= M.erpMonth)
            out.push({
                topic: 'erp',
                title: 'We need an ERP system before we grow',
                text: 'The books are still kept by hand. No new market can be opened until an ERP system is in place, and it takes time to put in. I recommend starting it now.',
                go: { panel: 'finance', tile: 'audit', label: 'Open Finance' }
            });
        const revenue = p.last.revenue;
        if (p.debt > Math.max(M.creditFloor, revenue * M.creditMonths))
            out.push({
                topic: 'credit',
                title: 'The credit line is carrying too much',
                text: `We owe ${money(p.debt)} on the credit line, more than ${M.creditMonths} months of sales. It is the dearest money we have. I recommend moving it to a term loan at a fixed rate, or selling shares.`,
                go: { panel: 'finance', tile: 'financing', label: 'Open Finance' }
            });
        // Behind the board's price with thin margins: investors pay a multiple of profit, so costs are the lever.
        const year = state.history.slice(-12);
        const sales = year.reduce((sum, h) => sum + h.revenue, 0);
        const profit = year.reduce((sum, h) => sum + h.profit, 0);
        const expected = expectedPrice(state);
        if (year.length >= 12 && sales > 0 && state.stock.price < expected && profit / sales < M.marginFloor) {
            const multiple = earningsMultiple(state, p);
            const eps = profit / state.stock.shares;
            const perMillion = (1e6 * multiple) / state.stock.shares;
            const costs: [string, number][] = [
                ['payroll', p.last.payroll],
                ['advertising', p.last.marketingCost],
                ['freight', p.last.shipping],
                ['consultants', p.last.consulting ?? 0]
            ];
            const [biggest, amount] = costs.sort((a, b) => b[1] - a[1])[0];
            out.push({
                topic: 'costs',
                title: 'We need to cut costs to lift the share price',
                text: `The share price is $${state.stock.price.toFixed(2)} against the $${expected.toFixed(2)} the board expects. Operating profit is only ${Math.round((profit / sales) * 100)}% of sales, which is $${eps.toFixed(2)} a share (EPS). Investors pay about ${multiple.toFixed(0)} times profit, so every $1M a year we take out of costs adds about $${perMillion.toFixed(2)} to the share price. Our largest running cost is ${biggest}, at ${money(amount)} a month. I recommend starting there.`,
                go: { panel: 'report', label: 'Open dashboard' }
            });
        }
        const idle = idleCash(state, p);
        if (idle > 0)
            out.push({
                topic: 'idle',
                title: 'Cash is sitting idle',
                text: `About ${money(idle)} of our ${money(p.cash)} is more than the business needs to run. The board will notice. I recommend putting it to work: larger department budgets, a factory${state.stock.public ? ', or a dividend' : ''}.`,
                go: { panel: 'budget', label: 'Adjust budgets' }
            });
        // Idle fund money being spent on nothing: the CFO names the worst department and the way to stop it.
        const leaks = (Object.keys(p.funds) as Seat[])
            .map((seat) => ({ seat, amount: p.leak?.[seat] ?? 0 }))
            .filter((x) => x.amount > 0)
            .sort((a, b) => b.amount - a.amount);
        const leaked = leaks.reduce((sum, x) => sum + x.amount, 0);
        if (leaked >= RULES.discretionary.memoFloor)
            out.push({
                topic: 'discretionary',
                title: 'Idle budgets are being spent on nothing',
                text: `Last month the departments spent ${money(leaked)} on discretionary items: travel, agencies, things nobody planned. ${ROLES[leaks[0].seat].dept} is the largest at ${money(leaks[0].amount)}. It happens when a fund holds more than ${RULES.discretionary.bufferMonths} months of what the department costs to run. A department never spends more than ${Math.round(RULES.discretionary.cap * 100)}% of its monthly allowance this way. I recommend lowering those budget shares or taking the money back; a higher Audit level also tightens it.`,
                go: { panel: 'budget', label: 'Adjust budgets' },
                rows: leaks.map((x) => ({
                    name: ROLES[x.seat].dept,
                    value: `${money(x.amount)} last month · fund holds ${money(p.funds[x.seat])}`
                }))
            });
        const seats = (Object.keys(p.funds) as Seat[]).filter(
            (s) => p.funds[s] > M.fundFloor && p.funds[s] > p.lastFunded[s] * M.fundMonths
        );
        const fat = seats.sort((a, b) => p.funds[b] - p.funds[a])[0];
        if (fat)
            out.push({
                topic: `fund:${fat}`,
                title: `The ${ROLES[fat].dept} fund is not being spent`,
                text: `${ROLES[fat].dept} holds ${money(p.funds[fat])}, more than ${M.fundMonths} months of what it is paid. I recommend either starting projects there or giving part of its share to a department that is short.`,
                go: { panel: 'budget', label: 'Adjust budgets' }
            });
        return out;
    }
};

const SEATS = Object.keys(DESK) as Seat[];

/** How each chief officer describes the job on their first day. */
const FIRST_DAY: Record<Seat, string> = {
    growth: 'My job is to get the phone known and on sale: advertising first, then sales channels to send buyers to.',
    product:
        'My job is to keep the phone ahead: design and performance now, and the next generation before this one is two years old.',
    operations:
        'My job is to make sure we can build what we sell: I will watch the factory and ask for lines before we sell out.',
    legal: 'My job is to keep scrutiny down and to answer every case before its deadline.',
    governance: 'My job is to keep the books, the funds and our credit in order, and to close each year quickly.'
};

/** A new officer's first memo: thanks for the seat, and what they would do first. */
export function welcomeMemo(state: GameState, p: Company, seat: Seat): GameEvent {
    const o = officerOf(p, seat)!;
    const ideas = DESK[seat](state, p).slice(0, 3);
    const first = ideas.length
        ? ` My first ${ideas.length === 1 ? 'recommendation' : 'recommendations'}: ${ideas.map((m, i) => `(${i + 1}) ${m.title}`).join(', ')}.`
        : ' I see nothing urgent today; I will write when I do.';
    return {
        month: state.month,
        kind: 'good',
        cat: 'memo',
        title: `Thank you for hiring me`,
        text: `Thank you for hiring me as your ${ROLES[seat].name}. ${FIRST_DAY[seat]}${first}`,
        from: `${o.name}, ${ROLES[seat].name}`,
        go: ideas[0]?.go
    };
}

/**
 * At most one memo a month, from the officer who has been quiet longest. An officer still settling
 * in writes nothing, and nobody raises the same subject twice within a year.
 */
export function writeMemos(state: GameState, p: Company, events: GameEvent[]): void {
    if (state.month < M.quietMonths) return;
    const sent = (p.memos ??= {});
    const last = (key: string) => sent[key] ?? -Infinity;
    if (state.month - last('any') < M.between) return;

    let pick: { seat: Seat; memo: Memo } | undefined;
    for (const seat of SEATS) {
        const o = officerOf(p, seat);
        if (!o || o.onboarding > 0 || state.month - last(`by:${seat}`) < M.gap) continue;
        const memo = DESK[seat](state, p).find((m) => state.month - last(m.topic) >= M.repeat);
        if (memo && (!pick || last(`by:${seat}`) < last(`by:${pick.seat}`))) pick = { seat, memo };
    }
    if (!pick) return;

    const { seat, memo } = pick;
    sent.any = sent[`by:${seat}`] = sent[memo.topic] = state.month;
    events.push({
        month: state.month,
        kind: 'info',
        cat: 'memo',
        title: memo.title,
        text: memo.text,
        from: `${officerOf(p, seat)!.name}, ${ROLES[seat].name}`,
        go: memo.go,
        rows: memo.rows
    });
}
