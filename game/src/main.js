// main.js — the race director. It owns the state machine (title,
// countdown, race, pause, results), the fixed-step simulation, the
// camera, particles, lap and place keeping, and the wiring between
// input, physics, items, audio, rendering and the HUD. The ?shot=
// states stage real race moments for screenshots; ?auto=1 lets a rival
// brain drive the player kart, which is how the game play-tests itself.

import { TRACKS, RACERS, DIFFICULTIES, LAPS, ITEMS } from './config.js';
import { buildTrack, gridSlot, makeRng } from './track.js';
import { makeKart, stepKart, collideKarts, speedOf, startBoost } from './physics.js';
import { rivalInput } from './ai.js';
import { collectPickups, useItem, stepHazards } from './items.js';
import { drawWorld, drawScreenEffects } from './render.js';
import { drawTitle, drawRaceHud, ordinal, formatTime } from './hud.js';
import { Input } from './input.js';
import { GameAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const input = new Input(canvas);
const audio = new GameAudio();
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const rng = makeRng(seed * 131 + 17);

const view = { w: 1280, h: 720 };
function resize() {
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  view.w = window.innerWidth;
  view.h = window.innerHeight;
  canvas.width = Math.round(view.w * dpr);
  canvas.height = Math.round(view.h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

const race = {
  phase: 'title',
  trackIndex: 0,
  difficultyIndex: 1,
  difficulty: DIFFICULTIES[1],
  track: null,
  karts: [],
  player: null,
  leader: null,
  rockets: [],
  ink: [],
  particles: [],
  buttons: [],
  mouse: input.mouse,
  time: 0,
  countdown: 0,
  countdownShown: 4,
  banner: null,
  camera: { x: 1300, y: 850, zoom: 0.62 },
  shake: 0,
  finishDelay: 0,
  announcedLap: 1,
};

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function banner(text, sub = '', seconds = 2.4) {
  race.banner = { text, sub, until: performance.now() / 1000 + seconds, duration: seconds };
}

function setupRace(trackIndex, difficultyIndex) {
  race.trackIndex = trackIndex;
  race.difficultyIndex = difficultyIndex;
  race.difficulty = DIFFICULTIES[difficultyIndex];
  race.track = buildTrack(TRACKS[trackIndex], seed);
  race.rockets = [];
  race.ink = [];
  race.particles = [];
  race.time = 0;
  race.banner = null;
  race.finishDelay = 0;
  race.announcedLap = 1;
  const n = race.track.samples.length;
  // Rivals take the front of the grid in skill order; you start eighth
  // and earn every place — the comebacks are the game.
  const order = [...RACERS.slice(1), RACERS[0]];
  race.karts = order.map((racer, i) => {
    const slot = gridSlot(race.track, i);
    const kart = makeKart(racer, slot);
    kart.place = i + 1;
    kart.startOffset = (n - slot.index) % n;
    kart.aiOffset = (rng() * 2 - 1) * 50;
    return kart;
  });
  race.player = race.karts.find((k) => k.racer.player);
  race.leader = race.karts[0];
  const s = race.track.samples[0];
  race.camera = { x: s.x - Math.cos(s.angle) * 130, y: s.y - Math.sin(s.angle) * 130, zoom: 0.95 };
}

function startCountdown() {
  setupRace(race.trackIndex, race.difficultyIndex);
  race.phase = 'countdown';
  race.countdown = 3.4;
  race.countdownShown = 4;
  audio.ensure();
  announce(`Race starting on ${race.track.def.name}. ${LAPS} laps, eight karts.`);
}

function totalProgress(kart) {
  return kart.progress - kart.startOffset;
}

function updatePlaces() {
  const n = race.track.samples.length;
  for (const kart of race.karts) {
    const total = totalProgress(kart);
    kart.lap = Math.max(1, Math.min(LAPS, Math.floor(total / n) + 1));
  }
  const order = [...race.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return totalProgress(b) - totalProgress(a);
  });
  order.forEach((kart, i) => { kart.place = i + 1; });
  race.leader = order[0];
}

function spawnParticles(x, y, count, opts = {}) {
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const sp = (opts.speed || 90) * (0.35 + rng() * 0.9);
    race.particles.push({
      x, y,
      vx: Math.cos(a) * sp + (opts.vx || 0),
      vy: Math.sin(a) * sp + (opts.vy || 0) - (opts.rise || 0),
      life: 0, maxLife: (opts.life || 0.7) * (0.6 + rng() * 0.8),
      size: (opts.size || 5) * (0.6 + rng() * 0.9),
      color: (opts.colors || ['#ffd166'])[Math.floor(rng() * (opts.colors || ['#ffd166']).length)],
      shape: opts.shape || 'dot',
      grow: opts.grow || false,
      rot: rng() * Math.PI,
      vr: (rng() - 0.5) * 9,
      gravity: opts.gravity || 0,
    });
    const p = race.particles[race.particles.length - 1];
    p.life = p.maxLife;
  }
}

function confettiBurst(x, y, count = 130) {
  spawnParticles(x, y, count, {
    colors: ['#ff5a3c', '#ffd166', '#22c55e', '#38bdf8', '#f472b6', '#f8fafc'],
    shape: 'confetti', size: 11, speed: 330, life: 2.4, gravity: 300, rise: 190,
  });
}

function handleEvents(events) {
  for (const e of events) {
    const isPlayer = e.kart === race.player;
    switch (e.type) {
      case 'crate':
        spawnParticles(e.kart.x, e.kart.y - 14, 16, { colors: ['#a78bfa', '#fbbf24', '#fff7e0'], speed: 130, life: 0.6 });
        if (isPlayer) { audio.crate(); announce('Item crate! The roulette is rolling.'); }
        break;
      case 'item-ready':
        if (isPlayer) {
          audio.itemReady();
          banner(ITEMS[e.item].icon + ' ' + ITEMS[e.item].name.toUpperCase(), ITEMS[e.item].blurb, 1.5);
          announce(`You got the ${ITEMS[e.item].name}. Press E to use it.`);
        }
        break;
      case 'star':
        spawnParticles(e.kart.x, e.kart.y - 10, 8, { colors: ['#fde047', '#fff7e0'], speed: 90, life: 0.45, size: 4 });
        if (isPlayer) audio.star(e.count);
        break;
      case 'pad':
        if (isPlayer) audio.pad();
        break;
      case 'boost-item':
        spawnParticles(e.kart.x, e.kart.y, 22, { colors: ['#ffb454', '#ff5a3c', '#fff3c4'], speed: 160, life: 0.6 });
        if (isPlayer) audio.boost();
        break;
      case 'drift-tier':
        if (isPlayer) audio.driftTier(e.tier);
        break;
      case 'drift-boost':
        if (isPlayer) audio.boost();
        break;
      case 'shield-up':
        if (isPlayer) audio.shieldUp();
        break;
      case 'shield-pop':
        spawnParticles(e.kart.x, e.kart.y, 26, { colors: ['#7dd3fc', '#e0f2fe'], speed: 190, life: 0.7 });
        if (isPlayer) { audio.shieldPop(); banner('🫧 BUBBLE POPPED!', 'It took the hit for you', 1.6); }
        break;
      case 'ink-drop':
        if (isPlayer) audio.inkDrop();
        break;
      case 'rocket-fire':
        if (isPlayer) { audio.rocketFire(); banner('🚀 ROCKET AWAY!', e.target ? `Hunting ${e.target.racer.name}` : '', 1.5); }
        break;
      case 'rocket-hit':
        spawnParticles(e.x, e.y, 34, { colors: ['#f43f5e', '#fbbf24', '#fff7e0'], speed: 240, life: 0.8, size: 6 });
        if (isPlayer) { audio.hit(); race.shake = 9; banner('💥 SPUN OUT!', 'A starfruit rocket found you', 1.7); }
        break;
      case 'ink-hit':
        spawnParticles(e.x, e.y, 24, { colors: ['#312e81', '#a78bfa'], speed: 170, life: 0.7 });
        if (isPlayer) { audio.hit(); race.shake = 7; banner('🖋️ INK!', 'You found someone\'s blot', 1.6); }
        break;
      case 'spin':
        if (isPlayer && e.cause !== 'rocket' && e.cause !== 'ink') audio.hit();
        break;
      default:
        break;
    }
  }
}

function stepRace(dt) {
  race.time += dt;
  const events = [];
  const auto = params.get('auto') === '1';
  for (const kart of race.karts) {
    let kartInput;
    if (kart.racer.player && !auto) {
      const screen = worldToScreen(kart.x, kart.y);
      kartInput = input.drive(screen);
      if (kartInput.useItem && race.phase === 'race') useItem(kart, race, events);
    } else {
      kartInput = rivalInput(kart, race.track, race, dt, rng);
      if (kartInput.useItem && race.phase === 'race') useItem(kart, race, events);
    }
    if (race.phase !== 'race') {
      kartInput = { throttle: false, brake: true, steer: 0, drift: false };
    }
    stepKart(kart, kartInput, race.track, dt, events);
    emitKartParticles(kart, dt);
  }
  collideKarts(race.karts);
  collectPickups(race, dt, events, rng);
  stepHazards(race, dt, events);
  handleEvents(events);
  checkLapsAndFinish();
  updatePlaces();
}

function emitKartParticles(kart, dt) {
  const speed = speedOf(kart);
  const backX = kart.x - Math.cos(kart.angle) * 26;
  const backY = kart.y - Math.sin(kart.angle) * 26;
  if (kart.drifting && speed > 200) {
    kart.smokeAcc += dt * 46;
    while (kart.smokeAcc > 1) {
      kart.smokeAcc -= 1;
      race.particles.push({
        x: backX + (rng() - 0.5) * 22, y: backY + (rng() - 0.5) * 22,
        vx: -kart.vx * 0.16, vy: -kart.vy * 0.16 - 14,
        life: 0.55, maxLife: 0.55, size: 7 + rng() * 7,
        color: 'rgba(226,232,240,0.75)', shape: 'dot', grow: true, rot: 0, vr: 0, gravity: 0,
      });
    }
    if (kart.driftTier > 0) {
      kart.sparkAcc += dt * (kart.driftTier >= 2 ? 90 : 55);
      while (kart.sparkAcc > 1) {
        kart.sparkAcc -= 1;
        const side = rng() > 0.5 ? 1 : -1;
        race.particles.push({
          x: kart.x - Math.cos(kart.angle) * 18 - Math.sin(kart.angle) * 20 * side,
          y: kart.y - Math.sin(kart.angle) * 18 + Math.cos(kart.angle) * 20 * side,
          vx: (rng() - 0.5) * 260 - kart.vx * 0.3, vy: (rng() - 0.5) * 260 - kart.vy * 0.3,
          life: 0.34, maxLife: 0.34, size: 3.6,
          color: kart.driftTier >= 2 ? '#ffd166' : '#7dd3fc',
          shape: 'dot', grow: false, rot: 0, vr: 0, gravity: 0,
        });
      }
    }
  }
  if (kart.boostTime > 0 && speed > 260) {
    race.particles.push({
      x: backX, y: backY,
      vx: -kart.vx * 0.35 + (rng() - 0.5) * 60, vy: -kart.vy * 0.35 + (rng() - 0.5) * 60,
      life: 0.3, maxLife: 0.3, size: 6 + rng() * 6,
      color: rng() > 0.5 ? '#ffb454' : '#ff5a3c', shape: 'dot', grow: true, rot: 0, vr: 0, gravity: 0,
    });
  }
  if (kart.offroad && speed > 170 && rng() < dt * 22) {
    race.particles.push({
      x: backX, y: backY, vx: (rng() - 0.5) * 90, vy: -30 - rng() * 50,
      life: 0.6, maxLife: 0.6, size: 6 + rng() * 6,
      color: 'rgba(120,90,50,0.8)', shape: 'dot', grow: true, rot: 0, vr: 0, gravity: 60,
    });
  }
}

function checkLapsAndFinish() {
  const n = race.track.samples.length;
  for (const kart of race.karts) {
    if (kart.finished) continue;
    const total = totalProgress(kart);
    const lapsDone = Math.floor(total / n);
    if (lapsDone > kart.lapsCounted) {
      kart.lapsCounted = lapsDone;
      if (lapsDone >= 1 && lapsDone < LAPS) {
        const lapTime = race.time - kart.lapStart;
        kart.lapTimes.push(lapTime);
        kart.lapStart = race.time;
        if (kart.racer.player) {
          const final = lapsDone === LAPS - 1;
          audio.lap(final);
          banner(final ? '🔔 FINAL LAP!' : `LAP ${lapsDone + 1}`, `Lap ${formatTime(lapTime)} · ${ordinal(kart.place)} of 8`, 2.2);
          announce(final ? 'Final lap!' : `Lap ${lapsDone + 1} of ${LAPS}.`);
        }
      }
    }
    if (total >= LAPS * n) {
      kart.finished = true;
      kart.finishTime = race.time;
      const lapTime = race.time - kart.lapStart;
      if (lapTime > 3) kart.lapTimes.push(lapTime);
      if (kart.racer.player) {
        updatePlaces();
        const won = kart.place === 1;
        audio.fanfare(won);
        banner(won ? '🏆 YOU WIN!' : `🏁 ${ordinal(kart.place).toUpperCase()} PLACE`,
          `${formatTime(kart.finishTime)} · best lap ${formatTime(Math.min(...kart.lapTimes))}`, 3);
        confettiBurst(kart.x, kart.y - 30, won ? 190 : 110);
        race.finishDelay = 2.6;
        announce(`Finished ${ordinal(kart.place)} in ${formatTime(kart.finishTime)}.`);
      }
    }
  }
  if (race.player.finished && race.phase === 'race') {
    race.finishDelay -= 1 / 60;
    if (race.finishDelay <= 0) race.phase = 'finished';
  }
}

function stepParticles(dt) {
  for (let i = race.particles.length - 1; i >= 0; i--) {
    const p = race.particles[i];
    p.life -= dt;
    if (p.life <= 0) { race.particles.splice(i, 1); continue; }
    p.vy += (p.gravity || 0) * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += (p.vr || 0) * dt;
  }
  if (race.particles.length > 900) race.particles.splice(0, race.particles.length - 900);
}

function worldToScreen(x, y) {
  return {
    x: view.w / 2 + (x - race.camera.x) * race.camera.zoom,
    y: view.h / 2 + (y - race.camera.y) * race.camera.zoom,
  };
}

function updateCamera(dt, time) {
  const cam = race.camera;
  if (race.phase === 'title') {
    const s = race.track.samples[Math.floor((time * 0.014 % 1) * race.track.samples.length)];
    cam.x += (s.x - cam.x) * Math.min(1, dt * 1.6);
    cam.y += (s.y - cam.y) * Math.min(1, dt * 1.6);
    cam.zoom += (0.58 - cam.zoom) * Math.min(1, dt * 2);
    return;
  }
  const p = race.player;
  const lookX = p.x + p.vx * 0.34 + Math.cos(p.angle) * 46;
  const lookY = p.y + p.vy * 0.34 + Math.sin(p.angle) * 46;
  const k = Math.min(1, dt * 4.2);
  cam.x += (lookX - cam.x) * k;
  cam.y += (lookY - cam.y) * k;
  const speedFrac = Math.min(1, speedOf(p) / 800);
  const targetZoom = (view.w < 900 ? 0.72 : 0.94) - speedFrac * 0.13;
  cam.zoom += (targetZoom - cam.zoom) * Math.min(1, dt * 2.4);
  if (race.shake > 0) {
    cam.x += (rng() - 0.5) * race.shake;
    cam.y += (rng() - 0.5) * race.shake;
    race.shake = Math.max(0, race.shake - dt * 26);
  }
}

function handleButtons() {
  if (!input.mouse.clicked) return;
  const { x, y } = input.mouse;
  for (const b of race.buttons) {
    if (x < b.x || x > b.x + b.w || y < b.y || y > b.y + b.h) continue;
    audio.ensure();
    audio.click();
    if (b.id.startsWith('track-')) {
      const idx = Number(b.id.slice(6));
      if (idx !== race.trackIndex) { setupRace(idx, race.difficultyIndex); race.phase = 'title'; }
    } else if (b.id.startsWith('diff-')) {
      race.difficultyIndex = Number(b.id.slice(5));
      race.difficulty = DIFFICULTIES[race.difficultyIndex];
    } else if (b.id === 'start' || b.id === 'again' || b.id === 'restart') {
      startCountdown();
    } else if (b.id === 'resume') {
      race.phase = 'race';
    } else if (b.id === 'menu') {
      setupRace(race.trackIndex, race.difficultyIndex);
      race.phase = 'title';
    } else if (b.id === 'item' && race.phase === 'race') {
      const events = [];
      useItem(race.player, race, events);
      handleEvents(events);
    }
    input.mouse.clicked = false;
    return;
  }
}

function handleKeys() {
  if (input.wasPressed('m')) {
    audio.ensure();
    audio.setMuted(!audio.muted);
    banner(audio.muted ? '🔇 MUTED' : '🔊 SOUND ON', '', 1.1);
  }
  if (race.phase === 'title' && input.wasPressed('enter', ' ')) startCountdown();
  if ((race.phase === 'race' || race.phase === 'paused') && input.wasPressed('p', 'escape')) {
    race.phase = race.phase === 'race' ? 'paused' : 'race';
  }
  if ((race.phase === 'race' || race.phase === 'paused' || race.phase === 'finished') && input.wasPressed('r')) {
    startCountdown();
  }
  if (race.phase === 'finished' && input.wasPressed('enter')) startCountdown();
}

// ---- Screenshot staging -------------------------------------------------
// Each shot is a real race state, posed: karts placed on the circuit with
// honest progress, speeds and effects, then rendered by the same code a
// player sees. Nothing is composited; the camera just arrives on cue.
function placeKart(kart, frac, lateral, lap, speed) {
  const n = race.track.samples.length;
  const idx = Math.floor(frac * n) % n;
  const s = race.track.samples[idx];
  kart.x = s.x + Math.cos(s.angle + Math.PI / 2) * lateral;
  kart.y = s.y + Math.sin(s.angle + Math.PI / 2) * lateral;
  kart.angle = s.angle;
  kart.vx = Math.cos(s.angle) * speed;
  kart.vy = Math.sin(s.angle) * speed;
  kart.trackIndex = idx;
  kart.progress = (lap - 1) * n + frac * n + kart.startOffset;
  kart.lap = lap;
  kart.lapsCounted = lap - 1;
}

function stageShot(name) {
  setupRace(0, 1);
  const [momo, sable, bram, yuki, odo, fern, rook, player] = race.karts;
  race.time = 29.4;
  if (name === 'grid') {
    race.phase = 'countdown';
    race.countdown = 2.55;
    race.time = 0;
    const s = race.track.samples[0];
    race.camera = { x: s.x - Math.cos(s.angle) * 210, y: s.y - Math.sin(s.angle) * 210, zoom: 0.92 };
  } else if (name === 'race') {
    race.phase = 'race';
    placeKart(momo, 0.196, -34, 2, 505);
    placeKart(player, 0.182, 30, 2, 560);
    placeKart(sable, 0.173, -52, 2, 495);
    placeKart(bram, 0.165, 58, 2, 480);
    placeKart(yuki, 0.157, -18, 2, 470);
    placeKart(odo, 0.15, 40, 2, 455);
    placeKart(fern, 0.142, -58, 2, 445);
    placeKart(rook, 0.134, 12, 2, 430);
    player.drifting = true;
    player.driftDir = 1;
    player.driftTier = 2;
    player.driftCharge = 1.8;
    startBoost(player, 1.2, 1);
    player.item = 'lantern';
    player.itemCharges = 1;
    player.stars = 12;
    player.lapTimes = [16.42];
    player.lapStart = race.time - 13.0;
    banner('LAP 2', 'Gold drift — release for boost!', 9);
    spawnParticles(player.x - 24, player.y + 16, 42, { colors: ['#ffd166', '#fff3c4', '#ffb454'], speed: 210, life: 0.8, size: 4 });
    spawnParticles(player.x - 30, player.y + 22, 20, { colors: ['rgba(226,232,240,0.8)'], speed: 90, life: 1.1, size: 9, grow: true });
    for (let i = 0; i < 7; i++) stepParticles(1 / 30);
    race.camera = { x: player.x + 120, y: player.y - 30, zoom: 0.9 };
  } else if (name === 'item') {
    race.phase = 'race';
    placeKart(bram, 0.416, -26, 2, 470);
    placeKart(player, 0.39, 22, 2, 520);
    placeKart(yuki, 0.376, -48, 2, 465);
    placeKart(momo, 0.364, 44, 2, 480);
    placeKart(sable, 0.352, -10, 2, 460);
    placeKart(odo, 0.34, 58, 2, 445);
    placeKart(fern, 0.328, -56, 2, 438);
    placeKart(rook, 0.318, 8, 2, 425);
    player.roulette = 0.55;
    player.rouletteItem = 'rocket';
    player.stars = 9;
    player.lapTimes = [16.9];
    player.lapStart = race.time - 12.5;
    // A rocket already hunting Bram, and ink waiting behind.
    race.rockets.push({
      x: (player.x + bram.x) / 2, y: (player.y + bram.y) / 2 - 12,
      angle: Math.atan2(bram.y - player.y, bram.x - player.x),
      speed: 760, owner: player, target: bram, age: 0.8,
    });
    race.ink.push({ x: player.x - Math.cos(player.angle) * 130, y: player.y - Math.sin(player.angle) * 130 + 40, owner: sable, age: 3, life: 22, r: 32 });
    sable.item = 'bubble';
    sable.shieldTime = 6;
    banner('🎁 ITEM CRATE!', 'Roulette rolling… rocket away!', 9);
    race.camera = { x: player.x + 110, y: player.y - 20, zoom: 0.9 };
  } else if (name === 'finish') {
    race.phase = 'race';
    race.time = 48.34;
    placeKart(player, 0.006, -18, 4, 585);
    placeKart(momo, 0.968, 34, 3, 520);
    placeKart(sable, 0.955, -44, 3, 505);
    placeKart(bram, 0.942, 52, 3, 492);
    placeKart(yuki, 0.93, -14, 3, 478);
    placeKart(odo, 0.918, 40, 3, 464);
    placeKart(fern, 0.906, -56, 3, 452);
    placeKart(rook, 0.894, 10, 3, 440);
    // The player has just crossed: record the win the honest way.
    player.finished = true;
    player.finishTime = 48.34;
    player.lapTimes = [16.42, 16.18, 15.74];
    player.stars = 17;
    startBoost(player, 1.4, 1);
    banner('🏆 YOU WIN!', '1st place · 0:48.3 · best lap 0:15.7', 9);
    confettiBurst(player.x + 60, player.y - 60, 170);
    confettiBurst(player.x - 130, player.y - 110, 90);
    for (let i = 0; i < 16; i++) stepParticles(1 / 30);
    race.camera = { x: player.x + 90, y: player.y - 16, zoom: 0.92 };
  }
  updatePlaces();
  if (name === 'finish') race.player.place = 1;
}

// ---- Boot and main loop ---------------------------------------------------
setupRace(0, 1);
race.phase = 'title';
const shot = params.get('shot');
if (shot) stageShot(shot);
if (params.get('auto') === '1') {
  race.phase = 'race';
  race.time = 0;
}
window.__kartRace = race;

let last = performance.now();
let accumulator = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const time = now / 1000;
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (shot) dt = Math.min(dt, 1 / 60);

  handleKeys();
  handleButtons();

  if (race.phase === 'countdown' && !shot) {
    const before = Math.ceil(race.countdown);
    race.countdown -= dt;
    const after = Math.ceil(race.countdown);
    if (after !== before && after >= 0) audio.countdown(after === 0);
    if (race.countdown <= -0.55) {
      race.phase = 'race';
      race.time = 0;
      for (const kart of race.karts) kart.lapStart = 0;
      banner('GO!', `${LAPS} laps · cross the finish first!`, 1.6);
      announce('Go! Race started.');
    }
  }

  if ((race.phase === 'race' || race.phase === 'finished') && !shot) {
    accumulator += dt;
    const step = 1 / 120;
    let guard = 0;
    while (accumulator >= step && guard++ < 14) {
      stepRace(step);
      accumulator -= step;
    }
    if (guard >= 14) accumulator = 0;
  } else if (race.phase === 'countdown' && !shot) {
    // Engines rev on the grid; karts stay put until green.
    for (const kart of race.karts) kart.steerVis = Math.sin(time * 2 + kart.x) * 0.06;
  }

  stepParticles(race.phase === 'paused' || shot ? 0 : dt);
  if (!shot) updateCamera(dt, time);

  const player = race.player;
  audio.engineUpdate(
    Math.min(1, speedOf(player) / 800),
    player.drifting,
    race.phase === 'race' || race.phase === 'countdown',
  );
  if (player.roulette > 0 && Math.floor(time * 14) !== Math.floor((time - dt) * 14)) audio.rouletteTick();

  // Paint: sky gradient behind everything, then world, effects, HUD.
  const pal = race.track.def.palette;
  const sky = ctx.createLinearGradient(0, 0, 0, view.h);
  sky.addColorStop(0, pal.sky[0]);
  sky.addColorStop(1, pal.sky[1]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, view.w, view.h);
  drawWorld(ctx, race, race.camera, view, time);
  drawScreenEffects(ctx, view, race, time);
  if (race.phase === 'title') drawTitle(ctx, race, view, time);
  else drawRaceHud(ctx, race, view, time);

  input.endFrame();
}
requestAnimationFrame(frame);
