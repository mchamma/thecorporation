import { COUNTRIES } from '../data/countries';
import { RULES } from '../industries/consumer-electronics';
import { budgetLeft, fundDepartments, spendFrom } from './budget';
import { countryRunningCost, localCostFactor, marketingCost, modifierProduct } from './market';
import { annualInterestRate, creditMult, upkeepFactor } from './tracks';
import type { Company, GameEvent, GameState, MonthFinancials } from './types';

export function emptyFinancials(): MonthFinancials {
    return {
        revenue: 0,
        cogs: 0,
        opex: 0,
        interest: 0,
        profit: 0,
        collections: 0,
        productionCost: 0,
        cashOpex: 0,
        marketingCost: 0,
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
    return Math.round(base * creditMult(company));
}

export function takeLoan(company: Company, amount: number): string | null {
    if (!(amount > 0)) return 'Invalid amount';
    if (company.debt + amount > creditLimit(company)) return 'Over the credit limit';
    company.debt += amount;
    company.cash += amount;
    company.monthFinancing += amount;
    return null;
}

export function repayLoan(company: Company, amount: number): string | null {
    const pay = Math.min(amount, company.debt, Math.max(0, company.cash));
    if (!(pay > 0)) return company.debt <= 0 ? 'No debt to repay' : 'Not enough cash';
    company.debt -= pay;
    company.cash -= pay;
    company.monthFinancing -= pay;
    return null;
}

/**
 * Month close for one company: produce, sell within available stock, then book revenue,
 * costs, collections and interest. Revenue and collections, and profit and cash, differ.
 */
export function closeMonth(state: GameState, company: Company, events: GameEvent[]): void {
    const unitCost = Math.round(company.unitCost * modifierProduct(state, 'unitCost', undefined, company.id));
    const wanted = COUNTRIES.reduce((sum, c) => sum + company.markets[c.id].demand, 0);

    const production = Math.max(0, Math.min(company.capacity, Math.ceil(company.forecast * 1.1) - company.inventory));
    const available = company.inventory + production;
    // When stock is short, every market gets the same share of what it asked for.
    const ratio = wanted > 0 ? Math.min(1, available / wanted) : 0;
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
    let localSavings = 0;
    for (const { c, price } of order) {
        const pos = company.markets[c.id];
        pos.units = Math.floor(pos.demand * ratio);
        pos.revenue = pos.units * price;
        const running = countryRunningCost(c.id, company);
        // Local warehouses and assembly make units sold here cheaper than the global unit cost.
        const localUnitCost = Math.round(unitCost * localCostFactor(company, c.id));
        localSavings += pos.units * (unitCost - localUnitCost);
        pos.profit = Math.round(
            pos.revenue -
                pos.units * localUnitCost -
                running -
                pos.revenue * (RULES.salesCostRate + RULES.hqRevenueRate)
        );
        pos.share = pos.units / (state.demand[c.id] || 1);
        unitsSold += pos.units;
        revenue += pos.revenue;
        countryCosts += running;
    }
    company.inventory = available - unitsSold;

    const productionCost = production * unitCost;
    const cogs = unitsSold * unitCost - localSavings;
    // Each department gets its share of this month's gross margin.
    if (company.isPlayer) fundDepartments(company, revenue - cogs);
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
                text: 'The Growth fund cannot cover advertising upkeep. Awareness will fade until the fund recovers.'
            });
        }
        company.marketingPaused = unfunded;
    }
    if (company.marketingPaused) marketing = 0;
    if (company.isPlayer) spendFrom(company, 'growth', marketing);
    const cashOpex = Math.round(
        RULES.hqOverhead +
            marketing +
            countryCosts +
            company.capacity * RULES.capacityUpkeep * upkeepFactor(company) +
            revenue * (RULES.salesCostRate + RULES.hqRevenueRate)
    );
    const interest = Math.round((company.debt * annualInterestRate(company)) / 12);
    const opex = cashOpex + company.monthSpend + company.pendingWriteOff;
    const profit = revenue - cogs - opex - interest;

    company.receivables += revenue;
    const collections = Math.round(company.receivables * company.collectionRate);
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
        localSavings,
        initiativeSpend: company.monthSpend,
        financing: company.monthFinancing,
        unitsSold,
        unitsDemanded: wanted,
        production
    };
    company.monthSpend = 0;
    company.monthFinancing = 0;
    company.pendingWriteOff = 0;
    company.forecast = Math.round(0.5 * company.forecast + 0.5 * wanted);
    company.profitStreak = profit > 0 && company.cash > 0 ? company.profitStreak + 1 : 0;
}
