import { COUNTRIES } from '../data/countries';
import { FUNDS } from '../data/initiatives';
import { boost, officerOf } from './officers';
import { consultantBill, payroll, syncRivalStaff, totalPayroll } from './staff';
import { FUND_IDS } from './budget';
import { RULES } from '../industries/consumer-electronics';
import { budgetLeft, fundDepartments, spendFrom, zeroBudgets } from './budget';
import { countryRunningCost, localCostFactor, marketingCost, modifierProduct } from './market';
import { lvl, lvlIn, costIndex } from './tracks';
import { termDebt } from './debt';
import { plantUpkeep, syncCapacity } from './factory';
import { annualInterestRate, collectionRate, creditMult, upkeepFactor } from './tracks';
import type { Company, GameEvent, GameState, MonthFinancials, Seat } from './types';

export function emptyFinancials(): MonthFinancials {
    return {
        shipping: 0,
        revenue: 0,
        cogs: 0,
        opex: 0,
        interest: 0,
        profit: 0,
        collections: 0,
        productionCost: 0,
        cashOpex: 0,
        marketingCost: 0,
        payroll: 0,
        localSavings: 0,
        initiativeSpend: 0,
        financing: 0,
        unitsSold: 0,
        unitsDemanded: 0,
        production: 0
    };
}

export function creditLimit(company: Company): number {
    const base = Math.max(RULES.baseCreditLimit, Math.round(company.last.revenue * RULES.creditRevenueMultiple));
    return Math.round(base * creditMult(company) * (1 + boost(company, 'banker')));
}

export function takeLoan(company: Company, amount: number): string | null {
    if (!(amount > 0)) return 'Invalid amount';
    if (company.debt + amount > creditLimit(company)) return 'Over the credit limit';
    company.debt += amount;
    company.cash += amount;
    company.monthFinancing += amount;
    return null;
}

const TERM = RULES.financing.term;

/** The most the bank will lend long-term, on top of the credit line. */
export function termLimit(company: Company): number {
    return Math.round(creditLimit(company) * TERM.limitMultiple);
}

/** The fixed rate on a term loan signed now: below the credit line's, never under the floor. */
export function termRate(company: Company, month: number): number {
    return Math.max(TERM.minRate, annualInterestRate(company, month) - TERM.rateDiscount);
}

/** What a term loan of this size would cost each month at the start: principal plus interest. */
export function termPayment(company: Company, month: number, amount: number): number {
    return Math.round(amount / (TERM.years * 12) + (amount * termRate(company, month)) / 12);
}

export function termLoanBlocker(company: Company, amount: number): string | null {
    if (!(amount > 0)) return 'Invalid amount';
    if (lvl(company, 'audit') < TERM.auditLevel)
        return `Banks lend long-term only against audited accounts: Audit level ${TERM.auditLevel}`;
    if (termDebt(company) + amount > termLimit(company)) return 'Over the long-term lending limit';
    return null;
}

/** Borrow long-term: the cash arrives now and is repaid in equal monthly parts. */
export function takeTermLoan(company: Company, month: number, amount: number): string | null {
    const blocker = termLoanBlocker(company, amount);
    if (blocker) return blocker;
    const left = TERM.years * 12;
    (company.termLoans ??= []).push({
        principal: amount,
        payment: Math.ceil(amount / left),
        rate: termRate(company, month),
        left
    });
    company.cash += amount;
    company.monthFinancing += amount;
    return null;
}

/** Month close: interest on every term loan, and this month's principal. Returns the interest. */
function serviceTermLoans(company: Company): number {
    let interest = 0;
    for (const loan of company.termLoans ?? []) {
        interest += Math.round((loan.principal * loan.rate) / 12);
        const pay = Math.min(loan.payment, loan.principal);
        loan.principal -= pay;
        loan.left -= 1;
        company.cash -= pay;
        company.monthFinancing -= pay;
    }
    if (company.termLoans) company.termLoans = company.termLoans.filter((l) => l.principal > 0 && l.left > 0);
    return interest;
}

export interface LoanOffer {
    /** What to borrow to cover the purchase, rounded up; 0 when cash already covers it. */
    amount: number;
    rate: number;
    /** Interest a month on that amount. */
    monthly: number;
    /** Set when the bank will not lend that much. */
    refused: string;
}

/** The loan that would cover a purchase the company cannot pay for from cash. */
export function loanOffer(company: Company, month: number, cost: number): LoanOffer {
    const step = RULES.lending.loanRounding;
    const amount = Math.max(0, Math.ceil((cost - company.cash) / step) * step);
    const rate = annualInterestRate(company, month);
    const room = Math.max(0, creditLimit(company) - company.debt);
    return {
        amount,
        rate,
        monthly: Math.round((amount * rate) / 12),
        refused:
            amount > room ? `The bank will lend only $${Math.round(room / 1000).toLocaleString('en-US')}k more` : ''
    };
}

