// items.js — crates, the roulette, and what each item does when fired.
// Picking up a crate starts a short roulette in the HUD; the item it lands
// on is weighted by position, so the leader draws defence and the tail
// draws the comeback tools. Rockets home, ink waits, bubbles forgive.

import { ITEMS } from './config.js';
import { startBoost, hitKart, speedOf } from './physics.js';

export function rollItem(place, rng) {
  // place 1..8. Weights slide from defensive at the front to fireworks
  // at the back — the comeback engine of the whole game.
  const back = (place - 1) / 7;
  const weights = [
    ['ink', 30 - back * 14],
    ['bubble', 26 - back * 10],
    ['lantern', 26 + back * 16],
    ['rocket', 8 + back * 34],
    ['triple', 2 + back * 16],
  ];
  let total = 0;
  for (const [, w] of weights) total += w;
  let pick = rng() * total;
  for (const [id, w] of weights) {
    pick -= w;
    if (pick <= 0) return id;
  }
  return 'lantern';
}

// Crates, stars and boost pads are checked against every kart each step.
export function collectPickups(race, dt, events, rng) {
  const { track } = race;
  for (const box of track.boxes) {
    if (box.taken > 0) { box.taken -= dt; continue; }
    for (const kart of race.karts) {
      if (kart.item || kart.roulette > 0 || kart.finished) continue;
      if (Math.hypot(kart.x - box.x, kart.y - box.y) < 40) {
        box.taken = 6;
        kart.roulette = 0.95;
        kart.rouletteItem = rollItem(kart.place, rng);
        events.push({ type: 'crate', kart });
        break;
      }
    }
  }
  for (const star of track.stars) {
    if (star.taken > 0) { star.taken -= dt; continue; }
    for (const kart of race.karts) {
      if (Math.hypot(kart.x - star.x, kart.y - star.y) < 34) {
        star.taken = 9;
        kart.stars += 1;
        // Every star is a nudge; every fifth is a proper shove.
        startBoost(kart, kart.stars % 5 === 0 ? 0.7 : 0.22, 0.55);
        events.push({ type: 'star', kart, count: kart.stars });
        break;
      }
    }
  }
  for (const pad of track.pads) {
    for (const kart of race.karts) {
      if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 62 && speedOf(kart) > 120) {
        if (kart.boostTime < 0.4) {
          startBoost(kart, 1.05, 0.9);
          events.push({ type: 'pad', kart });
        }
      }
    }
  }
  // The roulette settles into a held item.
  for (const kart of race.karts) {
    if (kart.roulette > 0) {
      kart.roulette -= dt;
      if (kart.roulette <= 0) {
        kart.item = kart.rouletteItem;
        kart.itemCharges = kart.item === 'triple' ? 3 : 1;
        events.push({ type: 'item-ready', kart, item: kart.item });
      }
    }
  }
}

// Fire the held item. Returns true when something actually happened, so
// the caller can play the right sound and flash the HUD slot.
export function useItem(kart, race, events) {
  if (!kart.item || kart.roulette > 0 || kart.spinTime > 0) return false;
  const item = kart.item;
  if (item === 'lantern' || item === 'triple') {
    startBoost(kart, 1.7, 1);
    events.push({ type: 'boost-item', kart, item });
    kart.itemCharges -= 1;
    if (kart.itemCharges <= 0) kart.item = null;
    return true;
  }
  if (item === 'bubble') {
    kart.shieldTime = 9;
    events.push({ type: 'shield-up', kart });
    kart.item = null;
    return true;
  }
  if (item === 'ink') {
    const behind = 46;
    race.ink.push({
      x: kart.x - Math.cos(kart.angle) * behind,
      y: kart.y - Math.sin(kart.angle) * behind,
      owner: kart, age: 0, life: 22, r: 30,
    });
    events.push({ type: 'ink-drop', kart });
    kart.item = null;
    return true;
  }
  if (item === 'rocket') {
    // Target the nearest kart ahead on progress; with nobody ahead the
    // rocket still flies straight and might find a backmarker.
    let target = null, best = Infinity;
    for (const other of race.karts) {
      if (other === kart || other.finished) continue;
      const gap = other.progress - kart.progress;
      if (gap > 2 && gap < best) { best = gap; target = other; }
    }
    race.rockets.push({
      x: kart.x + Math.cos(kart.angle) * 40,
      y: kart.y + Math.sin(kart.angle) * 40,
      angle: kart.angle, speed: 640, owner: kart, target, age: 0,
    });
    events.push({ type: 'rocket-fire', kart, target });
    kart.item = null;
    return true;
  }
  return false;
}

// Rockets steer toward their target and burst on contact; ink waits for
// whoever is careless next, owner included after a grace moment.
export function stepHazards(race, dt, events) {
  for (let i = race.rockets.length - 1; i >= 0; i--) {
    const r = race.rockets[i];
    r.age += dt;
    r.speed = Math.min(920, r.speed + 700 * dt);
    if (r.target && !r.target.finished) {
      const wanted = Math.atan2(r.target.y - r.y, r.target.x - r.x);
      let err = wanted - r.angle;
      while (err > Math.PI) err -= Math.PI * 2;
      while (err < -Math.PI) err += Math.PI * 2;
      r.angle += Math.max(-2.6 * dt, Math.min(2.6 * dt, err * 5 * dt));
    }
    r.x += Math.cos(r.angle) * r.speed * dt;
    r.y += Math.sin(r.angle) * r.speed * dt;
    let burst = r.age > 6;
    for (const kart of race.karts) {
      if (kart === r.owner && r.age < 0.5) continue;
      if (Math.hypot(kart.x - r.x, kart.y - r.y) < 40) {
        hitKart(kart, events, 'rocket');
        events.push({ type: 'rocket-hit', kart, x: r.x, y: r.y });
        burst = true;
        break;
      }
    }
    if (burst) race.rockets.splice(i, 1);
  }
  for (let i = race.ink.length - 1; i >= 0; i--) {
    const blot = race.ink[i];
    blot.age += dt;
    if (blot.age > blot.life) { race.ink.splice(i, 1); continue; }
    for (const kart of race.karts) {
      if (kart === blot.owner && blot.age < 1.6) continue;
      if (Math.hypot(kart.x - blot.x, kart.y - blot.y) < blot.r + 14) {
        if (hitKart(kart, events, 'ink')) {
          events.push({ type: 'ink-hit', kart, x: blot.x, y: blot.y });
        }
        race.ink.splice(i, 1);
        break;
      }
    }
  }
}

export function itemLabel(id) {
  return id ? ITEMS[id] : null;
}
