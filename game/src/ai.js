// ai.js — the seven rivals. Each one aims at a point on the racing line a
// little way ahead, brakes for the curve it can see coming, drifts the
// long corners, dodges ink, takes the shortcut now and then, and uses its
// items with intent. A gentle rubber band keeps the pack honest: runaway
// leaders ease off a touch, stragglers find a little more engine.

import { racingPoint } from './track.js';
import { speedOf, wrapAngle } from './physics.js';

export function rivalInput(kart, track, race, dt, rng) {
  const speed = speedOf(kart);
  kart.aiTimer -= dt;
  if (kart.aiTimer <= 0) {
    kart.aiTimer = 0.7 + rng() * 1.4;
    // A fresh lateral preference: some rivals hug the inside, some swing
    // wide, and the choice changes often enough to feel alive.
    kart.aiOffset = (rng() * 2 - 1) * 58;
    kart.aiShortcut = rng() < 0.3;
  }

  // Aim further ahead the faster we go; pull the aim point toward the
  // inside of the coming curve, the way a racing line actually runs.
  const ahead = Math.round(16 + speed / 26);
  const probe = racingPoint(track, kart.trackIndex, ahead + 26, 0);
  const inside = -Math.sign(probe.curve) * Math.min(52, Math.abs(probe.curve) * 130);
  let target = racingPoint(track, kart.trackIndex, ahead, kart.aiOffset * 0.5 + inside);

  // The dirt cut: if this rival fancies it and the mouth is near, aim
  // through the shortcut instead of around the loop.
  const frac = kart.trackIndex / track.samples.length;
  const cutFrom = track.def.shortcut.from;
  if (kart.aiShortcut && Math.abs(frac - cutFrom) < 0.035) {
    target = { x: track.shortcut.b.x, y: track.shortcut.b.y, curve: 0 };
  }

  // Dodge ink blots and slower karts directly ahead.
  for (const blot of race.ink) {
    const dx = blot.x - kart.x, dy = blot.y - kart.y;
    const d = Math.hypot(dx, dy);
    if (d < 150) {
      const side = Math.sign(Math.cos(kart.angle) * dy - Math.sin(kart.angle) * dx) || 1;
      target = { x: target.x - Math.sin(kart.angle) * side * -70, y: target.y + Math.cos(kart.angle) * side * -70, curve: target.curve };
    }
  }
  for (const other of race.karts) {
    if (other === kart) continue;
    const dx = other.x - kart.x, dy = other.y - kart.y;
    const aheadDist = dx * Math.cos(kart.angle) + dy * Math.sin(kart.angle);
    const sideDist = -dx * Math.sin(kart.angle) + dy * Math.cos(kart.angle);
    if (aheadDist > 10 && aheadDist < 95 && Math.abs(sideDist) < 34 && speedOf(other) < speed - 30) {
      target = { x: target.x - Math.sin(kart.angle) * Math.sign(sideDist || 1) * -64, y: target.y + Math.cos(kart.angle) * Math.sign(sideDist || 1) * -64, curve: target.curve };
    }
  }

  const wanted = Math.atan2(target.y - kart.y, target.x - kart.x);
  const err = wrapAngle(wanted - kart.angle);
  const steer = Math.max(-1, Math.min(1, err * 2.4));

  // Corner speed from curvature: hairpins demand respect, sweepers don't.
  const curveAhead = Math.abs(probe.curve);
  let targetSpeed = 560 * kart.racer.skill * race.difficulty.ai;
  targetSpeed *= 1 - Math.min(0.52, curveAhead * 0.85);
  // Rubber band, kept subtle: ±6% by distance to the player.
  const gap = (race.player.progress - kart.progress) / track.samples.length;
  targetSpeed *= 1 + Math.max(-0.06, Math.min(0.09, gap * 0.35));
  if (kart.offroad) targetSpeed = Math.min(targetSpeed, 300);

  const throttle = speed < targetSpeed + 24;
  const brake = speed > targetSpeed + 95 && curveAhead > 0.22;
  // Drift the long, fast corners and hold the slide until the road
  // straightens, so the boost actually charges before release.
  const drift = kart.drifting
    ? curveAhead > 0.1 && speed > 260
    : curveAhead > 0.34 && speed > 330 && Math.abs(err) > 0.18;

  // Items: boost on straights, ink when someone is close behind, rocket
  // when there is a target, bubble whenever it is in hand.
  kart.aiItemTimer -= dt;
  let useItem = false;
  if (kart.item && kart.roulette <= 0 && kart.aiItemTimer <= 0) {
    const behind = race.karts.some((o) => o !== kart && kart.progress - o.progress > 0 && kart.progress - o.progress < 26);
    const aheadKart = race.karts.some((o) => o !== kart && o.progress - kart.progress > 4 && o.progress - kart.progress < 150);
    if (kart.item === 'bubble') useItem = kart.shieldTime <= 0;
    else if (kart.item === 'ink') useItem = behind;
    else if (kart.item === 'rocket') useItem = aheadKart;
    else useItem = curveAhead < 0.16;
    if (useItem) kart.aiItemTimer = 1.2 + rng() * 2;
  }

  return { throttle, brake, steer, drift, useItem };
}
