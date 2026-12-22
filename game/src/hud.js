// hud.js — everything drawn over the world: the title screen with its
// track and difficulty cards, the countdown, the race HUD (lap counter,
// position, item slot, speed, minimap, live standings), banners for the
// final lap and the finish, pause, and the results board. Buttons drawn
// here are registered on race.buttons so main.js can click them.

import { TRACKS, DIFFICULTIES, ITEMS, LAPS } from './config.js';
import { speedOf } from './physics.js';

const FONT = '"Trebuchet MS", "Segoe UI", Verdana, sans-serif';

export function formatTime(sec) {
  if (!isFinite(sec) || sec < 0) return '--:--.-';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const t = Math.floor((sec % 1) * 10);
  return `${m}:${String(s).padStart(2, '0')}.${t}`;
}

export function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] || `${n}th`;
}

function panel(ctx, x, y, w, h, r = 18) {
  ctx.fillStyle = 'rgba(10,14,34,0.82)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function button(ctx, race, id, x, y, w, h, label, opts = {}) {
  const hover = race.mouse.x >= x && race.mouse.x <= x + w && race.mouse.y >= y && race.mouse.y <= y + h;
  ctx.fillStyle = opts.active ? '#ff5a3c' : hover ? 'rgba(255,209,102,0.92)' : 'rgba(24,30,58,0.92)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = opts.active ? '#ffd166' : 'rgba(255,209,102,0.6)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = opts.active || hover ? '#fff7e0' : '#fde9c8';
  if (hover && !opts.active) ctx.fillStyle = '#3a1c07';
  ctx.font = `bold ${opts.size || 20}px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  race.buttons.push({ id, x, y, w, h });
  return hover;
}

export function drawTitle(ctx, race, view, time) {
  race.buttons = [];
  // Dim the orbiting circuit behind the menu.
  const grad = ctx.createLinearGradient(0, 0, 0, view.h);
  grad.addColorStop(0, 'rgba(8,10,30,0.55)');
  grad.addColorStop(1, 'rgba(8,10,30,0.78)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, view.w, view.h);

  const cx = view.w / 2;
  // Hanging lanterns across the top.
  for (let i = 0; i < 9; i++) {
    const x = (view.w / 8) * i + Math.sin(time * 1.4 + i * 1.3) * 6;
    const y = 34 + (i % 2) * 26;
    ctx.strokeStyle = 'rgba(255,240,200,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, y - 16); ctx.stroke();
    const glow = ctx.createRadialGradient(x, y, 2, x, y, 52);
    glow.addColorStop(0, 'rgba(255,180,84,0.65)');
    glow.addColorStop(1, 'rgba(255,180,84,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x, y, 52, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = ['#ff8a3c', '#ffb454', '#ff5a3c', '#ffd166'][i % 4];
    ctx.beginPath(); ctx.ellipse(x, y, 17, 21, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(124,45,18,0.8)';
    ctx.beginPath(); ctx.ellipse(x, y, 8, 21, 0, 0, Math.PI * 2); ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = `bold 21px ${FONT}`;
  ctx.fillText('★  A NIGHT-MARKET KART RACER  ★', cx, 92);
  ctx.font = `900 76px ${FONT}`;
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(60,16,4,0.9)';
  ctx.strokeText('LANTERN LOOP', cx, 158);
  const titleGrad = ctx.createLinearGradient(0, 110, 0, 175);
  titleGrad.addColorStop(0, '#fff3c4');
  titleGrad.addColorStop(0.55, '#ffb454');
  titleGrad.addColorStop(1, '#ff5a3c');
  ctx.fillStyle = titleGrad;
  ctx.fillText('LANTERN LOOP', cx, 158);
  ctx.font = `900 40px ${FONT}`;
  ctx.fillStyle = '#fff7e0';
  ctx.fillText('G R A N D   P R I X', cx, 204);

  // Track cards.
  const cardW = Math.min(430, view.w * 0.4), cardH = 148;
  const cardY = 232;
  TRACKS.forEach((track, i) => {
    const x = cx - cardW - 14 + i * (cardW + 28);
    const active = race.trackIndex === i;
    ctx.fillStyle = active ? 'rgba(255,90,60,0.94)' : 'rgba(13,18,42,0.9)';
    ctx.beginPath(); ctx.roundRect(x, cardY, cardW, cardH, 18); ctx.fill();
    ctx.strokeStyle = active ? '#ffd166' : 'rgba(255,209,102,0.45)';
    ctx.lineWidth = active ? 4 : 2;
    ctx.stroke();
    drawTrackPreview(ctx, track, x + 18, cardY + 16, 150, 116);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff7e0';
    ctx.font = `900 27px ${FONT}`;
    ctx.fillText(track.name, x + 184, cardY + 42);
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillStyle = active ? '#ffe9c9' : '#ffd166';
    ctx.fillText(track.place, x + 184, cardY + 66);
    ctx.font = `15px ${FONT}`;
    ctx.fillStyle = 'rgba(255,247,224,0.92)';
    wrapText(ctx, track.blurb, x + 184, cardY + 90, cardW - 200, 19, 3);
    race.buttons.push({ id: `track-${i}`, x, y: cardY, w: cardW, h: cardH });
  });

  // Difficulty pills.
  const pillW = 252, pillY = cardY + cardH + 22;
  DIFFICULTIES.forEach((d, i) => {
    const x = cx - pillW * 1.5 - 16 + i * (pillW + 16);
    button(ctx, race, `diff-${i}`, x, pillY, pillW, 54, d.name, { active: race.difficultyIndex === i, size: 19 });
    ctx.font = `14px ${FONT}`;
    ctx.fillStyle = 'rgba(255,240,210,0.85)';
    ctx.textAlign = 'center';
    ctx.fillText(d.blurb, x + pillW / 2, pillY + 72);
  });

  const startY = pillY + 96;
  const pulse = 1 + Math.sin(time * 4) * 0.02;
  ctx.save();
  ctx.translate(cx, startY + 34);
  ctx.scale(pulse, pulse);
  ctx.translate(-cx, -(startY + 34));
  button(ctx, race, 'start', cx - 190, startY, 380, 68, '🏁  START THE RACE', { active: true, size: 27 });
  ctx.restore();

  ctx.font = `bold 16.5px ${FONT}`;
  ctx.fillStyle = '#fde9c8';
  ctx.textAlign = 'center';
  ctx.fillText('W A S D / arrows drive · SHIFT drift for boost · E or click fires your item · mouse hold steers', cx, startY + 98);
  ctx.font = `15px ${FONT}`;
  ctx.fillStyle = 'rgba(253,233,200,0.8)';
  ctx.fillText(`${LAPS} laps · 8 karts · crates, rockets, ink and one shortcut · P pause · R restart · M mute`, cx, startY + 122);
}

function drawTrackPreview(ctx, track, x, y, w, h) {
  const xs = track.points.map((p) => p[0]);
  const ys = track.points.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const sx = w / (maxX - minX), sy = h / (maxY - minY);
  const s = Math.min(sx, sy);
  const px = (p) => x + (p[0] - minX) * s + (w - (maxX - minX) * s) / 2;
  const py = (p) => y + (p[1] - minY) * s + (h - (maxY - minY) * s) / 2;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.roundRect(x - 6, y - 6, w + 12, h + 12, 12); ctx.fill();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = track.palette.kerbA;
  ctx.lineWidth = 13;
  ctx.beginPath();
  track.points.forEach((p, i) => (i === 0 ? ctx.moveTo(px(p), py(p)) : ctx.lineTo(px(p), py(p))));
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = '#f7ead0';
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.fillStyle = '#ff5a3c';
  ctx.beginPath(); ctx.arc(px(track.points[0]), py(track.points[0]), 6, 0, Math.PI * 2); ctx.fill();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(' ');
  let line = '', lines = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines++;
      if (lines >= maxLines) return;
      line = word;
    } else line = test;
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
}

export function drawRaceHud(ctx, race, view, time) {
  race.buttons = [];
  const player = race.player;
  // Lap counter, top left — big enough to read at a glance, always.
  panel(ctx, 18, 16, 236, 104);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffd166';
  ctx.font = `bold 17px ${FONT}`;
  ctx.fillText('LAP', 38, 46);
  ctx.fillStyle = '#fff7e0';
  ctx.font = `900 52px ${FONT}`;
  ctx.fillText(`${Math.min(player.lap, LAPS)}`, 36, 98);
  ctx.font = `bold 28px ${FONT}`;
  ctx.fillStyle = 'rgba(255,247,224,0.65)';
  ctx.fillText(`/ ${LAPS}`, 92, 98);
  ctx.font = `bold 16px ${FONT}`;
  ctx.fillStyle = '#fde9c8';
  ctx.fillText(`⏱ ${formatTime(race.time)}`, 140, 52);
  ctx.fillText(`★ ${player.stars}`, 140, 78);
  const best = player.lapTimes.length ? Math.min(...player.lapTimes) : null;
  ctx.fillStyle = 'rgba(253,233,200,0.75)';
  ctx.font = `14px ${FONT}`;
  ctx.fillText(best ? `best ${formatTime(best)}` : 'best --:--.-', 140, 100);

  // Position, top right.
  panel(ctx, view.w - 254, 16, 236, 104);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd166';
  ctx.font = `bold 17px ${FONT}`;
  ctx.fillText('POSITION', view.w - 38, 46);
  ctx.fillStyle = player.place === 1 ? '#ffd166' : '#fff7e0';
  ctx.font = `900 56px ${FONT}`;
  ctx.fillText(ordinal(player.place), view.w - 104, 100);
  ctx.font = `bold 26px ${FONT}`;
  ctx.fillStyle = 'rgba(255,247,224,0.65)';
  ctx.fillText('/ 8', view.w - 38, 100);

  drawStandings(ctx, race, view);
  drawMinimap(ctx, race, view);
  drawItemSlot(ctx, race, view, time);
  drawSpeed(ctx, race, view);

  // Race progress ribbon along the top centre.
  const ribbonW = Math.min(520, view.w * 0.36);
  const rx = view.w / 2 - ribbonW / 2;
  ctx.fillStyle = 'rgba(10,14,34,0.75)';
  ctx.beginPath(); ctx.roundRect(rx, 18, ribbonW, 30, 15); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.4)';
  ctx.stroke();
  const total = race.track.samples.length * LAPS;
  for (const kart of race.karts) {
    const frac = Math.max(0, Math.min(1, (kart.progress + race.track.samples.length * 0.02) / total));
    const x = rx + 16 + frac * (ribbonW - 32);
    ctx.fillStyle = kart.racer.color;
    ctx.beginPath(); ctx.arc(x, 33, kart.racer.player ? 9 : 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff7e0'; ctx.lineWidth = kart.racer.player ? 3 : 1.5; ctx.stroke();
  }
  ctx.fillStyle = '#fff7e0';
  ctx.font = `bold 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('🏁', rx + ribbonW - 14, 38);

  if (race.banner && race.banner.until > time) drawBanner(ctx, race, view, time);
  if (race.phase === 'countdown') drawCountdown(ctx, race, view, time);
  if (race.phase === 'paused') drawPause(ctx, race, view);
  if (race.phase === 'finished') drawResults(ctx, race, view, time);
}