export function repayLoan(company: Company, amount: number): string | null {
    const pay = Math.min(amount, company.debt, Math.max(0, company.cash));
    if (!(pay > 0)) return company.debt <= 0 ? 'No debt to repay' : 'Not enough cash';
    company.debt -= pay;
    company.cash -= pay;
    company.monthFinancing -= pay;
    return null;
}

interface Supply {
    /** Units sold per region, and what those units cost to make (and ship). */
    units: Record<string, number>;
    cost: Record<string, number>;
    production: number;
    productionCost: number;
    cogs: number;
    localSavings: number;
    shipping: number;
}

/**
 * What a component shortage does to unit cost. Each level of Supply resilience halves the increase:
 * the player's level is that of the region the phones are made in, a rival's is company-wide.
 */
export function shortageFactor(state: GameState, company: Company, regionId: string): number {
    const raw = modifierProduct(state, 'unitCost', undefined, company.id);
    if (raw <= 1) return raw;
    const level = company.isPlayer ? lvlIn(company, 'supply', regionId) : company.supplyResilience;
    return 1 + (raw - 1) / Math.pow(2, level);
}

/** What it costs the player to make one phone in a region's factory this month. */
export function regionUnitCost(state: GameState, company: Company, regionId: string): number {
    return Math.round(
        company.unitCost *
            RULES.playerUnitCost *
            costIndex(regionId) *
            localCostFactor(company, regionId) *
            shortageFactor(state, company, regionId) *
            (1 - boost(company, 'cost') / 2)
    );
}

/** Monthly upkeep of the company's factories (one region's, when given). */
export function factoryUpkeep(company: Company, regionId?: string): number {
    if (!company.isPlayer) return company.capacity * RULES.capacityUpkeep * upkeepFactor(company, company.homeId);
    let total = 0;
    for (const c of COUNTRIES) {
        if (regionId && c.id !== regionId) continue;
        total += plantUpkeep(company, c.id);
    }
    return total;
}

/**
 * What a factory plans to sell next month: this month's demand carried on by its own growth, so a
 * rising market is met while there is capacity. The trend is capped either way, which keeps a sudden
 * stop from leaving a pile of stock.
 */
export function planFor(demand: number, before: number | undefined): number {
    const cap = RULES.supply.forecastTrendCap;
    const trend = demand + (demand - (before ?? demand));
    return Math.round(Math.max(demand * (1 - cap), Math.min(demand * (1 + cap), trend)));
}

/** Rivals: one factory and one stock for the whole company, shared out evenly when short. */
function pooledSupply(state: GameState, company: Company): Supply {
    const unitCost = Math.round(
        company.unitCost * costIndex(company.homeId) * shortageFactor(state, company, company.homeId)
    );
    const wanted = COUNTRIES.reduce((sum, c) => sum + company.markets[c.id].demand, 0);
    const production = Math.max(
        0,
        Math.min(company.capacity, Math.ceil(company.forecast * RULES.supply.productionBuffer) - company.inventory)
    );
    const available = company.inventory + production;
    const ratio = wanted > 0 ? Math.min(1, available / wanted) : 0;
    const out: Supply = {
        units: {},
        cost: {},
        production,
        productionCost: production * unitCost,
        cogs: 0,
        localSavings: 0,
        shipping: 0
    };
    let sold = 0;
    for (const c of COUNTRIES) {
        const pos = company.markets[c.id];
        if (!pos.present) continue;
        const units = Math.floor(pos.demand * ratio);
        const localUnitCost = Math.round(unitCost * localCostFactor(company, c.id));
        out.units[c.id] = units;
        out.cost[c.id] = units * localUnitCost;
        out.localSavings += units * (unitCost - localUnitCost);
        sold += units;
    }
    company.inventory = available - sold;
    out.cogs = sold * unitCost - out.localSavings;
    return out;
}

/**
 * The player: every region has its own factory and stock. A region sells what it makes; demand it
 * cannot meet is filled from the home region's spare stock when shipping is switched on there, at a
 * freight cost per phone. When the home region cannot cover every request, each gets the same share.
 */
