<script setup lang="ts">
import { computed } from 'vue';

/**
 * A team drawn from its own numbers: one figure at a desk for each person (or for each few, on a big
 * team), a consultant in grey with an amber tie for each one the team is short, and its skill as stars.
 * Your own people are coloured by what they do: blue keeps things running, purple builds, pale is free.
 *
 * What is not there yet is drawn too: faint figures for the people the hire on screen would add, a
 * faint star for the training on offer, and a blue star while the team is being trained.
 */
const props = withDefaults(
    defineProps<{
        people: number;
        need: number;
        skill: number;
        skillName: string;
        top: number;
        /** Of the people: how many keep what is built running, and how many are on projects. The rest are free. */
        upkeep?: number;
        building?: number;
        /** People the hire being looked at would add. */
        coming?: number;
        /** The next skill: being trained for, or only on offer. */
        training?: boolean;
        nextSkill?: boolean;
        /** What the consultants covering for missing people cost a month, as text. */
        consultantCost?: string;
    }>(),
    { coming: 0, upkeep: 0, building: 0, training: false, nextSkill: false, consultantCost: '' }
);

const COLS = 6;
const MAX = 18;
const SCALES = [1, 2, 5, 10, 25, 50, 100, 250, 500, 1000];
const layout = computed(() => {
    const most = Math.max(props.people + props.coming, props.need, 1);
    // A big team is drawn to scale, in a round number of people per figure.
    const per = SCALES.find((n) => most / n <= MAX) ?? Math.ceil(most / MAX);
    const filled = Math.ceil(props.people / per);
    const hired = Math.ceil((props.people + props.coming) / per);
    const total = Math.max(hired, Math.ceil(props.need / per));
    const seats = Array.from({ length: total }, (_, i) => ({
        x: 28 + (i % COLS) * 41,
        y: 62 + Math.floor(i / COLS) * 42,
        on: i < hired,
        // Seats fill in order: upkeep, then projects, then the free ones.
        job:
            i < Math.round(props.upkeep / per)
                ? 'upkeep'
                : i < Math.round((props.upkeep + props.building) / per)
                  ? 'building'
                  : 'free',
        // Would be hired: drawn like a person, but faint.
        faint: i >= filled && i < hired
    }));
    return { per, seats };
});
/** What the colours mean, for the ones on show: laid out left to right along the bottom. */
const legend = computed(() => {
    const items = [
        { label: 'Assigned', color: '#338ced', show: props.upkeep > 0 },
        { label: 'Building', color: '#8b6fe8', show: props.building > 0 },
        { label: 'Free', color: '#cfe0f5', show: true },
        { label: 'Consultant', color: '#8794a5', show: props.need > props.people }
    ].filter((i) => i.show);
    let x = 16;
    return items.map((i) => {
        const at = x;
        x += 18 + i.label.length * 6;
        return { ...i, x: at };
    });
});
/** One star per skill step: held, being trained for, on offer, or not yet. */
const stars = computed(() =>
    Array.from({ length: props.top + 1 }, (_, i) =>
        i <= props.skill
            ? 'held'
            : i === props.skill + 1 && props.training
              ? 'going'
              : i === props.skill + 1 && props.nextSkill
                ? 'faint'
                : 'none'
    )
);
</script>

<template>
    <svg
        class="team-art"
        viewBox="0 0 260 218"
        role="img"
        :aria-label="`Team of ${people}${need > people ? `, ${need - people} consultants covering` : ''}, skill ${skillName}`"
    >
        <rect x="1" y="1" width="258" height="216" rx="16" fill="#141c27" stroke="#2c3848" stroke-width="2" />
        <text x="16" y="28" class="ta-value">{{ skillName }}</text>
        <text x="244" y="28" text-anchor="end" class="ta-stars">
            <tspan v-for="(s, i) in stars" :key="i" :class="s">{{ s === 'none' ? '☆' : '★' }}</tspan>
        </text>
        <line x1="16" y1="40" x2="244" y2="40" stroke="#2c3848" stroke-width="1" />
        <g v-for="(s, i) in layout.seats" :key="i" :opacity="s.faint ? 0.35 : 1">
            <!-- the desk -->
            <rect :x="s.x - 14" :y="s.y + 16" width="28" height="6" rx="2" fill="#3a4656" />
            <circle :cx="s.x" :cy="s.y - 4" r="6" fill="#e3b08c" />
            <!-- one of your own in blue; a consultant standing in, in grey with an amber tie -->
            <path
                :d="`M${s.x - 9} ${s.y + 16} v-5 a9 8 0 0 1 18 0 v5 z`"
                :fill="
                    !s.on ? '#8794a5' : s.job === 'upkeep' ? '#338ced' : s.job === 'building' ? '#8b6fe8' : '#cfe0f5'
                "
            />
            <path v-if="!s.on" :d="`M${s.x - 2} ${s.y + 4} h4 l-1 9 h-2 z`" fill="#f2c14e" />
        </g>
        <text x="16" y="186" class="ta-label">
            {{ people }} {{ people === 1 ? 'person' : 'people' }}
            <tspan v-if="need > people" class="ta-consult">
                · {{ need - people }} {{ need - people === 1 ? 'consultant' : 'consultants' }} {{ consultantCost }}
            </tspan>
            <tspan v-if="coming" class="ta-coming">→ {{ people + coming }}</tspan>
        </text>
        <text v-if="layout.per > 1" x="244" y="186" text-anchor="end" class="ta-label">
            1 figure = {{ layout.per }} people
        </text>
        <g v-for="l in legend" :key="l.label" class="ta-key">
            <rect :x="l.x" y="197" width="9" height="9" rx="2" :fill="l.color" />
            <text :x="l.x + 13" y="205">{{ l.label }}</text>
        </g>
    </svg>
</template>