function drawStandings(ctx, race, view) {
  const x = view.w - 226, y = 132, w = 208, rowH = 27;
  panel(ctx, x, y, w, rowH * 8 + 16, 14);
  const order = [...race.karts].sort((a, b) => a.place - b.place);
  order.forEach((kart, i) => {
    const ry = y + 10 + i * rowH;
    if (kart.racer.player) {
      ctx.fillStyle = 'rgba(255,90,60,0.35)';
      ctx.beginPath(); ctx.roundRect(x + 6, ry, w - 12, rowH - 3, 8); ctx.fill();
    }
    ctx.fillStyle = kart.racer.color;
    ctx.beginPath(); ctx.arc(x + 24, ry + rowH / 2 - 1, 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff7e0'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#fff7e0';
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(`${i + 1}  ${kart.racer.short}`, x + 42, ry + rowH / 2);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(253,233,200,0.8)';
    ctx.font = `13px ${FONT}`;
    const leaderTotal = race.leader ? race.leader.progress - race.leader.startOffset : 0;
    const gapSec = race.leader ? ((leaderTotal - (kart.progress - kart.startOffset)) / race.track.samples.length) * 38 : 0;
    ctx.fillText(kart.finished ? formatTime(kart.finishTime) : i === 0 ? 'LEADER' : `-${gapSec.toFixed(1)}s`, x + w - 14, ry + rowH / 2);
  });
  ctx.textBaseline = 'alphabetic';
}

function drawMinimap(ctx, race, view) {
  const w = 218, h = 148, x = 18, y = view.h - h - 18;
  panel(ctx, x, y, w, h, 14);
  const samples = race.track.samples;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const s of samples) {
    minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
    minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
  }
  const scale = Math.min((w - 28) / (maxX - minX), (h - 28) / (maxY - minY));
  const ox = x + w / 2 - ((minX + maxX) / 2) * scale;
  const oy = y + h / 2 - ((minY + maxY) / 2) * scale;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(247,234,208,0.9)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  samples.forEach((s, i) => {
    const px = s.x * scale + ox, py = s.y * scale + oy;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath(); ctx.stroke();
  // Shortcut dashed on the map, once you know to look.
  ctx.strokeStyle = 'rgba(255,180,84,0.85)';
  ctx.lineWidth = 3;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(race.track.shortcut.a.x * scale + ox, race.track.shortcut.a.y * scale + oy);
  ctx.lineTo(race.track.shortcut.b.x * scale + ox, race.track.shortcut.b.y * scale + oy);
  ctx.stroke();
  ctx.setLineDash([]);
  for (const kart of race.karts) {
    ctx.fillStyle = kart.racer.color;
    ctx.beginPath();
    ctx.arc(kart.x * scale + ox, kart.y * scale + oy, kart.racer.player ? 7 : 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff7e0';
    ctx.lineWidth = kart.racer.player ? 2.6 : 1.4;
    ctx.stroke();
  }
  ctx.fillStyle = '#ffd166';
  ctx.font = `bold 13px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(race.track.def.name.toUpperCase(), x + 14, y + 20);
}

function drawItemSlot(ctx, race, view, time) {
  const player = race.player;
  const size = 118;
  const x = view.w - size - 22, y = view.h - size - 22;
  const ready = player.item && player.roulette <= 0;
  ctx.fillStyle = ready ? 'rgba(255,90,60,0.92)' : 'rgba(10,14,34,0.85)';
  ctx.beginPath(); ctx.roundRect(x, y, size, size, 20); ctx.fill();
  ctx.strokeStyle = ready ? '#ffd166' : 'rgba(255,209,102,0.55)';
  ctx.lineWidth = ready ? 4 : 2.5;
  ctx.stroke();
  ctx.textAlign = 'center';
  if (player.roulette > 0) {
    const ids = Object.keys(ITEMS);
    const shown = ids[Math.floor(time * 14) % ids.length];
    ctx.font = '52px sans-serif';
    ctx.fillText(ITEMS[shown].icon.split('🏮')[0] || '🎁', x + size / 2, y + 66);
    ctx.fillStyle = '#ffd166';
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillText('ROLLING…', x + size / 2, y + 98);
  } else if (player.item) {
    const item = ITEMS[player.item];
    ctx.font = player.item === 'triple' ? '34px sans-serif' : '54px sans-serif';
    ctx.fillText(item.icon, x + size / 2, y + 64);
    ctx.fillStyle = '#fff7e0';
    ctx.font = `900 ${item.name.length >= 12 ? 12 : 15}px ${FONT}`;
    ctx.fillText(item.name.toUpperCase(), x + size / 2, y + 92);
    ctx.font = `bold 13px ${FONT}`;
    ctx.fillStyle = '#ffe9c9';
    ctx.fillText(player.item === 'triple' ? `E / CLICK × ${player.itemCharges}` : 'PRESS E / CLICK', x + size / 2, y + 110);
  } else {
    ctx.font = '46px sans-serif';
    ctx.globalAlpha = 0.55;
    ctx.fillText('🎁', x + size / 2, y + 62);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(253,233,200,0.85)';
    ctx.font = `bold 14px ${FONT}`;
    ctx.fillText('GRAB A CRATE', x + size / 2, y + 94);
  }
  race.buttons.push({ id: 'item', x, y, w: size, h: size });
}

function drawSpeed(ctx, race, view) {
  const player = race.player;
  const kmh = Math.round(speedOf(player) * 0.32);
  const x = view.w / 2, y = view.h - 30;
  ctx.textAlign = 'center';
  ctx.fillStyle = player.boostTime > 0 ? '#ffb454' : '#fff7e0';
  ctx.font = `900 40px ${FONT}`;
  ctx.strokeStyle = 'rgba(10,14,34,0.8)';
  ctx.lineWidth = 6;
  ctx.strokeText(`${kmh}`, x - 34, y);
  ctx.fillText(`${kmh}`, x - 34, y);
  ctx.font = `bold 16px ${FONT}`;
  ctx.fillStyle = '#fde9c8';
  ctx.fillText('km/h', x + 34, y);
  if (player.drifting) {
    const label = player.driftTier >= 2 ? 'GOLD DRIFT — RELEASE!' : player.driftTier >= 1 ? 'BLUE DRIFT…' : 'DRIFTING…';
    ctx.fillStyle = player.driftTier >= 2 ? '#ffd166' : player.driftTier >= 1 ? '#7dd3fc' : '#fde9c8';
    ctx.font = `900 19px ${FONT}`;
    ctx.fillText(label, x, y - 46);
  } else if (player.boostTime > 0) {
    ctx.fillStyle = '#ffb454';
    ctx.font = `900 19px ${FONT}`;
    ctx.fillText('🔥 BOOST!', x, y - 46);
  } else if (player.offroad) {
    ctx.fillStyle = '#a7f3d0';
    ctx.font = `bold 16px ${FONT}`;
    ctx.fillText('OFF ROAD — back to the tarmac!', x, y - 46);
  }
}

function drawBanner(ctx, race, view, time) {
  const remain = race.banner.until - time;
  const alpha = Math.min(1, remain / 0.35, (race.banner.duration - remain) / 0.25 + 0.2);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  const y = view.h * 0.3;
  const bw = Math.min(780, view.w * 0.62);
  const bx = view.w / 2 - bw / 2;
  ctx.fillStyle = 'rgba(10,14,34,0.78)';
  ctx.beginPath(); ctx.roundRect(bx, y - 52, bw, 104, 20); ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff7e0';
  ctx.font = `900 54px ${FONT}`;
  ctx.fillText(race.banner.text, view.w / 2, y + 8);
  if (race.banner.sub) {
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillStyle = '#fde9c8';
    ctx.fillText(race.banner.sub, view.w / 2, y + 38);
  }
  ctx.restore();
}

function drawCountdown(ctx, race, view, time) {
  const n = Math.ceil(race.countdown);
  const frac = race.countdown - Math.floor(race.countdown);
  const scale = 1 + frac * 0.35;
  ctx.save();
  ctx.translate(view.w / 2, view.h * 0.42);
  ctx.scale(scale, scale);
  ctx.textAlign = 'center';
  ctx.font = `900 116px ${FONT}`;
  ctx.lineWidth = 14;
  ctx.strokeStyle = 'rgba(60,16,4,0.92)';
  const label = race.countdown <= 0 ? 'GO!' : String(n);
  ctx.strokeText(label, 0, 50);
  ctx.fillStyle = race.countdown <= 0 ? '#4ade80' : '#ffd166';
  ctx.fillText(label, 0, 50);
  ctx.restore();
  // Start lights.
  const lights = race.countdown > 2 ? 1 : race.countdown > 1 ? 2 : race.countdown > 0 ? 3 : 3;
  panel(ctx, view.w / 2 - 96, view.h * 0.42 + 86, 192, 58, 16);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = race.countdown <= 0 ? '#4ade80' : i < lights ? '#ef4444' : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.arc(view.w / 2 - 56 + i * 56, view.h * 0.42 + 115, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,247,224,0.7)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  ctx.fillStyle = '#fde9c8';
  ctx.font = `bold 18px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('Hold W… and GO on green!', view.w / 2, view.h * 0.42 + 176);
  void time;
}

function drawPause(ctx, race, view) {
  ctx.fillStyle = 'rgba(8,10,30,0.62)';
  ctx.fillRect(0, 0, view.w, view.h);
  const w = 430, h = 330, x = view.w / 2 - w / 2, y = view.h / 2 - h / 2;
  panel(ctx, x, y, w, h, 22);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = `900 44px ${FONT}`;
  ctx.fillText('⏸ PAUSED', view.w / 2, y + 70);
  button(ctx, race, 'resume', x + 55, y + 104, w - 110, 56, 'RESUME  (P)', { active: true });
  button(ctx, race, 'restart', x + 55, y + 174, w - 110, 56, 'RESTART RACE  (R)');
  button(ctx, race, 'menu', x + 55, y + 244, w - 110, 56, 'BACK TO MENU');
}

function drawResults(ctx, race, view, time) {
  const player = race.player;
  const won = player.place === 1;
  ctx.fillStyle = 'rgba(8,10,30,0.45)';
  ctx.fillRect(0, 0, view.w, view.h);
  const w = 560, h = 560;
  const x = view.w / 2 - w / 2, y = Math.max(24, view.h / 2 - h / 2);
  panel(ctx, x, y, w, h, 24);
  ctx.textAlign = 'center';
  ctx.font = '64px sans-serif';
  ctx.fillText(won ? '🏆' : player.place <= 3 ? '🥈' : '🏁', view.w / 2, y + 82);
  ctx.fillStyle = won ? '#ffd166' : '#fff7e0';
  ctx.font = `900 52px ${FONT}`;
  ctx.fillText(won ? 'YOU WIN!' : `FINISHED ${ordinal(player.place).toUpperCase()}`, view.w / 2, y + 142);
  ctx.font = `bold 19px ${FONT}`;
  ctx.fillStyle = '#fde9c8';
  const best = player.lapTimes.length ? Math.min(...player.lapTimes) : null;
  ctx.fillText(
    `${race.track.def.name} · ${formatTime(player.finishTime)} · best lap ${best ? formatTime(best) : '--'} · ★ ${player.stars}`,
    view.w / 2, y + 174,
  );
  const order = [...race.karts].sort((a, b) => a.place - b.place);
  order.forEach((kart, i) => {
    const ry = y + 196 + i * 34;
    if (kart.racer.player) {
      ctx.fillStyle = 'rgba(255,90,60,0.4)';
      ctx.beginPath(); ctx.roundRect(x + 34, ry - 4, w - 68, 32, 10); ctx.fill();
    }
    ctx.fillStyle = kart.racer.color;
    ctx.beginPath(); ctx.arc(x + 72, ry + 12, 10, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff7e0'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff7e0';
    ctx.font = `bold 19px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}.  ${kart.racer.name}`, x + 98, ry + 19);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(253,233,200,0.9)';
    ctx.fillText(kart.finished ? formatTime(kart.finishTime) : 'racing…', x + w - 52, ry + 19);
  });
  button(ctx, race, 'again', x + 44, y + h - 78, (w - 104) / 2, 56, '🏁 RACE AGAIN', { active: true, size: 19 });
  button(ctx, race, 'menu', x + w / 2 + 8, y + h - 78, (w - 104) / 2, 56, 'MENU', { size: 19 });
  void time;
}
