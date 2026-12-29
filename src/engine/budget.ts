import { RULES } from '../industries/consumer-electronics';
import type { Company, Dept, DeptBudgets } from './types';

export const DEPT_IDS: Dept[] = ['growth', 'product', 'operations', 'governance'];

export function zeroBudgets(): DeptBudgets {
    return { growth: 0, product: 0, operations: 0, governance: 0 };
}

/** What a department has available to commit right now. */
export function budgetLeft(company: Company, dept: Dept): number {
    return Math.max(0, company.funds[dept]);
}

export function totalShare(shares: DeptBudgets): number {
    return DEPT_IDS.reduce((sum, d) => sum + shares[d], 0);
}

/** Check a set of budget shares; returns the rounded shares or an error message. */
export function validShares(shares: DeptBudgets): DeptBudgets | string {
    const next = zeroBudgets();
    for (const d of DEPT_IDS) {
        const value = Math.round(shares[d] * 100) / 100;
        if (!(value >= 0) || value > RULES.maxBudgetShare) return 'Invalid budget share';
        next[d] = value;
    }
    if (totalShare(next) > 1.0001) return 'Budgets cannot add up to more than 100% of gross margin';
    return next;
}

/** Day one: there is no gross margin yet, so each department starts with a fund sized by its share. */
export function seedFunds(company: Company): void {
    for (const d of DEPT_IDS) company.funds[d] = Math.round(RULES.budgetSeed * company.budgetShare[d]);
}

/** Month close: each department receives its share of the month's gross margin. Unspent funds carry over. */
export function fundDepartments(company: Company, grossMargin: number): void {
    for (const d of DEPT_IDS) {
        const added = Math.round(Math.max(0, grossMargin) * company.budgetShare[d]);
        company.funds[d] += added;
        company.lastFunded[d] = added;
    }
}

/** A department commits money from its fund. */
export function spendFrom(company: Company, dept: Dept, amount: number): void {
    company.funds[dept] -= amount;
    company.spent[dept] += amount;
}
