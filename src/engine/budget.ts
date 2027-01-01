import { RULES } from '../industries/consumer-electronics';
import type { Company, DeptBudgets, Seat } from './types';

/** The funds, in the order they are listed. Legal and Finance (`governance`) are budgeted apart. */
export const FUND_IDS: Seat[] = ['growth', 'product', 'operations', 'legal', 'governance'];

export function zeroBudgets(): DeptBudgets {
    return { growth: 0, product: 0, operations: 0, legal: 0, governance: 0 };
}

/** What a department has available to commit right now. */
export function budgetLeft(company: Company, dept: Seat): number {
    return Math.max(0, company.funds[dept]);
}

export function totalShare(shares: DeptBudgets): number {
    return FUND_IDS.reduce((sum, d) => sum + shares[d], 0);
}

/** Check a set of budget shares; returns the rounded shares or an error message. */
export function validShares(shares: DeptBudgets): DeptBudgets | string {
    const next = zeroBudgets();
    for (const d of FUND_IDS) {
        const value = Math.round(shares[d] * 100) / 100;
        if (!(value >= 0) || value > RULES.maxBudgetShare) return 'Invalid budget share';
        next[d] = value;
    }
    if (totalShare(next) > 1.0001) return 'Budgets cannot add up to more than 100% of gross margin';
    return next;
}

/**
 * The default day-one split for a company starting with this much cash: the rule's split, scaled
 * to the cash and rounded to the fund step.
 */
export function defaultStartFunds(cash: number): DeptBudgets {
    const out = zeroBudgets();
    for (const d of FUND_IDS)
        out[d] = Math.round((RULES.startFunds[d] * cash) / RULES.startCash / RULES.fundStep) * RULES.fundStep;
    return out;
}

/** Check a day-one split of the starting cash; returns the rounded amounts or an error message. */
export function validStartFunds(company: Company, start: DeptBudgets): DeptBudgets | string {
    const next = zeroBudgets();
    for (const d of FUND_IDS) {
        if (!(start[d] >= 0)) return 'Invalid department fund';
        next[d] = Math.round(start[d]);
    }
    if (FUND_IDS.reduce((sum, d) => sum + next[d], 0) > company.cash)
        return 'Department funds cannot add up to more than the cash you have';
    return next;
}

/** Day one: nothing has been sold, so the departments are funded out of the starting cash. */
export function seedFunds(company: Company, start: DeptBudgets): void {
    for (const d of FUND_IDS) company.funds[d] = start[d];
}

/** Cash that no department has a claim on: what can still be handed to one. */
export function freeCash(company: Company): number {
    return Math.max(0, Math.floor(company.cash - FUND_IDS.reduce((sum, d) => sum + Math.max(0, company.funds[d]), 0)));
}

export function moveFundsBlocker(company: Company, dept: Seat, amount: number): string | null {
    if (!FUND_IDS.includes(dept) || !Number.isFinite(amount) || amount === 0) return 'Invalid amount';
    if (amount > 0 && amount > company.cash) return 'Not enough cash in the bank';
    if (amount < 0 && -amount > budgetLeft(company, dept)) return 'The fund does not hold that much';
    return null;
}

/**
 * Raise or lower what a department may spend. No money leaves the bank: a fund is an allowance. The
 * budget is the CEO's own rule, so the only limit on raising one is having that much cash on hand.
 */
export function moveFunds(company: Company, dept: Seat, amount: number): string | null {
    const blocker = moveFundsBlocker(company, dept, amount);
    if (blocker) return blocker;
    company.funds[dept] += Math.round(amount);
    return null;
}

/** Month close: each department receives its share of the month's gross margin. Unspent funds carry over. */
export function fundDepartments(company: Company, grossMargin: number): void {
    for (const d of FUND_IDS) {
        const added = Math.round(Math.max(0, grossMargin) * company.budgetShare[d]);
        company.funds[d] += added;
        company.lastFunded[d] = added;
    }
}

/**
 * A game saved before Legal and Finance had separate funds: Legal takes over what the shared fund
 * held and received, and Finance starts with a small share of it.
 */
export function splitLegalFund(company: Company): void {
    if (company.funds.legal !== undefined) return;
    const L = RULES.legacyLegalSplit;
    const held = company.funds.governance;
    company.funds.legal = Math.round(held * L);
    company.funds.governance = held - company.funds.legal;
    const share = company.budgetShare.governance;
    company.budgetShare.legal = Math.round(share * L * 100) / 100;
    company.budgetShare.governance = Math.round((share - company.budgetShare.legal) * 100) / 100;
    company.lastFunded.legal = company.lastFunded.governance;
    company.lastFunded.governance = 0;
    company.spent.legal = company.spent.governance;
    company.spent.governance = 0;
}

/** A department commits money from its fund. */
export function spendFrom(company: Company, dept: Seat, amount: number): void {
    company.funds[dept] -= amount;
    company.spent[dept] += amount;
}
