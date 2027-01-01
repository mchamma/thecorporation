const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const START_YEAR = 2020;

export function money(n: number): string {
    const sign = n < 0 ? '−' : '';
    const a = Math.abs(n);
    if (a >= 1e9) return `${sign}$${(a / 1e9).toFixed(2)}B`;
    if (a >= 1e6) return `${sign}$${(a / 1e6).toFixed(a >= 1e8 ? 0 : a >= 1e7 ? 1 : 2)}M`;
    if (a >= 1e3) return `${sign}$${Math.round(a / 1e3)}k`;
    return `${sign}$${Math.round(a)}`;
}

export function pct(n: number, digits = 0): string {
    return `${(n * 100).toFixed(digits)}%`;
}

export function num(n: number): string {
    return Math.round(n).toLocaleString('en-US');
}

/** The letter on a company's badge: the first letter or digit of its name. */
export function initial(name: string): string {
    return (name.match(/[\p{L}\p{N}]/u)?.[0] ?? 'C').toUpperCase();
}

export function dateLabel(month: number): string {
    return `${MONTHS[month % 12]} ${START_YEAR + Math.floor(month / 12)}`;
}
