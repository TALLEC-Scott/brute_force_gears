/*
 * mechanism.js — the pure maths behind v4 (no DOM, no three.js).
 *
 * v4 models a real mechanical counter (the Veeder-Root / odometer design):
 *
 *   - Every character position is a drum carrying the whole charset around
 *     its rim, plus two gears on its side faces:
 *       • a full "main" gear with T = base × k teeth (left face), driven from
 *         the previous stage, and
 *       • a "carry" segment (right face): a plain locking disc with a few
 *         teeth that only exist where the drum passes from its last character
 *         back to its first.
 *   - Between two drums sits a transfer pinion. It always meshes the main gear
 *     of drum i+1, but only meshes drum i while drum i's carry teeth pass by —
 *     i.e. once per revolution of drum i.
 *
 * Consequence (and the key difference from v3): the rotation of every drum is
 * not an animation chosen to "look right" — it *is* the brute-force counter.
 * Reading the characters under the window gives the candidate password, and
 * one full turn of drum i advances drum i+1 by exactly one character.
 *
 * Position model
 * --------------
 * The counter value is N (BigInt, whole attempts) + f (float in [0,1), how far
 * the motor has turned towards attempt N+1). Drum i's position, in characters:
 *
 *     pos_i = ⌊N / bⁱ⌋ + (N mod bⁱ = bⁱ − 1 ? f : 0)
 *
 * i.e. drum i only moves while every lower drum shows its last character and is
 * rolling over — exactly what the carry gearing allows, and continuous in f.
 */

/** Where the transfer pinions touch the drums (θ: 0 = facing the viewer, −π/2 = straight up). */
export const CONTACT_ANGLE = -2.0;

/** Initial phase of a transfer pinion's teeth: a gap faces the drum it meshes. */
export const pinionPhase = (s) => CONTACT_ANGLE + Math.PI + Math.PI / s;