function regionalSupply(state: GameState, company: Company): Supply {
    const K = RULES.supply;
    const home = company.homeId;
    syncCapacity(company);
    const regions = COUNTRIES.filter((c) => company.markets[c.id].present).map((c) => c.id);
    const out: Supply = {
        units: {},
        cost: {},
        production: 0,
        productionCost: 0,
        cogs: 0,
        localSavings: 0,
        shipping: 0
    };
    const unitCost: Record<string, number> = {};
    const available: Record<string, number> = {};
    const short: Record<string, number> = {};
    let asked = 0;
    for (const r of regions) {
        const pos = company.markets[r];
        unitCost[r] = regionUnitCost(state, company, r);
        pos.produced = Math.max(
            0,
            Math.min(pos.capacity, Math.ceil(pos.forecast * K.productionBuffer) - pos.inventory)
        );
        available[r] = pos.inventory + pos.produced;
        const demand = Math.floor(pos.demand);
        out.units[r] = Math.min(demand, available[r]);
        out.cost[r] = out.units[r] * unitCost[r];
        short[r] = r !== home && pos.transfer ? demand - out.units[r] : 0;
        asked += short[r];
        out.production += pos.produced;
        out.productionCost += pos.produced * unitCost[r];
    }
    const spare = home in available ? available[home] - out.units[home] : 0;
    const share = asked > 0 ? Math.min(1, spare / asked) : 0;
    let shippedOut = 0;
    for (const r of regions) {
        const pos = company.markets[r];
        pos.shipped = Math.floor(short[r] * share);
        shippedOut += pos.shipped;
        const freight = Math.round(pos.shipped * K.shippingCostPerUnit * (1 - 2 * boost(company, 'logistics')));
        out.units[r] += pos.shipped;
        out.cost[r] += pos.shipped * unitCost[home] + freight;
        out.shipping += freight;
        pos.inventory = available[r] - (out.units[r] - pos.shipped);
        // Plan next month for local demand; the home factory also plans for what the others asked of it.
        const wanted = pos.demand + (r === home ? asked : 0);
        pos.forecast = planFor(wanted, pos.lastDemand);
        pos.lastDemand = wanted;
    }
    if (home in available) company.markets[home].inventory -= shippedOut;
    for (const r of regions) out.cogs += out.cost[r];
    out.cogs -= out.shipping;
    company.inventory = regions.reduce((sum, r) => sum + company.markets[r].inventory, 0);
    company.capacity = regions.reduce((sum, r) => sum + company.markets[r].capacity, 0);
    return out;
}

/**
 * Month close for one company: produce, sell within available stock, then book revenue,
 * costs, collections and interest. Revenue and collections, and profit and cash, differ.
 */
export function closeMonth(state: GameState, company: Company, events: GameEvent[]): void {
    closeMonthInner(state, company, events);
}

/** What a fund may hold before the rest counts as idle: some months of the department's running costs. */
export function idleBuffer(running: number): number {
    const D = RULES.discretionary;
    return Math.max(D.floor, D.bufferMonths * running);
}

/** Share of a fund's idle money spent each month: less with every Audit level and with a settled CFO. */
export function discretionaryRate(company: Company): number {
    const D = RULES.discretionary;
    const cfo = officerOf(company, 'governance');
    const saved = D.perAudit * lvl(company, 'audit') + (cfo && cfo.onboarding <= 0 ? D.cfo : 0);
    return D.rate * Math.max(D.minFactor, 1 - saved);
}

/** What a department spends this month on nothing in particular, given what it costs to run. */
export function discretionarySpend(company: Company, dept: Seat, running: number, month: number): number {
    if (!company.isPlayer || month < RULES.discretionary.graceMonths) return 0;
    const idle = company.funds[dept] - idleBuffer(running);
    if (idle <= 0) return 0;
    const most = company.lastFunded[dept] * RULES.discretionary.cap;
    return Math.floor(Math.min(idle * discretionaryRate(company), most) / 1000) * 1000;
}

