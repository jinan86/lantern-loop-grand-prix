// track.js — circuit geometry. A closed Catmull-Rom spline through the
// control points becomes ~720 sampled centreline points; everything else
// (progress, off-road tests, the minimap, item rows, scenery) is measured
// against those samples, so the road the physics sees is the road drawn.

import { TRACK_WIDTH, WORLD } from './config.js';

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack(def, seed = 7) {
  const pts = def.points;
  const per = 56;
  const samples = [];
  for (let i = 0; i < pts.length; i++) {
    const p0 = pts[(i - 1 + pts.length) % pts.length];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length];
    const p3 = pts[(i + 2) % pts.length];
    for (let j = 0; j < per; j++) {
      const [x, y] = catmull(p0, p1, p2, p3, j / per);
      samples.push({ x, y, angle: 0, curve: 0, s: 0 });
    }
  }
  const n = samples.length;
  let length = 0;
  for (let i = 0; i < n; i++) {
    const a = samples[i], b = samples[(i + 1) % n];
    a.s = length;
    length += Math.hypot(b.x - a.x, b.y - a.y);
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
  }
  for (let i = 0; i < n; i++) {
    const prev = samples[(i - 6 + n) % n].angle;
    const next = samples[(i + 6) % n].angle;
    let d = next - prev;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    samples[i].curve = d;
  }

  const at = (frac) => samples[Math.floor(((frac % 1) + 1) % 1 * n) % n];
  const shortcut = { a: at(def.shortcut.from), b: at(def.shortcut.to) };

  // Item crates: a row of four across the road at each marked fraction.
  const boxes = [];
  for (const frac of def.boxes) {
    const c = at(frac);
    const nx = Math.cos(c.angle + Math.PI / 2), ny = Math.sin(c.angle + Math.PI / 2);
    for (const off of [-66, -22, 22, 66]) {
      boxes.push({ x: c.x + nx * off, y: c.y + ny * off, taken: 0, phase: boxes.length * 0.7 });
    }
  }
  // Boost pads: chevron strips the brave line up for.
  const pads = def.pads.map((frac) => {
    const c = at(frac);
    return { x: c.x, y: c.y, angle: c.angle };
  });
  // Paper stars strung along the racing line; each one is a tiny shove.
  const stars = [];
  for (let i = 0; i < 42; i++) {
    const c = at(i / 42 + 0.012);
    const off = Math.sin(i * 2.3) * 52;
    stars.push({
      x: c.x + Math.cos(c.angle + Math.PI / 2) * off,
      y: c.y + Math.sin(c.angle + Math.PI / 2) * off,
      taken: 0, phase: i * 0.45,
    });
  }

  const decor = scatterDecor(def, samples, shortcut, seed);
  return { def, samples, length, boxes, pads, stars, shortcut, decor, at };
}

// Scenery is scattered once, deterministically, and kept clear of the road:
// lantern poles hug the kerbs, stalls and trees fill the infield and the
// far side, so the circuit feels like a place rather than a diagram.
function scatterDecor(def, samples, shortcut, seed) {
  const rng = makeRng(seed * 977 + def.points.length);
  const clearOfRoad = (x, y, margin) => {
    for (let i = 0; i < samples.length; i += 4) {
      const s = samples[i];
      if ((s.x - x) ** 2 + (s.y - y) ** 2 < margin * margin) return false;
    }
    return distToSegment(x, y, shortcut.a, shortcut.b) > margin * 0.8;
  };
  const items = [];
  // Lantern poles just outside the kerbs, alternating sides.
  for (let i = 0; i < samples.length; i += 26) {
    const s = samples[i];
    const side = (i / 26) % 2 === 0 ? 1 : -1;
    const d = TRACK_WIDTH / 2 + 34;
    items.push({
      kind: 'lantern',
      x: s.x + Math.cos(s.angle + Math.PI / 2) * d * side,
      y: s.y + Math.sin(s.angle + Math.PI / 2) * d * side,
      hue: rng(),
    });
  }
  const kinds = ['tree', 'tree', 'tree', 'stall', 'house', 'crate', 'tree', 'stall'];
  let guard = 0;
  while (items.length < 240 && guard++ < 4000) {
    const x = 60 + rng() * (WORLD.w - 120);
    const y = 60 + rng() * (WORLD.h - 120);
    if (!clearOfRoad(x, y, TRACK_WIDTH / 2 + 86)) continue;
    items.push({ kind: kinds[Math.floor(rng() * kinds.length)], x, y, r: 0.55 + rng() * 0.55, hue: rng(), rot: rng() * Math.PI });
  }
  // Bunting strings across the start straight and the shortcut mouth.
  const buntings = [0.0, 0.5].map((frac) => {
    const s = samples[Math.floor(frac * samples.length) % samples.length];
    const nx = Math.cos(s.angle + Math.PI / 2), ny = Math.sin(s.angle + Math.PI / 2);
    const d = TRACK_WIDTH / 2 + 26;
    return { x1: s.x - nx * d, y1: s.y - ny * d, x2: s.x + nx * d, y2: s.y + ny * d };
  });
  return { items, buntings };
}

export function distToSegment(x, y, a, b) {
  const vx = b.x - a.x, vy = b.y - a.y;
  const wx = x - a.x, wy = y - a.y;
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / (vx * vx + vy * vy || 1)));
  return Math.hypot(x - (a.x + vx * t), y - (a.y + vy * t));
}

// Nearest centreline sample near a kart's last known index. Searching a
// window (not the whole loop) keeps progress honest where the track folds
// back near itself — a kart can never "teleport" a sector by proximity.
export function nearestOnTrack(track, x, y, hint) {
  const n = track.samples.length;
  let best = hint, bestD = Infinity;
  for (let k = -70; k <= 90; k++) {
    const i = ((hint + k) % n + n) % n;
    const s = track.samples[i];
    const d = (s.x - x) ** 2 + (s.y - y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD), sample: track.samples[best] };
}

export function surfaceAt(track, x, y, nearDist) {
  if (nearDist <= TRACK_WIDTH / 2) return 'road';
  if (distToSegment(x, y, track.shortcut.a, track.shortcut.b) <= 78) return 'dirt';
  return 'offroad';
}

// A point on the racing line `ahead` samples past an index, swung to one
// side — what rival drivers aim at, and where the camera looks.
export function racingPoint(track, index, ahead, lateral) {
  const n = track.samples.length;
  const s = track.samples[((index + ahead) % n + n) % n];
  return {
    x: s.x + Math.cos(s.angle + Math.PI / 2) * lateral,
    y: s.y + Math.sin(s.angle + Math.PI / 2) * lateral,
    angle: s.angle, curve: s.curve,
  };
}

// The start grid: two columns behind the line, pole on the inside.
export function gridSlot(track, place) {
  const n = track.samples.length;
  const row = Math.floor(place / 2);
  const col = place % 2 === 0 ? -46 : 46;
  const idx = ((n - 14 - row * 11) % n + n) % n;
  const s = track.samples[idx];
  return {
    x: s.x + Math.cos(s.angle + Math.PI / 2) * col,
    y: s.y + Math.sin(s.angle + Math.PI / 2) * col,
    angle: s.angle, index: idx,
  };
}
