import { RULES } from '../industries/consumer-electronics';
import { openProblems } from './advisor';
import { monthsToFiring, moodIndex } from './board';
import { officerOf, ROLES } from './officers';
import { SCRUTINY_KINDS } from './scrutiny';
import { scrutinyBand } from './tracks';
import type { AdvisorWarning, Company, GameState, Seat } from './types';

/** Something going wrong that the player can still act on. Orange is building up; red is about to cost them. */
export interface Alert {
    key: string;
    icon: string;
    title: string;
    /** What happens, and when. */
    note: string;
    tone: 'warn' | 'bad';
    /** How far along it is, 0-1: time run for a countdown, or the level of a meter. */
    progress: number;
    /** The screen that deals with it, and for a department the region to open it in. */
    panel: AdvisorWarning['panel'];
    region?: string;
    /** The tile to open on that department's screen. */
    focus?: string;
}

const mo = (n: number) => `${n} mo`;

/** Everything on the watch list, most urgent first. */
export function alerts(state: GameState, p: Company): Alert[] {
    const out: Alert[] = [];
    const home = p.homeId;

    if (state.board.furiousMonths > 0) {
        const left = monthsToFiring(state);
        const furious = moodIndex(state.board.sentiment) === 0;
        out.push({
            key: 'board',
            icon: '🪑',
            title: furious ? 'The board is furious' : 'The board has not forgotten',
            note: furious ? `replaces you in ${mo(left)}` : `${mo(left)} of furious left before it replaces you`,
            tone: furious ? 'bad' : 'warn',
            progress: state.board.furiousMonths / RULES.board.fireMonths,
            panel: 'report'
        });
    }

    // Cases waiting for an answer are in the News, where they can be settled or contested.

    for (const c of p.cases) {
        const kind = SCRUTINY_KINDS.find((k) => k.id === c.kind)!;
        out.push({
            key: `case-${c.kind}${c.countryId ? `-${c.countryId}` : ''}`,
            icon: kind.icon,
            title: c.title,
            note: c.left > 0 ? `ruling in ${mo(c.left)}` : 'ruling due',
            tone: c.left <= 1 ? 'bad' : 'warn',
            progress: 1 - c.left / c.total,
            // An audit issue is on Finance's docket; the rest are on Legal's.
            panel: c.kind === 'auditors' ? 'finance' : 'governance',
            region: c.countryId ?? home,
            focus: `case:${p.cases.indexOf(c)}`
        });
    }

    // Consultants covering for a short team are reported in an internal memo and on the team's own screen.

    for (const dept of Object.keys(ROLES) as Seat[]) {
        const o = officerOf(p, dept);
        if (!o || o.low <= 0) continue;
        const left = Math.max(1, RULES.officers.events.resignMonths - o.low);
        out.push({
            key: `officer-${dept}`,
            icon: '👔',
            title: `${ROLES[dept].title} ${o.name} is about to resign`,
            note: `leaves in ${mo(left)}`,
            tone: 'bad',
            progress: o.low / RULES.officers.events.resignMonths,
            panel: dept === 'legal' ? 'governance' : dept === 'governance' ? 'finance' : dept,
            region: home
        });
    }

    for (const kind of SCRUTINY_KINDS) {
        const band = scrutinyBand(p, kind.id);
        if (band < 2) continue;
        out.push({
            key: `scrutiny-${kind.id}`,
            icon: kind.icon,
            title: `${kind.name}: ${band === 3 ? 'crisis' : 'action'}`,
            note: (band === 3 ? kind.crisis : kind.action).toLowerCase(),
            tone: band === 3 ? 'bad' : 'warn',
            progress: p.scrutiny[kind.id] / 100,
            panel: 'governance',
            region: home
        });
    }

    for (const problem of openProblems(state)) {
        // Scrutiny has its own rows above.
        if (problem.kind === 'scrutiny') continue;
        out.push({
            key: `problem-${problem.kind}`,
            icon: '⚠',
            title: problem.label,
            note: problem.warned
                ? `${mo(problem.months)} · the board has warned you`
                : problem.left === null
                  ? `${mo(problem.months)} running`
                  : `board steps in in ${mo(problem.left)}`,
            tone: problem.warned ? 'bad' : 'warn',
            progress: problem.warned ? 1 : Math.min(1, problem.months / problem.patience),
            panel: problem.panel,
            region: home
        });
    }

    return out.sort((a, b) => Number(b.tone === 'bad') - Number(a.tone === 'bad'));
}