export const CHARSETS = {
  demo: { label: 'A–C (demo)', chars: Array.from('ABC') },
  numeric: { label: '0–9', chars: Array.from('0123456789') },
  alpha: { label: 'A–Z', chars: Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ') },
  alphanumeric: { label: 'A–Z + 0–9', chars: Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789') },
};

/**
 * Tooth counts for a given charset size.
 *   k: main-gear teeth per character step (≥ 2 so small charsets still get a
 *      proper gear; 2 is the classic Veeder-Root value)
 *   T: main-gear teeth (= base × k)
 *   s: transfer-pinion teeth
 */
export function gearDesign(base) {
  const k = base <= 5 ? 6 : 2;
  const T = base * k;
  const s = Math.max(8, Math.round(T * 0.4));
  return { k, T, s };
}

/**
 * Carry-segment teeth on drum i, as tooth indices n of the main-gear grid
 * (tooth n sits at n × 2π/T in the drum frame, relative to the contact point).
 * They are k − 1 teeth evenly spread across the roll-over step, so a carry
 * tooth is at the contact point when the step is j/k complete (j = 1…k−1).
 */
export function carryTeeth(base) {
  const { k } = gearDesign(base);
  const teeth = [];
  for (let j = 1; j < k; j++) teeth.push((base - 1) * k + j);
  return teeth;
}

/** Index of `target` in the enumeration order (first character = least significant). */
export function targetIndex(target, chars) {
  const b = BigInt(chars.length);
  let idx = 0n;
  for (let i = target.length - 1; i >= 0; i--) {
    const d = chars.indexOf(target[i]);
    if (d < 0) throw new Error(`"${target[i]}" is not in the charset`);
    idx = idx * b + BigInt(d);
  }
  return idx;
}

/** Candidate string for counter value N (same order v3 used: first char fastest). */
export function candidate(N, chars, length) {
  const b = BigInt(chars.length);
  let s = '';
  let v = N;
  for (let i = 0; i < length; i++) {
    s += chars[Number(v % b)];
    v /= b;
  }
  return s;
}

/**
 * Drum positions for counter N + f.
 * Returns, per drum: { whole: BigInt ⌊N/bⁱ⌋, frac: float in [0,1) }.
 * The drum's continuous position in characters is whole + frac.
 */
export function drumPositions(N, f, base, length) {
  const b = BigInt(base);
  const out = [];
  let place = 1n; // bⁱ
  for (let i = 0; i < length; i++) {
    const whole = N / place;
    const rollingOver = N % place === place - 1n;
    out.push({ whole, frac: rollingOver ? f : 0 });
    place *= b;
  }
  return out;
}

/** Drum rotation about its axis (radians, negative = next character rolls up from below). */
export function drumAngle(pos, base) {
  const step = Number(pos.whole % BigInt(base)) + pos.frac;
  return -step * (2 * Math.PI / base);
}

/**
 * Rotation of the pinion that drives a drum at position `pos`
 * (opposite sense, k teeth per character step, s teeth per pinion turn).
 */
export function pinionAngle(pos, base) {
  const { k, s } = gearDesign(base);
  const steps = Number(pos.whole % BigInt(s)) + pos.frac;
  return steps * k * (2 * Math.PI / s);
}

/* ------------------------------------------------------------------------ */
/* Involute gear geometry                                                    */
/* ------------------------------------------------------------------------ */

const inv = (a) => Math.tan(a) - a;

/**
 * Half the angular thickness of an involute tooth at radius r.
 * Standard spur gear: pressure angle 20°, tooth thickness πm/2 on the pitch
 * circle. Below the base circle the flank is radial.
 */
export function halfToothAngle(N, m, r, pressureAngle = (20 * Math.PI) / 180) {
  const rp = (m * N) / 2;
  const rb = rp * Math.cos(pressureAngle);
  const rr = Math.max(r, rb);
  const ar = Math.acos(rb / rr);
  return Math.PI / (2 * N) + inv(pressureAngle) - inv(ar);
}

/**
 * Outline of an involute spur gear as polar points [angle, radius], counter-
 * clockwise. Tooth j is centred at `phase + j × 2π/N`. If `only` is given,
 * only those tooth indices are cut; elsewhere the outline follows the root
 * circle (used for the carry segment's plain locking disc).
 */
export function gearOutline(N, m, { phase = 0, only = null, flankSteps = 6, rootSteps = 4 } = {}) {
  const rp = (m * N) / 2;
  const ra = rp + m; // addendum = 1 m
  const rf = rp - 1.25 * m; // dedendum = 1.25 m
  const rb = rp * Math.cos((20 * Math.PI) / 180);
  const pitch = (2 * Math.PI) / N;
  const cut = only ? new Set(only.map((n) => ((n % N) + N) % N)) : null;

  // Radii sampled along a flank, root → tip.
  const radii = [rf];
  const r0 = Math.max(rf, rb);
  if (r0 > rf) radii.push(r0);
  for (let i = 1; i <= flankSteps; i++) radii.push(r0 + ((ra - r0) * i) / flankSteps);
  const h = radii.map((r) => Math.max(0, halfToothAngle(N, m, r)));

  const pts = [];
  for (let j = 0; j < N; j++) {
    const c = phase + j * pitch;
    const gapStart = c - pitch / 2;
    if (cut && !cut.has(j)) {
      for (let i = 0; i < rootSteps * 2; i++) pts.push([gapStart + (pitch * i) / (rootSteps * 2), rf]);
      continue;
    }
    // root arc from the middle of the previous gap to the left flank
    const left = c - h[0];
    for (let i = 0; i < rootSteps; i++) pts.push([gapStart + ((left - gapStart) * i) / rootSteps, rf]);
    for (let i = 0; i < radii.length; i++) pts.push([c - h[i], radii[i]]); // left flank up
    for (let i = radii.length - 1; i >= 0; i--) pts.push([c + h[i], radii[i]]); // right flank down
    const right = c + h[0];
    const gapEnd = c + pitch / 2;
    for (let i = 1; i < rootSteps; i++) pts.push([right + ((gapEnd - right) * i) / rootSteps, rf]);
  }
  return { pts, rp, ra, rf, rb };
}

/* ------------------------------------------------------------------------ */
/* Human-readable numbers                                                    */
/* ------------------------------------------------------------------------ */

const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
const sup = (n) => String(n).split('').map((c) => SUP[c]).join('');

/** 1234567 → "1,234,567"; very large → "1.23 × 10¹⁵". Accepts BigInt or Number. */
export function formatCount(v) {
  const s = v.toString();
  if (s.length <= 12) return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${s[0]}.${s.slice(1, 3)} × 10${sup(s.length - 1)}`;
}

/** Attempts per second → "4 /s", "1.2 k/s", "3.2 M/s" … */
export function formatRate(r) {
  const units = [[1e9, 'G'], [1e6, 'M'], [1e3, 'k']];
  for (const [v, u] of units) if (r >= v) return `${(r / v).toPrecision(2).replace(/\.0$/, '')} ${u}/s`;
  return `${r < 10 ? r.toPrecision(2).replace(/\.0$/, '') : Math.round(r)} /s`;
}

const AGE_OF_UNIVERSE_YEARS = 1.38e10;

/** Seconds → "instant", "42 s", "3 h 05 min", "12 days", "4.1 × 10⁶ years" … */
export function formatDuration(seconds) {
  if (!isFinite(seconds)) return '∞';
  if (seconds < 1) return 'under a second';
  if (seconds < 60) return `${Math.round(seconds)} s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ${String(Math.round(seconds % 60)).padStart(2, '0')} s`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} h ${String(Math.round((seconds % 3600) / 60)).padStart(2, '0')} min`;
  const days = seconds / 86400;
  if (days < 365) return `${Math.round(days)} days`;
  const years = days / 365.25;
  if (years < 1000) return `${Math.round(years)} years`;
  if (years < 1e6) return `${Math.round(years / 1000)} thousand years`;
  const exp = Math.floor(Math.log10(years));
  const txt = `${(years / 10 ** exp).toFixed(1)} × 10${sup(exp)} years`;
  return years > AGE_OF_UNIVERSE_YEARS ? `${txt} (${(years / AGE_OF_UNIVERSE_YEARS).toPrecision(2)}× the age of the universe)` : txt;
}
