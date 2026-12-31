import type { Company } from './types';

/** What is still owed on long-term loans. */
export function termDebt(company: Company): number {
    return (company.termLoans ?? []).reduce((sum, l) => sum + l.principal, 0);
}

/** Everything the company owes the bank: the credit line and the long-term loans. */
export function totalDebt(company: Company): number {
    return company.debt + termDebt(company);
}
