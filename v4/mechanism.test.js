// Run with: cd v4 && node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHARSETS, gearDesign, carryTeeth, targetIndex, candidate, drumPositions,
  drumAngle, pinionAngle, halfToothAngle, gearOutline, formatCount, formatDuration,
} from './mechanism.js';

const TAU = 2 * Math.PI;
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);
/** Angles equal modulo 2π. */
const sameAngle = (a, b, eps = 1e-9) => near(((a - b) % TAU + TAU + Math.PI) % TAU - Math.PI, 0, eps);

test('enumeration order matches v3 (first character changes fastest)', () => {
  const abc = CHARSETS.demo.chars;
  assert.equal(candidate(0n, abc, 3), 'AAA');
  assert.equal(candidate(1n, abc, 3), 'BAA');
  assert.equal(candidate(3n, abc, 3), 'ABA');
  assert.equal(candidate(26n, abc, 3), 'CCC');
  assert.equal(targetIndex('ABC', abc), 21n);
  for (let n = 0n; n < 27n; n++) assert.equal(targetIndex(candidate(n, abc, 3), abc), n);
});

test('at whole attempts, the characters under the window spell the candidate', () => {
  const chars = CHARSETS.numeric.chars;
  for (const N of [0n, 9n, 10n, 999n, 1000n, 4071n]) {
    const pos = drumPositions(N, 0, 10, 4);
    const read = pos.map((p) => chars[Number(p.whole % 10n)]).join('');
    assert.equal(read, candidate(N, chars, 4));
  }
});

test('only drums whose lower neighbours all roll over move during a step', () => {
  // 999 → 1000 in base 10: drums 0–3 move, drum 4 stays
  const pos = drumPositions(999n, 0.25, 10, 5);
  assert.deepEqual(pos.map((p) => p.frac), [0.25, 0.25, 0.25, 0.25, 0]);
  // 1234 → 1235: only drum 0 moves
  assert.deepEqual(drumPositions(1234n, 0.5, 10, 4).map((p) => p.frac), [0.5, 0, 0, 0]);
});

test('motion is continuous: N + f → N + 1 as f → 1, for every drum', () => {
  for (const base of [3, 10, 26]) {
    for (const N of [0n, BigInt(base - 1), BigInt(base * base - 1), 12345n]) {
      const a = drumPositions(N, 1 - 1e-12, base, 4);
      const b = drumPositions(N + 1n, 0, base, 4);
      a.forEach((p, i) => sameAngle(drumAngle(p, base), drumAngle(b[i], base), 1e-9));
    }
  }
});

test('one full turn of drum i advances drum i+1 by exactly one character', () => {
  const base = 26;
  const before = drumPositions(0n, 0, base, 3);
  const after = drumPositions(BigInt(base), 0, base, 3);
  sameAngle(drumAngle(after[0], base), drumAngle(before[0], base)); // drum 0 back where it started
  near(drumAngle(before[1], base) - drumAngle(after[1], base), TAU / base); // drum 1 one step on
  near(drumAngle(after[2], base), 0); // drum 2 untouched
});

test('gearing is consistent: pinion and drum move the same number of teeth', () => {
  for (const base of [3, 10, 26, 36]) {
    const { k, T, s } = gearDesign(base);
    assert.equal(T, base * k);
    // drum turns one character = k teeth of its T-tooth gear …
    const d0 = drumPositions(0n, 0, base, 2)[1];
    const d1 = drumPositions(BigInt(base), 0, base, 2)[1];
    const drumTeeth = ((drumAngle(d0, base) - drumAngle(d1, base)) / TAU) * T;
    // … and the pinion meshing it turns the same number of its s teeth, other way round
    const pinTeeth = ((pinionAngle(d1, base) - pinionAngle(d0, base)) / TAU) * s;
    near(drumTeeth, k);
    near(pinTeeth, k);
  }
});

test('carry teeth sit on the main-gear grid and pass the pinion during the roll-over', () => {
  for (const base of [3, 10, 36]) {
    const { k, T } = gearDesign(base);
    const teeth = carryTeeth(base);
    assert.equal(teeth.length, k - 1);
    teeth.forEach((n, j) => {
      // drum at (base − 1) + f, tooth n is at the contact point (angle 0) when f = (j+1)/k
      const f = (j + 1) / k;
      const angle = drumAngle({ whole: BigInt(base - 1), frac: f }, base);
      sameAngle(n * (TAU / T) + angle, 0, 1e-9);
    });
  }
});