function closeMonthInner(state: GameState, company: Company, events: GameEvent[]): void {
    const wanted = COUNTRIES.reduce((sum, c) => sum + company.markets[c.id].demand, 0);
    const supply = company.isPlayer ? regionalSupply(state, company) : pooledSupply(state, company);
    const { production, productionCost, cogs, localSavings, shipping } = supply;
    const order = COUNTRIES.filter((c) => company.markets[c.id].present).map((c) => ({
        c,
        price: Math.round(company.markets[c.id].price * modifierProduct(state, 'price', c.id, company.id))
    }));
    for (const c of COUNTRIES) {
        const pos = company.markets[c.id];
        if (!pos.present) pos.units = pos.revenue = pos.profit = pos.share = 0;
    }

    let unitsSold = 0;
    let revenue = 0;
    let countryCosts = 0;
    for (const { c, price } of order) {
        const pos = company.markets[c.id];
        pos.units = supply.units[c.id] ?? 0;
        pos.revenue = pos.units * price;
        const running = countryRunningCost(c.id, company);
        pos.profit = Math.round(
            pos.revenue - (supply.cost[c.id] ?? 0) - running - pos.revenue * (RULES.salesCostRate + RULES.hqRevenueRate)
        );
        pos.share = pos.units / (state.demand[c.id] || 1);
        unitsSold += pos.units;
        revenue += pos.revenue;
        countryCosts += running;
    }

    // Each department gets its share of this month's gross margin.
    if (company.isPlayer) fundDepartments(company, revenue - cogs);
    // Salaries come first, out of each department's fund. A fund pushed below zero must recover
    // before that department can buy anything else.
    if (!company.isPlayer) syncRivalStaff(company);
    const payrollCost = totalPayroll(company);
    const consulting = consultantBill(company);
    if (company.isPlayer) {
        for (const d of FUND_IDS) {
            const before = company.funds[d];
            // Consultants covering for a team that is too small are billed to the same fund.
            spendFrom(company, d, payroll(company, d) + consultantBill(company, d));
            if (before >= 0 && company.funds[d] < 0) {
                events.push({
                    month: state.month,
                    kind: 'bad',
                    title: `${FUNDS.find((x) => x.id === d)!.name} cannot cover its payroll`,
                    text: 'Salaries and any consultants were paid from cash and the department fund is overdrawn. Raise its budget share or shrink the team.'
                });
            }
        }
    }
    // Advertising upkeep comes out of the Growth fund; when that runs dry, advertising goes on hold.
    // (Rivals have no funds: their AI decides when to pause.)
    let marketing = marketingCost(company);
    if (company.isPlayer) {
        const unfunded = marketing > budgetLeft(company, 'growth');
        if (unfunded && !company.marketingPaused) {
            events.push({
                month: state.month,
                kind: 'bad',
                title: 'Advertising on hold',
                text: 'The Marketing fund cannot cover advertising upkeep. Awareness will fade until the fund recovers.'
            });
        }
        company.marketingPaused = unfunded;
    }
    if (company.marketingPaused) marketing = 0;
    if (company.isPlayer) spendFrom(company, 'growth', marketing);
    // Money left idle in a fund gets spent: the departments find uses for it that build nothing.
    let discretionary = 0;
    if (company.isPlayer) {
        company.leak = zeroBudgets();
        for (const d of FUND_IDS) {
            const running = payroll(company, d) + consultantBill(company, d) + (d === 'growth' ? marketing : 0);
            const amount = discretionarySpend(company, d, running, state.month);
            if (amount <= 0) continue;
            spendFrom(company, d, amount);
            company.leak[d] = amount;
            discretionary += amount;
        }
    }
    const cashOpex = Math.round(
        // The head office is paid for at home-region prices.
        Math.round(RULES.hqOverhead * costIndex(company.homeId)) +
            payrollCost +
            consulting +
            marketing +
            discretionary +
            countryCosts +
            factoryUpkeep(company) +
            shipping +
            revenue * (RULES.salesCostRate + RULES.hqRevenueRate)
    );
    const interest =
        Math.round((company.debt * annualInterestRate(company, state.month)) / 12) + serviceTermLoans(company);
    const opex = cashOpex + company.monthSpend + company.pendingWriteOff;
    const profit = revenue - cogs - opex - interest;

    company.receivables += revenue;
    const collections = Math.round(company.receivables * collectionRate(company));
    company.receivables -= collections;
    company.cash += collections + localSavings - productionCost - cashOpex - interest;

    // Emergency financing: draw on the credit line if one is still available.
    if (company.cash < 0) {
        const need = Math.ceil(-company.cash / 100_000) * 100_000;
        if (company.debt + need <= creditLimit(company)) {
            company.debt += need;
            company.cash += need;
            company.monthFinancing += need;
            if (company.isPlayer) {
                events.push({
                    month: state.month,
                    kind: 'bad',
                    title: 'Emergency credit drawn',
                    text: `The bank covered a $${(need / 1e6).toFixed(1)}M shortfall. Debt is rising.`
                });
            }
        } else {
            company.bankrupt = true;
        }
    }

    company.last = {
        revenue,
        cogs,
        opex,
        interest,
        profit,
        collections,
        productionCost,
        cashOpex,
        marketingCost: marketing,
        payroll: payrollCost,
        consulting,
        discretionary,
        firms: company.firmFees ?? 0,
        shipping,
        localSavings,
        initiativeSpend: company.monthSpend,
        financing: company.monthFinancing,
        unitsSold,
        unitsDemanded: wanted,
        production
    };
    company.monthSpend = 0;
    company.firmFees = 0;
    company.monthFinancing = 0;
    company.pendingWriteOff = 0;
    if (!company.isPlayer) {
        company.forecast = planFor(wanted, company.lastWanted);
        company.lastWanted = wanted;
    }
    company.profitStreak = profit > 0 && company.cash > 0 ? company.profitStreak + 1 : 0;
}
