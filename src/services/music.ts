/**
 * In-game music, generated live with the Web Audio API (no audio files): a slow chord loop of soft
 * pads, a bass note and a sparse melody picked from each chord. Browsers only allow sound after a
 * click, so start() is called from the buttons that begin a game.
 */
import { ref } from 'vue';

const KEY = 'the-corporation-music';
const BAR = 4.8; // seconds per chord
const VOLUME = 0.16;

/** Chords as semitones above A2: Am9, Fmaj7, Cmaj7, G6. */
const CHORDS = [
    [0, 7, 15, 22, 26],
    [-4, 8, 12, 19, 23],
    [3, 10, 15, 19, 26],
    [-2, 5, 14, 17, 26]
];
const ROOT = 110;
const freq = (semitones: number) => ROOT * Math.pow(2, semitones / 12);

function stored(): boolean {
    try {
        return localStorage.getItem(KEY) !== 'off';
    } catch {
        return true;
    }
}

/** The player's preference. Music only sounds while a game is running. */
export const musicOn = ref(stored());

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let timer: number | undefined;
let nextBar = 0;
let bar = 0;
let playing = false;

function voice(
    type: OscillatorType,
    hz: number,
    at: number,
    length: number,
    peak: number,
    attack: number,
    cutoff: number
): void {
    if (!ctx || !master) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    osc.type = type;
    osc.frequency.value = hz;
    // A touch of detune keeps stacked notes from sounding static.
    osc.detune.value = (Math.random() - 0.5) * 12;
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(peak, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(filter).connect(gain).connect(master);
    osc.start(at);
    osc.stop(at + length + 0.05);
}

function scheduleBar(at: number): void {
    const chord = CHORDS[bar % CHORDS.length];
    // Pad: the whole chord, slow in and slow out, overlapping the next bar.
    for (const n of chord.slice(1)) voice('triangle', freq(n), at, BAR * 1.35, 0.09, BAR * 0.35, 900);
    // Bass: the root, an octave down.
    voice('sine', freq(chord[0] - 12), at, BAR * 1.1, 0.22, 0.4, 400);
    // Melody: a few soft plucks from the upper chord notes, different every time round.
    const steps = 8;
    for (let i = 0; i < steps; i++) {
        if (Math.random() > (i % 2 === 0 ? 0.55 : 0.25)) continue;
        const n = chord[2 + Math.floor(Math.random() * (chord.length - 2))] + 12;
        voice('sine', freq(n), at + (i * BAR) / steps, 1.6, 0.07, 0.02, 2400);
    }
    bar++;
}

function pump(): void {
    if (!ctx || !playing) return;
    while (nextBar < ctx.currentTime + 1.5) {
        scheduleBar(nextBar);
        nextBar += BAR;
    }
}

function fade(to: number, seconds: number): void {
    if (!ctx || !master) return;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
    master.gain.linearRampToValueAtTime(to, ctx.currentTime + seconds);
}

/** Begin playing if the player wants music. Call from a click handler. */
export function startMusic(): void {
    if (!musicOn.value || playing) return;
    const Ctor =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    if (!ctx) {
        ctx = new Ctor();
        master = ctx.createGain();
        master.gain.value = 0;
        master.connect(ctx.destination);
    }
    void ctx.resume();
    playing = true;
    nextBar = ctx.currentTime + 0.1;
    fade(VOLUME, 2);
    pump();
    timer = window.setInterval(pump, 500);
}

export function stopMusic(): void {
    if (!playing) return;
    playing = false;
    window.clearInterval(timer);
    fade(0, 0.8);
}

/** The music button: flips the preference, remembers it, and starts or stops the sound. */
export function toggleMusic(): void {
    musicOn.value = !musicOn.value;
    try {
        localStorage.setItem(KEY, musicOn.value ? 'on' : 'off');
    } catch {
        // Private browsing: the choice just lasts for this visit.
    }
    if (musicOn.value) startMusic();
    else stopMusic();
}

if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
        if (!ctx) return;
        if (document.hidden) void ctx.suspend();
        else if (playing) void ctx.resume();
    });
}
