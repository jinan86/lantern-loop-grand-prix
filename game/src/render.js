// render.js — drawing the world: the festival ground, the circuit with its
// kerbs and checker line, scenery, crates, ink, rockets and the karts
// themselves (wheels, helmets, drift sparks, boost flames, bubble shields).
// The HUD lives in hud.js; this file only paints what the camera sees.

import { TRACK_WIDTH, ITEMS } from './config.js';
import { speedOf } from './physics.js';
import { gridSlot } from './track.js';

function pathFromSamples(ctx, samples) {
  ctx.beginPath();
  ctx.moveTo(samples[0].x, samples[0].y);
  for (let i = 1; i < samples.length; i++) ctx.lineTo(samples[i].x, samples[i].y);
  ctx.closePath();
}

export function drawWorld(ctx, race, camera, view, time) {
  const { track } = race;
  const pal = track.def.palette;
  ctx.save();
  ctx.translate(view.w / 2, view.h / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  drawGround(ctx, race, camera, view, pal);
  drawShortcut(ctx, track, pal);
  drawRoad(ctx, track, pal, time);
  drawPadsAndPickups(ctx, race, time);
  drawInk(ctx, race, time);
  drawDecor(ctx, track, pal, time);
  drawRockets(ctx, race, time);
  const sorted = [...race.karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, time);
  drawParticles(ctx, race);
  ctx.restore();
}

function drawGround(ctx, race, camera, view, pal) {
  const halfW = view.w / camera.zoom / 2 + 80;
  const halfH = view.h / camera.zoom / 2 + 80;
  const x0 = camera.x - halfW, y0 = camera.y - halfH;
  ctx.fillStyle = pal.ground;
  ctx.fillRect(x0, y0, halfW * 2, halfH * 2);
  // Mown stripes and festival confetti dots, in world space so they
  // stream past and give the speed something to measure against.
  ctx.fillStyle = pal.groundAlt;
  const stripe = 190;
  for (let x = Math.floor(x0 / stripe) * stripe; x < x0 + halfW * 2; x += stripe * 2) {
    ctx.fillRect(x, y0, stripe, halfH * 2);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let gx = Math.floor(x0 / 130); gx < (x0 + halfW * 2) / 130; gx++) {
    for (let gy = Math.floor(y0 / 130); gy < (y0 + halfH * 2) / 130; gy++) {
      const h = Math.sin(gx * 127.1 + gy * 311.7) * 43758.5453;
      const fx = gx * 130 + (h - Math.floor(h)) * 110;
      const fy = gy * 130 + ((h * 7) % 1) * 110;
      ctx.beginPath();
      ctx.arc(fx, fy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // A pond in the far corner and the river edge, for place.
  ctx.fillStyle = pal.water;
  ctx.beginPath();
  ctx.ellipse(240, 1560, 330, 130, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 3;
  ctx.stroke();
}

function drawShortcut(ctx, track, pal) {
  const { a, b } = track.shortcut;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 168;
  ctx.beginPath(); ctx.moveTo(a.x, a.y + 8); ctx.lineTo(b.x, b.y + 8); ctx.stroke();
  ctx.strokeStyle = pal.dirt;
  ctx.lineWidth = 156;
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.16)';
  ctx.lineWidth = 156;
  ctx.setLineDash([4, 46]);
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.setLineDash([]);
  // Tyre tracks down the middle of the cut.
  ctx.strokeStyle = 'rgba(60,40,20,0.35)';
  ctx.lineWidth = 9;
  for (const off of [-26, 26]) {
    const ang = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(a.x + Math.cos(ang) * off, a.y + Math.sin(ang) * off);
    ctx.lineTo(b.x + Math.cos(ang) * off, b.y + Math.sin(ang) * off);
    ctx.stroke();
  }
  // A hand-painted sign at the mouth, for those who read.
  ctx.save();
  ctx.translate(a.x, a.y - 118);
  ctx.rotate(-0.06);
  ctx.fillStyle = '#5b3a1e';
  ctx.fillRect(-4, 0, 8, 44);
  ctx.fillStyle = '#f7ead0';
  ctx.beginPath(); ctx.roundRect(-86, -34, 172, 40, 7); ctx.fill();
  ctx.strokeStyle = '#5b3a1e'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#7c2d12';
  ctx.font = 'bold 21px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('SHORTCUT →', 0, -13);
  ctx.restore();
}

function drawRoad(ctx, track, pal, time) {
  const s = track.samples;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Drop shadow, then kerbs as alternating segments, then asphalt.
  ctx.strokeStyle = 'rgba(0,0,0,0.32)';
  ctx.lineWidth = TRACK_WIDTH + 30;
  pathFromSamples(ctx, s.map((p) => ({ x: p.x, y: p.y + 12 })));
  ctx.stroke();
  for (let i = 0; i < s.length; i += 7) {
    ctx.strokeStyle = (i / 7) % 2 === 0 ? pal.kerbA : pal.kerbB;
    ctx.lineWidth = TRACK_WIDTH + 22;
    ctx.beginPath();
    ctx.moveTo(s[i].x, s[i].y);
    for (let j = 1; j <= 7; j++) {
      const p = s[(i + j) % s.length];
      ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }
  ctx.strokeStyle = pal.road;
  ctx.lineWidth = TRACK_WIDTH;
  pathFromSamples(ctx, s);
  ctx.stroke();
  // Worn racing groove and edge lines.
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = TRACK_WIDTH * 0.52;
  pathFromSamples(ctx, s);
  ctx.stroke();
  for (const side of [-1, 1]) {
    ctx.strokeStyle = pal.roadEdge;
    ctx.lineWidth = 5;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    for (let i = 0; i <= s.length; i++) {
      const p = s[i % s.length];
      const x = p.x + Math.cos(p.angle + Math.PI / 2) * (TRACK_WIDTH / 2 - 9) * side;
      const y = p.y + Math.sin(p.angle + Math.PI / 2) * (TRACK_WIDTH / 2 - 9) * side;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // Centre dashes.
  ctx.strokeStyle = 'rgba(255,240,200,0.5)';
  ctx.lineWidth = 6;
  ctx.setLineDash([34, 44]);
  ctx.lineDashOffset = -time * 0;
  pathFromSamples(ctx, s);
  ctx.stroke();
  ctx.setLineDash([]);

  drawStartLine(ctx, track, pal);
}

function drawStartLine(ctx, track, pal) {
  const s = track.samples[0];
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.angle);
  // Checker strip across the road.
  const cols = 10, rows = 3, cw = TRACK_WIDTH / cols, ch = 15;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111827' : '#f8fafc';
      ctx.fillRect(-ch * rows / 2 + r * ch, -TRACK_WIDTH / 2 + c * cw, ch, cw);
    }
  }
  ctx.restore();
  // Grid slots behind the line, exactly where the karts line up.
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 4;
  for (let place = 0; place < 8; place++) {
    const slot = gridSlot(track, place);
    ctx.save();
    ctx.translate(slot.x, slot.y);
    ctx.rotate(slot.angle);
    ctx.strokeRect(-32, -27, 64, 54);
    ctx.restore();
  }
  // Start gantry: two poles, a banner, and lanterns.
  const nx = Math.cos(s.angle + Math.PI / 2), ny = Math.sin(s.angle + Math.PI / 2);
  const d = TRACK_WIDTH / 2 + 30;
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#334155';
    ctx.fillRect(s.x + nx * d * side - 7, s.y + ny * d * side - 7, 14, 14);
    ctx.fillStyle = pal.glow;
    ctx.beginPath();
    ctx.arc(s.x + nx * d * side, s.y + ny * d * side - 16, 13, 0, Math.PI * 2);
    ctx.fill();
  }
  // The gantry banner hangs level so it reads from the camera, strung
  // between the two poles across the line.
  ctx.save();
  ctx.translate(s.x, s.y - d - 6);
  ctx.fillStyle = pal.banner;
  ctx.beginPath(); ctx.roundRect(-248, -24, 496, 40, 10); ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#fff7e0';
  ctx.font = 'bold 25px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('★ LANTERN LOOP GRAND PRIX ★', 0, -3);
  ctx.restore();
}

function drawPadsAndPickups(ctx, race, time) {
  const { track } = race;
  // Boost pads: glowing chevrons pointing the way.
  for (const pad of track.pads) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    const pulse = 0.75 + Math.sin(time * 6) * 0.25;
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = `rgba(56,189,248,${pulse - i * 0.18})`;
      ctx.beginPath();
      const x = -44 + i * 36;
      ctx.moveTo(x, -52); ctx.lineTo(x + 34, 0); ctx.lineTo(x, 52);
      ctx.lineTo(x + 12, 52); ctx.lineTo(x + 42, 0); ctx.lineTo(x + 12, -52);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  // Paper stars along the line.
  for (const star of track.stars) {
    if (star.taken > 0) continue;
    const bob = Math.sin(time * 3.4 + star.phase) * 4;
    ctx.save();
    ctx.translate(star.x, star.y + bob);
    ctx.rotate(time * 1.6 + star.phase);
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 15 : 6.5;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  // Item crates: glowing gift boxes with a question mark, bobbing.
  for (const box of track.boxes) {
    if (box.taken > 0) continue;
    const bob = Math.sin(time * 3 + box.phase) * 5;
    ctx.save();
    ctx.translate(box.x, box.y + bob);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(0, 24 - bob, 22, 7, 0, 0, Math.PI * 2); ctx.fill();
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 44);
    glow.addColorStop(0, 'rgba(255,180,84,0.55)');
    glow.addColorStop(1, 'rgba(255,180,84,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, 44, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(Math.sin(time * 2 + box.phase) * 0.12);
    ctx.fillStyle = '#7c3aed';
    ctx.beginPath(); ctx.roundRect(-21, -21, 42, 42, 8); ctx.fill();
    ctx.fillStyle = '#a78bfa';
    ctx.beginPath(); ctx.roundRect(-21, -21, 42, 15, 8); ctx.fill();
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-4, -21, 8, 42);
    ctx.fillRect(-21, -4, 42, 8);
    ctx.fillStyle = '#fff7e0';
    ctx.font = 'bold 26px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 2);
    ctx.restore();
  }
}

function drawInk(ctx, race, time) {
  for (const blot of race.ink) {
    ctx.save();
    ctx.translate(blot.x, blot.y);
    ctx.fillStyle = 'rgba(20,16,60,0.88)';
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const r = blot.r * (0.78 + 0.3 * Math.sin(i * 2.7 + blot.x));
      const x = Math.cos(a) * r, y = Math.sin(a) * r * 0.82;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(167,139,250,0.5)';
    ctx.beginPath();
    ctx.ellipse(-8, -7, 11, 5, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    void time;
  }
}

function drawDecor(ctx, track, pal, time) {
  for (const item of track.decor.items) {
    if (item.kind === 'lantern') drawLanternPole(ctx, item, pal, time);
    else if (item.kind === 'tree') drawTree(ctx, item, pal);
    else if (item.kind === 'stall') drawStall(ctx, item, pal);
    else if (item.kind === 'house') drawHouse(ctx, item, pal);
    else drawCrates(ctx, item, pal);
  }
  for (const b of track.decor.buntings) drawBunting(ctx, b, time);
}

function drawLanternPole(ctx, item, pal, time) {
  const sway = Math.sin(time * 1.8 + item.x * 0.01) * 3;
  ctx.strokeStyle = '#3f2d20';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(item.x, item.y + 18); ctx.lineTo(item.x, item.y - 26); ctx.stroke();
  const glow = ctx.createRadialGradient(item.x + sway, item.y - 34, 2, item.x + sway, item.y - 34, 46);
  glow.addColorStop(0, 'rgba(255,180,84,0.5)');
  glow.addColorStop(1, 'rgba(255,180,84,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(item.x + sway, item.y - 34, 46, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = item.hue > 0.5 ? '#ff8a3c' : pal.glow;
  ctx.beginPath(); ctx.ellipse(item.x + sway, item.y - 34, 13, 16, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(124,45,18,0.7)';
  ctx.lineWidth = 2;
  for (const off of [-7, 0, 7]) {
    ctx.beginPath();
    ctx.ellipse(item.x + sway + off * 0.4, item.y - 34, Math.max(2, 13 - Math.abs(off)), 16, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawTree(ctx, item, pal) {
  const r = 34 * item.r;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(item.x + 8, item.y + 12, r, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = pal.tree;
  for (const [dx, dy, rr] of [[-r * 0.45, 4, r * 0.72], [r * 0.45, 4, r * 0.72], [0, -r * 0.4, r * 0.85]]) {
    ctx.beginPath(); ctx.arc(item.x + dx, item.y + dy, rr, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = pal.treeTop;
  ctx.beginPath(); ctx.arc(item.x - r * 0.18, item.y - r * 0.55, r * 0.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,180,84,0.9)';
  for (let i = 0; i < 4; i++) {
    const a = item.hue * 9 + i * 1.7;
    ctx.beginPath();
    ctx.arc(item.x + Math.cos(a) * r * 0.6, item.y - r * 0.2 + Math.sin(a) * r * 0.45, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStall(ctx, item, pal) {
  ctx.save();
  ctx.translate(item.x, item.y);
  ctx.rotate(item.rot);
  const w = 86 * item.r, h = 58 * item.r;
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(-w / 2 + 7, -h / 2 + 10, w, h);
  ctx.fillStyle = pal.stall;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  // Striped awning.
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 === 0 ? pal.roof : '#fff7e0';
    ctx.fillRect(-w / 2 + (w / 6) * i, -h / 2 - 8, w / 6, 20);
  }
  ctx.fillStyle = 'rgba(255,220,150,0.95)';
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.arc(-w / 2 + 12 + i * (w - 24) / 4, h / 2 - 12, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawHouse(ctx, item, pal) {
  ctx.save();
  ctx.translate(item.x, item.y);
  ctx.rotate(item.rot);
  const w = 104 * item.r, h = 78 * item.r;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(-w / 2 + 8, -h / 2 + 12, w, h);
  ctx.fillStyle = '#e7dcc3';
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = pal.roof;
  ctx.beginPath();
  ctx.moveTo(-w / 2 - 8, -h / 2 + 6);
  ctx.lineTo(0, -h / 2 - 30 * item.r);
  ctx.lineTo(w / 2 + 8, -h / 2 + 6);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fbbf24';
  for (const dx of [-w / 4, w / 4]) ctx.fillRect(dx - 9, -4, 18, 20);
  ctx.fillStyle = '#5b3a1e';
  ctx.fillRect(-10, h / 2 - 30, 20, 30);
  ctx.restore();
}

function drawCrates(ctx, item, pal) {
  ctx.save();
  ctx.translate(item.x, item.y);
  ctx.rotate(item.rot);
  const s = 30 * item.r;
  for (const [dx, dy] of [[0, 0], [s * 0.9, 6], [s * 0.4, -s * 0.8]]) {
    ctx.fillStyle = pal.stall;
    ctx.fillRect(dx - s / 2, dy - s / 2, s, s);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 3;
    ctx.strokeRect(dx - s / 2, dy - s / 2, s, s);
    ctx.beginPath();
    ctx.moveTo(dx - s / 2, dy - s / 2); ctx.lineTo(dx + s / 2, dy + s / 2);
    ctx.moveTo(dx + s / 2, dy - s / 2); ctx.lineTo(dx - s / 2, dy + s / 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBunting(ctx, b, time) {
  const colors = ['#ff5a3c', '#ffd166', '#22c55e', '#38bdf8', '#f472b6'];
  ctx.strokeStyle = 'rgba(255,247,224,0.7)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(b.x1, b.y1);
  ctx.quadraticCurveTo((b.x1 + b.x2) / 2, (b.y1 + b.y2) / 2 + 34, b.x2, b.y2);
  ctx.stroke();
  for (let i = 1; i < 12; i++) {
    const t = i / 12;
    const x = (1 - t) * (1 - t) * b.x1 + 2 * (1 - t) * t * ((b.x1 + b.x2) / 2) + t * t * b.x2;
    const y = (1 - t) * (1 - t) * b.y1 + 2 * (1 - t) * t * ((b.y1 + b.y2) / 2 + 34) + t * t * b.y2;
    const sway = Math.sin(time * 3 + i) * 2;
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.moveTo(x - 9, y);
    ctx.lineTo(x + 9, y);
    ctx.lineTo(x + sway, y + 20);
    ctx.closePath(); ctx.fill();
  }
}

function drawRockets(ctx, race, time) {
  for (const r of race.rockets) {
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.rotate(r.angle);
    ctx.scale(1.4, 1.4);
    // Flame trail.
    const flick = 26 + Math.sin(time * 40 + r.x) * 8;
    const grad = ctx.createLinearGradient(-14, 0, -14 - flick, 0);
    grad.addColorStop(0, 'rgba(255,220,120,0.95)');
    grad.addColorStop(0.5, 'rgba(255,120,40,0.75)');
    grad.addColorStop(1, 'rgba(255,60,40,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-12, -7); ctx.lineTo(-14 - flick, 0); ctx.lineTo(-12, 7);
    ctx.closePath(); ctx.fill();
    // Starfruit body: golden, ridged, with a leafy top.
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath(); ctx.ellipse(0, 0, 22, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fb7185';
    ctx.beginPath(); ctx.ellipse(6, -3, 13, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(20, 0); ctx.lineTo(8, -8); ctx.lineTo(10, 0); ctx.lineTo(8, 8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.moveTo(-16, -4); ctx.lineTo(-30, -14); ctx.lineTo(-24, 0); ctx.lineTo(-30, 14); ctx.lineTo(-16, 4);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

export function drawKart(ctx, kart, time) {
  const r = kart.racer;
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Shadow stays put while the kart hops and spins above it.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(4, 9, 30, 17, kart.angle, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(kart.angle);

  const speed = speedOf(kart);
  // Boost flames first, so the body sits over their roots.
  if (kart.boostTime > 0) {
    for (const off of [-11, 11]) {
      const len = 44 + Math.sin(time * 42 + off) * 13 + speed * 0.03;
      const grad = ctx.createLinearGradient(-24, off, -24 - len, off);
      grad.addColorStop(0, 'rgba(255,240,180,0.98)');
      grad.addColorStop(0.45, 'rgba(255,150,50,0.9)');
      grad.addColorStop(1, 'rgba(255,60,30,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-23, off - 7);
      ctx.lineTo(-24 - len, off);
      ctx.lineTo(-23, off + 7);
      ctx.closePath(); ctx.fill();
    }
  }

  // Wheels, front pair turned with the steering.
  const wheel = (x, y, steer) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(steer);
    ctx.fillStyle = '#171a21';
    ctx.beginPath(); ctx.roundRect(-11, -6.5, 22, 13, 5); ctx.fill();
    ctx.fillStyle = '#9aa3b2';
    ctx.beginPath(); ctx.arc(0, 0, 4.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(kart.wheelSpin) * 5, Math.sin(kart.wheelSpin) * 5);
    ctx.lineTo(-Math.cos(kart.wheelSpin) * 5, -Math.sin(kart.wheelSpin) * 5);
    ctx.stroke();
    ctx.restore();
  };
  wheel(17, -20, kart.steerVis);
  wheel(17, 20, kart.steerVis);
  wheel(-17, -21, 0);
  wheel(-17, 21, 0);

  // Body: nose, side pods, seat and spoiler in the racer's colours.
  ctx.fillStyle = r.color;
  ctx.beginPath();
  ctx.moveTo(34, 0);
  ctx.quadraticCurveTo(30, -13, 12, -15);
  ctx.lineTo(-14, -17);
  ctx.quadraticCurveTo(-26, -17, -26, -8);
  ctx.lineTo(-26, 8);
  ctx.quadraticCurveTo(-26, 17, -14, 17);
  ctx.lineTo(12, 15);
  ctx.quadraticCurveTo(30, 13, 34, 0);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = r.trim;
  ctx.beginPath();
  ctx.moveTo(34, 0);
  ctx.quadraticCurveTo(24, -7, 8, -8);
  ctx.lineTo(8, 8);
  ctx.quadraticCurveTo(24, 7, 34, 0);
  ctx.closePath(); ctx.fill();
  // Side pods and exhausts.
  ctx.fillStyle = r.trim;
  ctx.beginPath(); ctx.roundRect(-8, -21, 22, 8, 4); ctx.fill();
  ctx.beginPath(); ctx.roundRect(-8, 13, 22, 8, 4); ctx.fill();
  ctx.fillStyle = '#6b7280';
  ctx.fillRect(-30, -14, 7, 6);
  ctx.fillRect(-30, 8, 7, 6);
  // Spoiler.
  ctx.fillStyle = r.color;
  ctx.beginPath(); ctx.roundRect(-33, -22, 9, 44, 4); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.stroke();
  // Seat and driver: jacket, arms to the wheel, striped helmet.
  ctx.fillStyle = '#26262e';
  ctx.beginPath(); ctx.roundRect(-16, -12, 20, 24, 7); ctx.fill();
  ctx.fillStyle = r.trim;
  ctx.beginPath(); ctx.arc(-4, 0, 11.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = r.trim;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(11, -7); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(11, 7); ctx.stroke();
  ctx.strokeStyle = '#171a21';
  ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.arc(13, 0, 7.5, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = r.helmet;
  ctx.beginPath(); ctx.arc(-5, 0, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = r.color;
  ctx.beginPath(); ctx.arc(-5, 0, 10, -0.65, 0.65); ctx.fill();
  ctx.fillStyle = 'rgba(20,24,40,0.85)';
  ctx.beginPath(); ctx.ellipse(1.5, 0, 4.6, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.arc(-9, -4, 2.6, 0, Math.PI * 2); ctx.fill();

  if (kart.hitFlash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${kart.hitFlash * 1.4})`;
    ctx.beginPath(); ctx.ellipse(0, 0, 36, 26, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  // Bubble shield, drawn unrotated so its shine stays put.
  if (kart.shieldTime > 0) {
    const pulse = 44 + Math.sin(time * 5 + kart.x * 0.02) * 3;
    ctx.fillStyle = 'rgba(125,211,252,0.16)';
    ctx.strokeStyle = 'rgba(186,230,253,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(kart.x, kart.y, pulse, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(kart.x, kart.y, pulse - 6, Math.PI * 1.05, Math.PI * 1.45); ctx.stroke();
  }
  // Spin stars.
  if (kart.spinTime > 0) {
    ctx.fillStyle = '#fde047';
    ctx.font = '17px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < 3; i++) {
      const a = time * 9 + (i / 3) * Math.PI * 2;
      ctx.fillText('★', kart.x + Math.cos(a) * 26, kart.y - 26 + Math.sin(a) * 8);
    }
  }
  // Name plate: the player always, rivals when close to the action.
  if (r.player || kart.place <= 3) {
    ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
    const label = r.player ? '▼ YOU' : `${kart.place} · ${r.short}`;
    const w = ctx.measureText(label).width + 16;
    ctx.fillStyle = r.player ? 'rgba(255,90,60,0.92)' : 'rgba(15,20,40,0.72)';
    ctx.beginPath(); ctx.roundRect(kart.x - w / 2, kart.y - 58, w, 21, 10); ctx.fill();
    ctx.fillStyle = '#fff7e0';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, kart.x, kart.y - 47);
  }
  void ITEMS;
}

function drawParticles(ctx, race) {
  for (const p of race.particles) {
    const life = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = life;
    ctx.fillStyle = p.color;
    if (p.shape === 'confetti') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (p.grow ? 1.8 - life : 1), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

// Screen-space finishing: a soft vignette and, at boost speed, streaks at
// the edges so velocity reads even in a still screenshot.
export function drawScreenEffects(ctx, view, race, time) {
  const grad = ctx.createRadialGradient(view.w / 2, view.h / 2, view.h * 0.42, view.w / 2, view.h / 2, view.h * 0.95);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(5,8,24,0.42)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, view.w, view.h);
  const player = race.player;
  if (player && player.boostTime > 0 && race.phase === 'race') {
    ctx.strokeStyle = 'rgba(255,240,200,0.5)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + Math.sin(time * 7 + i) * 0.05;
      const r0 = view.h * 0.46, r1 = r0 + 60 + (i % 3) * 34;
      ctx.beginPath();
      ctx.moveTo(view.w / 2 + Math.cos(a) * r0, view.h / 2 + Math.sin(a) * r0 * 0.72);
      ctx.lineTo(view.w / 2 + Math.cos(a) * r1, view.h / 2 + Math.sin(a) * r1 * 0.72);
      ctx.stroke();
    }
  }
}
