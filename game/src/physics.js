// physics.js — how a kart moves. Velocity is a vector separate from the
// nose direction, and grip pulls the two together; drifting loosens that
// grip so the kart slides, charges a boost while it slides, and pays the
// boost out on release. Off the road the grass and gravel take their tax.

import { KART } from './config.js';
import { nearestOnTrack, surfaceAt } from './track.js';

export function makeKart(racer, slot) {
  return {
    racer, x: slot.x, y: slot.y, angle: slot.angle,
    vx: 0, vy: 0, steerVis: 0, wheelSpin: 0,
    trackIndex: slot.index, progress: 0, lap: 1, place: 8,
    surface: 'road', offroad: false,
    drifting: false, driftDir: 0, driftCharge: 0, driftTier: 0,
    boostTime: 0, boostPower: 0, spinTime: 0, spinDir: 1,
    shieldTime: 0, item: null, roulette: 0, itemCharges: 0,
    stars: 0, finished: false, finishTime: 0, lapStart: 0, lapsCounted: 0,
    lapTimes: [], aiOffset: 0, aiTimer: 0, aiItemTimer: 0, hitFlash: 0,
    smokeAcc: 0, sparkAcc: 0,
  };
}

export function speedOf(kart) {
  return Math.hypot(kart.vx, kart.vy);
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// One fixed step. `input` is { throttle, brake, steer, drift } with steer
// in [-1, 1]; events worth a sound or a banner are pushed into `events`.
export function stepKart(kart, input, track, dt, events) {
  const near = nearestOnTrack(track, kart.x, kart.y, kart.trackIndex);
  // Progress unwraps the sample index so laps and places are one number.
  const n = track.samples.length;
  let delta = near.index - kart.trackIndex;
  if (delta > n / 2) delta -= n;
  if (delta < -n / 2) delta += n;
  kart.progress += delta;
  kart.trackIndex = near.index;
  kart.surface = surfaceAt(track, kart.x, kart.y, near.dist);
  kart.offroad = kart.surface === 'offroad';

  if (kart.spinTime > 0) {
    kart.spinTime -= dt;
    kart.angle += kart.spinDir * 11 * dt;
    kart.vx *= Math.max(0, 1 - 3.2 * dt);
    kart.vy *= Math.max(0, 1 - 3.2 * dt);
    kart.x += kart.vx * dt;
    kart.y += kart.vy * dt;
    return;
  }

  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  const forward = kart.vx * fx + kart.vy * fy;
  const speed = speedOf(kart);

  // Drift begins with a hop of intent: steering hard at speed, button held.
  const wantDrift = input.drift && Math.abs(input.steer) > 0.25 && forward > 190;
  if (wantDrift && !kart.drifting) {
    kart.drifting = true;
    kart.driftDir = Math.sign(input.steer);
    kart.driftCharge = 0;
    kart.driftTier = 0;
    events.push({ type: 'drift-start', kart });
  }
  if (kart.drifting) {
    if (!input.drift || forward < 120) {
      // Release: the charge becomes the boost. Blue sparks pay a little,
      // gold sparks pay a lot; a dab of drift pays nothing.
      if (kart.driftTier >= 2) startBoost(kart, 1.5, 1);
      else if (kart.driftTier >= 1) startBoost(kart, 0.85, 0.75);
      if (kart.driftTier >= 1) events.push({ type: 'drift-boost', kart, tier: kart.driftTier });
      kart.drifting = false;
      kart.driftCharge = 0;
      kart.driftTier = 0;
    } else {
      kart.driftCharge += dt * (0.75 + Math.abs(input.steer) * 0.55);
      const tier = kart.driftCharge > 1.0 ? 2 : kart.driftCharge > 0.45 ? 1 : 0;
      if (tier > kart.driftTier) {
        kart.driftTier = tier;
        events.push({ type: 'drift-tier', kart, tier });
      }
    }
  }

  // Steering bites hardest at middling speed and eases off flat out.
  const speedFactor = Math.min(1, Math.abs(forward) / 240) * (1 - Math.min(0.35, Math.abs(forward) / 2600));
  let steer = input.steer;
  // While drifting the slide direction holds the turn; the stick only
  // trims how tight it is, which is what makes a drift feel committed.
  if (kart.drifting) steer = kart.driftDir * 0.5 + input.steer * 0.8;
  const rate = KART.steerRate * (kart.drifting ? KART.driftSteerBonus : 1);
  kart.angle += steer * rate * speedFactor * dt * (forward < -10 ? -1 : 1);
  kart.steerVis += ((input.steer * 0.5) - kart.steerVis) * Math.min(1, dt * 14);

  // Engine, brake and reverse, capped by surface and boost.
  let cap = KART.topSpeed * (kart.racer.skill || 1);
  if (kart.surface === 'offroad') cap = Math.min(cap, KART.offroadSpeed);
  if (kart.surface === 'dirt') cap = Math.min(cap, KART.dirtSpeed + 130);
  if (kart.boostTime > 0) {
    kart.boostTime -= dt;
    cap = Math.max(cap, KART.boostSpeed * (0.85 + kart.boostPower * 0.2));
    kart.vx += fx * 900 * dt;
    kart.vy += fy * 900 * dt;
  }
  if (input.throttle) {
    const room = Math.max(0, 1 - forward / (cap * 1.12));
    kart.vx += fx * KART.accel * room * dt;
    kart.vy += fy * KART.accel * room * dt;
  }
  if (input.brake) {
    if (forward > 40) {
      kart.vx -= fx * KART.brake * dt;
      kart.vy -= fy * KART.brake * dt;
    } else if (forward > -KART.reverseMax) {
      kart.vx -= fx * KART.accel * 0.55 * dt;
      kart.vy -= fy * KART.accel * 0.55 * dt;
    }
  }

  // Grip: kill the sideways part of velocity, gently while drifting.
  const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
  const fwd = kart.vx * nfx + kart.vy * nfy;
  const latX = kart.vx - nfx * fwd, latY = kart.vy - nfy * fwd;
  const grip = kart.drifting ? KART.driftGrip : KART.grip;
  const keep = Math.exp(-grip * dt);
  kart.vx = nfx * fwd + latX * keep;
  kart.vy = nfy * fwd + latY * keep;

  // Drag and the surface cap, applied as a soft ceiling.
  const dragK = Math.exp(-KART.drag * dt * (input.throttle ? 0.35 : 1));
  kart.vx *= dragK;
  kart.vy *= dragK;
  const sp = speedOf(kart);
  const hardCap = kart.boostTime > 0 ? cap : Math.max(cap, sp - 520 * dt);
  if (sp > hardCap && sp > 0) {
    kart.vx *= hardCap / sp;
    kart.vy *= hardCap / sp;
  }

  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.wheelSpin += (fwd / 13) * dt;
  if (kart.shieldTime > 0) kart.shieldTime -= dt;
  if (kart.hitFlash > 0) kart.hitFlash -= dt;
  void speed;
}

export function startBoost(kart, seconds, power = 1) {
  kart.boostTime = Math.max(kart.boostTime, seconds);
  kart.boostPower = Math.max(kart.boostPower, power);
}

// A hit spins a kart exactly once — unless the bubble takes it instead.
export function hitKart(kart, events, cause) {
  if (kart.finished || kart.spinTime > 0) return false;
  if (kart.shieldTime > 0) {
    kart.shieldTime = 0;
    events.push({ type: 'shield-pop', kart, cause });
    return false;
  }
  kart.spinTime = KART.spinTime;
  kart.spinDir = kart.x + kart.y > 0 ? 1 : -1;
  kart.drifting = false;
  kart.driftCharge = 0;
  kart.driftTier = 0;
  kart.boostTime = 0;
  kart.hitFlash = 0.4;
  events.push({ type: 'spin', kart, cause });
  return true;
}

// Karts are solid: overlapping pairs shove apart and trade a little speed,
// so the grid start is a proper elbows-out scramble, not a ghost parade.
export function collideKarts(karts) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = KART.radius * 2 - 4;
      if (d === 0 || d >= min) continue;
      const push = (min - d) / 2;
      const ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push;
      b.x += ux * push; b.y += uy * push;
      const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
      if (rel < 0) {
        const impulse = -rel * 0.42;
        a.vx -= ux * impulse; a.vy -= uy * impulse;
        b.vx += ux * impulse; b.vy += uy * impulse;
      }
    }
  }
}

export { wrapAngle };