test('involute teeth are πm/2 thick on the pitch circle and do not come to a point', () => {
  for (const N of [8, 18, 20, 52, 72]) {
    const m = 0.1;
    const rp = (m * N) / 2;
    near(2 * halfToothAngle(N, m, rp) * rp, (Math.PI * m) / 2, 1e-12);
    assert.ok(halfToothAngle(N, m, rp + m) > 0, `N=${N} tooth tip pointed`);
  }
  const { pts, ra, rf } = gearOutline(20, 0.1);
  for (const [, r] of pts) assert.ok(r >= rf - 1e-12 && r <= ra + 1e-12);
});

test('formatting helpers', () => {
  assert.equal(formatCount(1234567n), '1,234,567');
  assert.equal(formatCount(36n ** 10n), '3.65 × 10¹⁵');
  assert.equal(formatDuration(42), '42 s');
  assert.equal(formatDuration(3 * 3600 + 5 * 60), '3 h 05 min');
  assert.match(formatDuration(1e20), /age of the universe/);
});

/* ---- Physical meshing check: 2D outlines in the plane of the gears ---- */
import { CONTACT_ANGLE, pinionPhase } from './mechanism.js';

/** Outline (gear frame, polar) → world plane points, rotated by `rot` about `centre`. */
function place(outline, rot, centre = [0, 0]) {
  return outline.pts.map(([a, r]) => [centre[0] - r * Math.sin(a + rot), centre[1] + r * Math.cos(a + rot)]);
}
function inside([x, y], poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
const segDist = (p, a, b) => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};
/** Deepest penetration of any vertex of A into B (0 if none). */
function penetration(A, B) {
  let worst = 0;
  for (const p of A) {
    if (!inside(p, B)) continue;
    let d = Infinity;
    for (let i = 0; i < B.length; i++) d = Math.min(d, segDist(p, B[i], B[(i + 1) % B.length]));
    worst = Math.max(worst, d);
  }
  return worst;
}
function gap(A, B) {
  let d = Infinity;
  for (const p of A) for (let i = 0; i < B.length; i += 1) d = Math.min(d, Math.hypot(p[0] - B[i][0], p[1] - B[i][1]));
  return d;
}

test('teeth never pass through each other, and carry teeth really drive the pinion', () => {
  for (const base of [3, 10, 26, 36]) {
    const { T, s } = gearDesign(base);
    const m = 1; // geometry scales with the module, so check at m = 1
    const rp = (m * s) / 2;
    const D = (m * T) / 2 + rp;
    const pc = [-D * Math.sin(CONTACT_ANGLE), D * Math.cos(CONTACT_ANGLE)];
    const fine = { flankSteps: 12, rootSteps: 6 };
    const main = gearOutline(T, m, { phase: CONTACT_ANGLE, ...fine });
    const carry = gearOutline(T, m, { phase: CONTACT_ANGLE, only: carryTeeth(base), ...fine });
    const pin = gearOutline(s, m, { phase: pinionPhase(s), ...fine });
    const tol = 0.03 * m; // polyline discretisation

    let minCarryGap = Infinity;
    // drum i rolls over (b−1 → 0) while drum i+1 steps 4 → 5, sampled across the step
    for (let q = 0; q <= 40; q++) {
      const f = q / 40;
      const lower = { whole: BigInt(base - 1), frac: f };
      const upper = { whole: 4n, frac: f };
      const P = place(pin, pinionAngle(upper, base), pc);
      const C = place(carry, drumAngle(lower, base));
      const G = place(main, drumAngle(upper, base));
      assert.ok(penetration(P, G) < tol && penetration(G, P) < tol, `b=${base} f=${f}: pinion vs main gear`);
      assert.ok(penetration(P, C) < tol && penetration(C, P) < tol, `b=${base} f=${f}: pinion vs carry teeth`);
      if (f > 0.2 && f < 0.8) minCarryGap = Math.min(minCarryGap, gap(P, C));
    }
    assert.ok(minCarryGap < 0.1 * m, `b=${base}: carry teeth never reach the pinion (gap ${minCarryGap})`);

    // between carries the pinion is parked: the carry disc's plain rim must clear it
    for (let c = 0; c < base - 1; c++) {
      for (const f of [0, 0.5]) {
        const C = place(carry, drumAngle({ whole: BigInt(c), frac: f }, base));
        const P = place(pin, pinionAngle({ whole: 4n, frac: 0 }, base), pc);
        assert.ok(penetration(P, C) < tol && penetration(C, P) < tol, `b=${base} char ${c}: parked pinion hit`);
      }
    }
  }
});
