import { COUNTRIES } from '../data/countries';
import { RULES } from '../industries/consumer-electronics';
import { SCRUTINY_KINDS } from './scrutiny';
import type { Company, GameEvent, GameState } from './types';

/**
 * What the CEO learns and then does in person. A lesson costs money and months, and only one is
 * studied at a time. Once learned it opens one action the CEO can take, then not again for a while.
 */
export interface CeoLesson {
    id: string;
    name: string;
    icon: string;
    cost: number;
    months: number;
    action: {
        name: string;
        cost: number;
        cooldownMonths: number;
        /** Awareness added in every region the company sells in (0.04 = 4 points). */
        awareness?: number;
        /** Board confidence added. */
        board?: number;
        /** Points taken off each scrutiny meter. */
        scrutiny?: number;
        /** Loyalty added to every chief officer. */
        loyalty?: number;
    };
}

export const LESSONS: CeoLesson[] = RULES.ceo.lessons;
const lessonOf = (id: string) => LESSONS.find((l) => l.id === id);
const clamp = (n: number) => Math.max(0, Math.min(100, n));

/** Where the CEO stands on one lesson. */
export function lessonStatus(state: GameState, p: Company, id: string) {
    const c = p.ceoLessons;
    const learned = !!c?.learned.includes(id);
    const studying = c?.studying?.id === id ? c.studying.left : 0;
    /** Months before the action can be taken again. */
    const wait = learned ? Math.max(0, (c?.ready[id] ?? 0) - state.month) : 0;
    return { learned, studying, wait };
}

/** What a lesson's action does, in a few words. */
export function actionEffect(l: CeoLesson): string {
    const a = l.action;
    if (a.awareness) return `+${Math.round(a.awareness * 100)} awareness in every region you sell in`;
    if (a.board) return `+${a.board} board confidence`;
    if (a.scrutiny) return `−${a.scrutiny} on each scrutiny meter`;
    if (a.loyalty) return `+${a.loyalty} loyalty for every chief officer`;
    return '';
}

export function studyBlocker(state: GameState, p: Company, id: string): string | null {
    const l = lessonOf(id);
    if (!l) return 'No such lesson';
    const s = lessonStatus(state, p, id);
    if (s.learned) return 'Already learned';
    if (p.ceoLessons?.studying) return 'One lesson at a time: finish the one under way first';
    if (p.cash < l.cost) return 'Not enough cash';
    return null;
}

export function study(state: GameState, p: Company, id: string): string | null {
    const blocker = studyBlocker(state, p, id);
    if (blocker) return blocker;
    const l = lessonOf(id)!;
    p.cash -= l.cost;
    p.monthSpend += l.cost;
    p.ceoLessons ??= { learned: [], ready: {} };
    p.ceoLessons.studying = { id, left: l.months };
    return null;
}

export function actBlocker(state: GameState, p: Company, id: string): string | null {
    const l = lessonOf(id);
    if (!l) return 'No such lesson';
    const s = lessonStatus(state, p, id);
    if (!s.learned) return `Learn ${l.name.toLowerCase()} first`;
    if (s.wait > 0) return `Not again for ${s.wait} ${s.wait === 1 ? 'month' : 'months'}`;
    if (p.cash < l.action.cost) return 'Not enough cash';
    if (l.action.loyalty && !Object.keys(p.officers).length) return 'No chief officers to speak to';
    return null;
}

/** The CEO takes a learned action: its effect lands at once and it rests for its cooldown. */
export function act(state: GameState, p: Company, id: string): string | null {
    const blocker = actBlocker(state, p, id);
    if (blocker) return blocker;
    const l = lessonOf(id)!;
    const a = l.action;
    p.cash -= a.cost;
    p.monthSpend += a.cost;
    p.ceoLessons!.ready[id] = state.month + a.cooldownMonths;
    if (a.awareness)
        for (const k of COUNTRIES) {
            const pos = p.markets[k.id];
            if (pos.present) pos.awareness = Math.min(0.97, pos.awareness + a.awareness);
        }
    if (a.board) state.board.sentiment = clamp(state.board.sentiment + a.board);
    if (a.scrutiny) for (const k of SCRUTINY_KINDS) p.scrutiny[k.id] = clamp(p.scrutiny[k.id] - a.scrutiny);
    if (a.loyalty) for (const o of Object.values(p.officers)) if (o) o.loyalty = clamp(o.loyalty + a.loyalty);
    state.log.push({
        month: state.month,
        kind: 'good',
        cat: 'gossip',
        title: `${p.ceo ?? 'The CEO'}: ${a.name.toLowerCase()}`,
        text: `${actionEffect(l)}.`
    });
    return null;
}

/** Monthly: the lesson under way moves on, and is learned when its months are up. */
export function progressLessons(state: GameState, p: Company, events: GameEvent[]): void {
    const c = p.ceoLessons;
    if (!c?.studying) return;
    c.studying.left -= 1;
    if (c.studying.left > 0) return;
    const l = lessonOf(c.studying.id);
    c.learned.push(c.studying.id);
    delete c.studying;
    if (l)
        events.push({
            month: state.month,
            kind: 'good',
            title: `Lesson complete: ${l.name}`,
            text: `You can now ${l.action.name.toLowerCase()} from your CEO profile.`
        });
}

/** Learned actions the CEO could take right now. */
export function actionsReady(state: GameState, p: Company): number {
    return LESSONS.filter((l) => lessonStatus(state, p, l.id).learned && !actBlocker(state, p, l.id)).length;
}
