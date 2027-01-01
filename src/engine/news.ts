import type { GameEvent, NewsCat } from './types';

/** The kinds that are memos (written to the CEO) and not news: they have a screen of their own. */
export const MEMO_CATS: NewsCat[] = ['board', 'memo', 'legal'];
export const isMemo = (cat: NewsCat) => MEMO_CATS.includes(cat);

/** The kinds of news, in the order the News shows them. */
export const NEWS_CATS: { id: NewsCat; name: string; icon: string }[] = [
    { id: 'board', name: 'Board memo', icon: '📋' },
    { id: 'memo', name: 'Internal memo', icon: '📝' },
    { id: 'gossip', name: 'Internal gossip', icon: '💬' },
    { id: 'external', name: 'External news', icon: '🌍' },
    { id: 'legal', name: 'Legal memos', icon: '⚖️' }
];

/**
 * Which kind of news an item is. New items carry their kind from where they were written; an item
 * from an older save, or one written without a kind, is sorted by what it talks about.
 */
export function newsCat(e: GameEvent): NewsCat {
    if (e.cat) return e.cat;
    if (e.kind === 'rival') return 'external';
    const t = e.title.toLowerCase();
    if (/case|lawsuit|probe|ruling|settle|court|fine\b|regulator|law firm|auditors?:|complaint|inquiry/.test(t))
        return 'legal';
    if (/board|dividend|shares?\b|ipo|milestone|loan|credit|budget|fired|public|funding/.test(t)) return 'board';
    if (/recall|retailer|trade show|collapses|supplier|strike|shortage|has time to spare/.test(t)) return 'external';
    return 'gossip';
}

/** Mark every item from `from` on that has no kind yet. Rivals' doings are always news from outside. */
export function tagNews(events: GameEvent[], from: number, cat: NewsCat): void {
    for (let i = from; i < events.length; i++) events[i].cat ??= events[i].kind === 'rival' ? 'external' : cat;
}
