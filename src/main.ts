import './style.css';
import { BUGS, CELL, COLS, Game, H as WH, MAPS, ROWS, TOWERS, TOWER_KINDS, W as WW, WAVES, type Bug, type BugKind, type Tower, type TowerKind } from './engine';
import { getPrefs, setBusy, setMusic, setSfx, sfx, unlock } from './audio';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const cv = $<HTMLCanvasElement>('scene');
const mainG = cv.getContext('2d')!;
let g = mainG;   // drawing helpers draw on g; the gadget buttons borrow it for their little pictures
const K = 'tower-defense';
const stars = (i: number) => Number(localStorage.getItem(`${K}.stars.${i}`) || 0);
const bestWave = (i: number) => Number(localStorage.getItem(`${K}.wave.${i}`) || 0);

let mapIdx = 0;
let game = new Game(MAPS[0]);
let state: 'menu' | 'play' | 'paused' | 'over' = 'menu';
let fast = false;
let pick: TowerKind | null = 'squirt';
let selected: Tower | null = null;
let cursor = { cx: 7, cy: 4, show: false };
let hover: { cx: number; cy: number } | null = null;
let last = performance.now(), time = 0;
// effects
const fx: { kind: 'ring' | 'zap' | 'splash' | 'text' | 'puff'; x: number; y: number; r?: number; pts?: [number, number][]; text?: string; color?: string; age: number; max: number }[] = [];
let deco: { cx: number; cy: number; kind: number }[] = [];

// ---------- layout (the board turns sideways on tall screens) ----------
let W = 0, H = 0, S = 1, ox = 0, oy = 0, rot = false, dpr = 1;
function resize() {
  dpr = Math.min(2, devicePixelRatio || 1);
  W = innerWidth; H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  cv.style.width = `${W}px`; cv.style.height = `${H}px`;
  rot = H > W * 1.15;
  // leave room for the gadget bar (measured when it's showing)
  const bar = document.getElementById('bar');
  const top = 56, bottom = bar && !bar.hidden ? innerHeight - bar.getBoundingClientRect().top + 8 : (H < 520 ? 64 : 84);
  if (rot) { S = Math.min((W - 12) / WH, (H - top - bottom) / WW); ox = (W - WH * S) / 2; oy = top + (H - top - bottom - WW * S) / 2; }
  else { S = Math.min((W - 16) / WW, (H - top - bottom) / WH); ox = (W - WW * S) / 2; oy = top + (H - top - bottom - WH * S) / 2; }
}
addEventListener('resize', resize); resize();
function toWorld(sx: number, sy: number) {
  return rot ? { x: (sy - oy) / S, y: (ox + WH * S - sx) / S } : { x: (sx - ox) / S, y: (sy - oy) / S };
}
function worldTransform() {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (rot) { g.translate(ox + WH * S, oy); g.rotate(Math.PI / 2); g.scale(S, S); }
  else { g.translate(ox, oy); g.scale(S, S); }
}
/** Draw text upright even when the board is turned. */
function uprightText(text: string, x: number, y: number) {
  g.save(); g.translate(x, y); if (rot) g.rotate(-Math.PI / 2); g.fillText(text, 0, 0); g.restore();
}

// ---------- drawing ----------
function rr(x: number, y: number, w: number, h: number, r: number) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function drawBoard() {
  for (let cy = 0; cy < ROWS; cy++) for (let cx = 0; cx < COLS; cx++) {
    g.fillStyle = (cx + cy) % 2 ? '#7cc45a' : '#74bb52'; g.fillRect(cx * CELL, cy * CELL, CELL, CELL);
  }
  for (const d of deco) {
    if (game.towerAt(d.cx, d.cy)) continue;
    const x = (d.cx + 0.5) * CELL, y = (d.cy + 0.5) * CELL;
    if (d.kind < 3) {
      const col = ['#ff8ac8', '#fff36a', '#ffffff'][d.kind];
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; g.fillStyle = col; g.beginPath(); g.arc(x + 10 + Math.cos(a) * 4, y - 8 + Math.sin(a) * 4, 3, 0, 7); g.fill(); }
      g.fillStyle = '#ffb030'; g.beginPath(); g.arc(x + 10, y - 8, 2.2, 0, 7); g.fill();
    } else if (d.kind === 3) { g.fillStyle = '#9aa0a0'; g.beginPath(); g.ellipse(x - 8, y + 10, 7, 5, 0, 0, 7); g.fill(); g.fillStyle = '#b8bebe'; g.beginPath(); g.ellipse(x - 9, y + 8, 4, 2.5, 0, 0, 7); g.fill(); }
    else { g.strokeStyle = '#5a9c3e'; g.lineWidth = 2; for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(x + i * 4, y + 14); g.lineTo(x + i * 6, y + 4); g.stroke(); } }
  }
  // the path
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = '#b08a55'; g.lineWidth = CELL * 0.92; g.beginPath(); game.path.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.stroke();
  g.strokeStyle = '#d6b07a'; g.lineWidth = CELL * 0.76; g.stroke();
  g.strokeStyle = 'rgba(160, 120, 70, .35)'; g.lineWidth = 2; g.setLineDash([3, 9]); g.stroke(); g.setLineDash([]);
  // anthill at the start, basket at the end
  const s = game.path[0], e = game.path[game.path.length - 1];
  const sx = Math.max(16, s.x), ex = Math.min(WW - 22, e.x);
  g.fillStyle = '#8a5a32'; g.beginPath(); g.ellipse(sx, s.y + 6, 22, 14, 0, Math.PI, 0); g.fill();
  g.fillStyle = '#3a2410'; g.beginPath(); g.ellipse(sx, s.y - 2, 6, 3.5, 0, 0, 7); g.fill();
  g.fillStyle = '#c8873a'; rr(ex - 20, e.y - 12, 40, 26, 6); g.fill();
  g.strokeStyle = '#8a5520'; g.lineWidth = 2;
  for (let i = -14; i <= 14; i += 7) { g.beginPath(); g.moveTo(ex + i, e.y - 12); g.lineTo(ex + i, e.y + 14); g.stroke(); }
  g.strokeStyle = '#8a5520'; g.lineWidth = 3; g.beginPath(); g.arc(ex, e.y - 12, 14, Math.PI, 0); g.stroke();
  g.fillStyle = '#e8453c'; g.fillRect(ex - 20, e.y - 4, 40, 6); g.fillStyle = '#fff'; for (let i = -18; i < 20; i += 8) g.fillRect(ex + i, e.y - 4, 4, 6);
}
const TOWER_COL: Record<TowerKind, string> = { squirt: '#3fa0e8', catapult: '#9a6a3a', honey: '#f2b02a', zapper: '#9a6ae0' };
function drawTower(kind: TowerKind, level: number, x: number, y: number, aim: number, scale = 1, flash = 0) {
  g.save(); g.translate(x, y); g.scale(scale, scale);
  g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.ellipse(2, 6, 18, 12, 0, 0, 7); g.fill();
  g.fillStyle = '#8f9488'; g.beginPath(); g.arc(0, 0, 17, 0, 7); g.fill();
  g.fillStyle = '#a9ae9f'; g.beginPath(); g.arc(-2, -2, 14, 0, 7); g.fill();
  switch (kind) {
    case 'squirt':
      g.save(); g.rotate(aim); g.fillStyle = '#2a6aa8'; rr(0, -4, 20, 8, 3); g.fill(); g.restore();
      g.fillStyle = TOWER_COL.squirt; g.beginPath(); g.arc(0, 0, 10, 0, 7); g.fill();
      g.fillStyle = '#bfe6ff'; g.beginPath(); g.arc(-3, -3, 3.5, 0, 7); g.fill();
      break;
    case 'catapult':
      g.save(); g.rotate(aim); g.fillStyle = '#6a4220'; g.fillRect(-12, -9, 24, 4); g.fillRect(-12, 5, 24, 4);
      g.fillStyle = '#9a6a3a'; rr(-6, -3, 22, 6, 2); g.fill(); g.fillStyle = '#777'; g.beginPath(); g.arc(14, 0, 5, 0, 7); g.fill(); g.restore();
      break;
    case 'honey':
      g.fillStyle = '#c47a1a'; g.beginPath(); g.ellipse(0, 2, 12, 11, 0, 0, 7); g.fill();
      g.fillStyle = TOWER_COL.honey; g.beginPath(); g.ellipse(0, -7, 10, 4, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,240,180,.7)'; g.fillRect(-6, 0, 12, 5);
      break;
    case 'zapper':
      g.fillStyle = '#5a3a9a'; rr(-8, -10, 16, 20, 4); g.fill();
      g.fillStyle = `rgba(200, 160, 255, ${0.6 + 0.4 * Math.sin(time * 8 + x)})`; rr(-5, -7, 10, 14, 3); g.fill();
      g.strokeStyle = '#e0d0ff'; g.lineWidth = 1.5; for (let i = -3; i <= 3; i += 3) { g.beginPath(); g.moveTo(i, -7); g.lineTo(i, 7); g.stroke(); }
      break;
  }
  if (flash > 0) { g.fillStyle = `rgba(255,255,255,${flash})`; g.beginPath(); g.arc(0, 0, 17, 0, 7); g.fill(); }
  for (let i = 0; i < level; i++) { g.fillStyle = '#ffe066'; g.strokeStyle = '#8a6a10'; g.lineWidth = 1; g.beginPath(); g.arc(-6 + i * 12, 15, 3.5, 0, 7); g.fill(); g.stroke(); }
  g.restore();
}
function drawBug(b: Bug) {
  const k = b.kind, wob = Math.sin(time * 18 + b.id) * 1.5;
  // which way is it walking?
  const ahead = game.at(b.d + 4), a = Math.atan2(ahead.y - b.y, ahead.x - b.x);
  g.save(); g.translate(b.x, b.y); g.rotate(a);
  if (b.hitFlash > 0) g.filter = 'brightness(2)';
  const shade = (c: string) => (b.slow > 0 ? '#c8a020' : c);
  switch (k) {
    case 'ant':
      g.strokeStyle = '#2a1a10'; g.lineWidth = 1.5;
      for (const s of [-1, 1]) for (const lx of [-3, 1, 5]) { g.beginPath(); g.moveTo(lx, 0); g.lineTo(lx + wob * s, 7 * s); g.stroke(); }
      g.fillStyle = shade('#3a2214'); for (const [x, r] of [[-7, 4.5], [0, 3.5], [6, 4]]) { g.beginPath(); g.arc(x, 0, r, 0, 7); g.fill(); }
      break;
    case 'beetle':
      g.strokeStyle = '#1a1a1a'; g.lineWidth = 2;
      for (const s of [-1, 1]) for (const lx of [-5, 0, 5]) { g.beginPath(); g.moveTo(lx, 0); g.lineTo(lx + wob * s, 11 * s); g.stroke(); }
      g.fillStyle = shade('#2e7a6a'); g.beginPath(); g.ellipse(-1, 0, 11, 9, 0, 0, 7); g.fill();
      g.fillStyle = '#1a1a1a'; g.beginPath(); g.arc(10, 0, 4.5, 0, 7); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-11, 0); g.lineTo(9, 0); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(-3, -4, 4, 2, 0, 0, 7); g.fill();
      break;
    case 'snail':
      g.fillStyle = shade('#d8c08a'); rr(-12, 2, 26, 7, 4); g.fill();
      g.strokeStyle = '#d8c08a'; g.lineWidth = 2; g.beginPath(); g.moveTo(12, 3); g.lineTo(16, -4); g.moveTo(10, 3); g.lineTo(12, -5); g.stroke();
      g.fillStyle = '#b4643a'; g.beginPath(); g.arc(-2, -2, 10, 0, 7); g.fill();
      g.strokeStyle = '#7a3a1a'; g.lineWidth = 2; g.beginPath(); for (let i = 0; i < 30; i++) { const t = i / 30 * Math.PI * 4; g.lineTo(-2 + Math.cos(t) * t * 0.7, -2 + Math.sin(t) * t * 0.7); } g.stroke();
      break;
    case 'wasp':
      g.fillStyle = 'rgba(220,240,255,.7)'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(-1, 6 * s + wob * s, 7, 3.5, 0.4 * s, 0, 7); g.fill(); }
      g.fillStyle = shade('#f2c020'); g.beginPath(); g.ellipse(-3, 0, 8, 5, 0, 0, 7); g.fill();
      g.fillStyle = '#222'; g.fillRect(-6, -5, 2.5, 10); g.fillRect(-1, -5, 2.5, 10); g.beginPath(); g.arc(7, 0, 3.5, 0, 7); g.fill();
      break;
    case 'queen':
      g.strokeStyle = '#1a1a1a'; g.lineWidth = 3;
      for (const s of [-1, 1]) for (const lx of [-9, 0, 9]) { g.beginPath(); g.moveTo(lx, 0); g.lineTo(lx + wob * s, 19 * s); g.stroke(); }
      g.fillStyle = shade('#7a3ab4'); g.beginPath(); g.ellipse(-2, 0, 19, 15, 0, 0, 7); g.fill();
      g.fillStyle = '#2a1a3a'; g.beginPath(); g.arc(17, 0, 7, 0, 7); g.fill();
      g.fillStyle = '#ffd040'; g.beginPath(); g.moveTo(14, -6); g.lineTo(16, -12); g.lineTo(18, -7); g.lineTo(21, -12); g.lineTo(21, -5); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 2; g.beginPath(); g.moveTo(-21, 0); g.lineTo(13, 0); g.stroke();
      break;
  }
  g.filter = 'none';
  g.restore();
  if (b.hp < b.maxHp) {
    const w = k === 'queen' ? 40 : 22, y = b.y - (k === 'queen' ? 24 : 15);
    g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(b.x - w / 2, y, w, 4);
    g.fillStyle = b.hp / b.maxHp > 0.5 ? '#6ad04a' : b.hp / b.maxHp > 0.25 ? '#f2c020' : '#e8453c'; g.fillRect(b.x - w / 2, y, w * Math.max(0, b.hp / b.maxHp), 4);
  }
}
function draw() {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#2f4a26'; g.fillRect(0, 0, W, H);
  worldTransform();
  drawBoard();
  // ghost of the gadget about to be built, and range circles
  const spot = state === 'play' ? (hover ?? (cursor.show ? cursor : null)) : null;
  if (selected) ring((selected.cx + 0.5) * CELL, (selected.cy + 0.5) * CELL, TOWERS[selected.kind].levels[selected.level].range * CELL, 'rgba(255,255,255,.18)', 'rgba(255,255,255,.7)');
  if (spot && !selected) {
    const x = (spot.cx + 0.5) * CELL, y = (spot.cy + 0.5) * CELL, tw = game.towerAt(spot.cx, spot.cy);
    if (tw) { g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 3; g.strokeRect(spot.cx * CELL + 2, spot.cy * CELL + 2, CELL - 4, CELL - 4); }
    else if (pick) {
      const ok = game.canBuild(spot.cx, spot.cy) && game.coins >= TOWERS[pick].levels[0].cost;
      ring(x, y, TOWERS[pick].levels[0].range * CELL, ok ? 'rgba(255,255,255,.15)' : 'rgba(255,80,80,.12)', ok ? 'rgba(255,255,255,.6)' : 'rgba(255,90,90,.6)');
      g.globalAlpha = 0.6; if (game.canBuild(spot.cx, spot.cy)) drawTower(pick, 0, x, y, 0); g.globalAlpha = 1;
      if (!game.canBuild(spot.cx, spot.cy)) { g.strokeStyle = 'rgba(255,90,90,.9)'; g.lineWidth = 3; g.strokeRect(spot.cx * CELL + 2, spot.cy * CELL + 2, CELL - 4, CELL - 4); }
    }
  }
  for (const t of game.towers) drawTower(t.kind, t.level, (t.cx + 0.5) * CELL, (t.cy + 0.5) * CELL, t.aim);
  for (const b of game.bugs) drawBug(b);
  for (const s of game.shots) {
    if (s.kind === 'squirt') { g.fillStyle = '#7fd0ff'; g.beginPath(); g.arc(s.x, s.y, 4, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(s.x - 1, s.y - 1, 1.5, 0, 7); g.fill(); }
    else { const k = s.t / s.dur, lift = Math.sin(k * Math.PI) * 30; g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.arc(s.x, s.y, 5, 0, 7); g.fill(); g.fillStyle = '#8a8a8a'; g.beginPath(); g.arc(s.x, s.y - lift, 6, 0, 7); g.fill(); }
  }
  for (const f of fx) {
    const k = f.age / f.max;
    if (f.kind === 'ring') { g.strokeStyle = `rgba(255, 200, 60, ${0.6 * (1 - k)})`; g.lineWidth = 4; g.beginPath(); g.arc(f.x, f.y, f.r! * (0.4 + 0.6 * k), 0, 7); g.stroke(); }
    else if (f.kind === 'splash') { g.strokeStyle = `rgba(160, 140, 110, ${0.7 * (1 - k)})`; g.lineWidth = 3; g.beginPath(); g.arc(f.x, f.y, f.r! * k, 0, 7); g.stroke(); }
    else if (f.kind === 'puff') { g.fillStyle = `rgba(${f.color}, ${1 - k})`; for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.beginPath(); g.arc(f.x + Math.cos(a) * 14 * k, f.y + Math.sin(a) * 14 * k, 3 * (1 - k) + 1, 0, 7); g.fill(); } }
    else if (f.kind === 'zap') {
      g.strokeStyle = `rgba(220, 190, 255, ${1 - k})`; g.lineWidth = 3; g.shadowColor = '#b080ff'; g.shadowBlur = 10;
      g.beginPath(); f.pts!.forEach(([x, y], i) => { if (!i) g.moveTo(x, y); else { const [px, py] = f.pts![i - 1]; g.lineTo((px + x) / 2 + (Math.random() - 0.5) * 12, (py + y) / 2 + (Math.random() - 0.5) * 12); g.lineTo(x, y); } }); g.stroke();
      g.shadowBlur = 0;
    } else if (f.kind === 'text') {
      g.globalAlpha = 1 - k; g.fillStyle = f.color ?? '#ffe066'; g.font = '800 14px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      uprightText(f.text!, f.x, f.y - k * 24); g.globalAlpha = 1;
    }
  }
  // the keyboard cursor
  if (state === 'play' && cursor.show && !hover) { g.strokeStyle = '#ffe066'; g.lineWidth = 3; g.setLineDash([6, 4]); g.strokeRect(cursor.cx * CELL + 3, cursor.cy * CELL + 3, CELL - 6, CELL - 6); g.setLineDash([]); }
  if (state === 'play' && game.wave === 0 && !game.waveRunning) {
    g.fillStyle = 'rgba(0,0,0,.45)'; g.font = '800 18px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const msg = game.towers.length ? 'Ready? Press ▶ Wave!' : 'Pick a gadget below, then tap the grass';
    g.save(); g.translate(WW / 2, WH / 2); if (rot) g.rotate(-Math.PI / 2);
    const w = g.measureText(msg).width + 28; rr(-w / 2, -18, w, 36, 18); g.fill(); g.fillStyle = '#fff'; g.fillText(msg, 0, 1); g.restore();
  }
}
function ring(x: number, y: number, r: number, fill: string, stroke: string) {
  g.fillStyle = fill; g.strokeStyle = stroke; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke();
}

// ---------- loop ----------
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
  time += dt;
  for (const f of fx) f.age += dt;
  for (let i = fx.length - 1; i >= 0; i--) if (fx[i].age > fx[i].max) fx.splice(i, 1);
  if (state === 'play') {
    const n = fast ? 2 : 1;
    for (let i = 0; i < n && state === 'play'; i++) { game.step(dt); handle(); }
    hud();
  }
  draw();
}
requestAnimationFrame(frame);

const BUG_PUFF: Record<BugKind, string> = { ant: '60,40,30', beetle: '46,122,106', snail: '180,100,58', wasp: '242,192,32', queen: '122,58,180' };
function handle() {
  for (const e of game.drain()) {
    switch (e.type) {
      case 'shoot': sfx(e.kind === 'squirt' ? 'squirt' : 'catapult'); break;
      case 'hit':
        if (e.kind === 'honey') { fx.push({ kind: 'ring', x: e.x, y: e.y, r: e.r, age: 0, max: 0.6 }); sfx('honey'); }
        else if (e.kind === 'catapult') { fx.push({ kind: 'splash', x: e.x, y: e.y, r: e.r, age: 0, max: 0.35 }); sfx('splat'); }
        else fx.push({ kind: 'puff', x: e.x, y: e.y, color: '127,208,255', age: 0, max: 0.25 });
        break;
      case 'zap': fx.push({ kind: 'zap', x: 0, y: 0, pts: e.points, age: 0, max: 0.25 }); sfx('zap'); break;
      case 'pop': fx.push({ kind: 'puff', x: e.x, y: e.y, color: BUG_PUFF[e.bug], age: 0, max: 0.4 }); fx.push({ kind: 'text', x: e.x, y: e.y - 10, text: `+${e.reward}`, age: 0, max: 0.8 }); sfx('pop'); break;
      case 'leak': sfx('leak'); banner(e.bug === 'queen' ? 'The Queen ate 5 slices!' : `${BUGS[e.bug].name} ate a slice!`); break;
      case 'wave': sfx('wave'); banner(game.wave % 5 === 0 ? `Wave ${e.n}: the Queen Beetle!` : `Wave ${e.n}`); break;
      case 'waveClear': if (e.n < WAVES) { sfx('clear'); banner(`Wave ${e.n} cleared! +${e.bonus} 🪙`); } break;
      case 'win': endGame(true); break;
      case 'lose': endGame(false); break;
    }
  }
}
function hud() {
  $('lives').textContent = String(game.lives);
  $('lives-pill').classList.toggle('lives-low', game.lives <= 5);
  $('coins').textContent = String(game.coins);
  $('wave').textContent = String(game.wave);
  ($('next') as HTMLButtonElement).disabled = game.over || game.wave >= WAVES || game.spawning;
  for (const b of document.querySelectorAll<HTMLElement>('.tw')) b.classList.toggle('poor', game.coins < TOWERS[b.dataset.kind as TowerKind].levels[0].cost);
  if (selected) towerPanel();
}
function banner(text: string) { const b = $('banner'); b.textContent = text; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); }

// ---------- actions ----------
function tapCell(cx: number, cy: number) {
  if (state !== 'play' || cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) return;
  const tw = game.towerAt(cx, cy);
  if (tw) { selected = selected === tw ? null : tw; sfx('click'); towerPanel(); return; }
  if (selected) { selected = null; towerPanel(); return; }
  if (!pick) return;
  if (!game.canBuild(cx, cy)) { sfx('nope'); banner("Can't build there"); return; }
  if (game.coins < TOWERS[pick].levels[0].cost) { sfx('nope'); banner('Not enough coins'); return; }
  game.build(pick, cx, cy); sfx('build');
  fx.push({ kind: 'puff', x: (cx + 0.5) * CELL, y: (cy + 0.5) * CELL, color: '255,255,255', age: 0, max: 0.35 });
  hud();
}
function choose(kind: TowerKind) { pick = kind; selected = null; towerPanel(); syncBar(); }
function upgrade() {
  if (!selected) return;
  const cost = game.upgradeCost(selected);
  if (cost !== null && game.coins < cost) { sfx('nope'); banner('Not enough coins'); return; }
  if (game.upgrade(selected)) { sfx('upgrade'); fx.push({ kind: 'text', x: (selected.cx + 0.5) * CELL, y: selected.cy * CELL, text: 'Upgraded!', color: '#fff', age: 0, max: 0.9 }); }
  else sfx('nope');
  towerPanel(); hud();
}
function sell() {
  if (!selected) return;
  const v = game.sellValue(selected), t = selected;
  game.sell(t); sfx('sell');
  fx.push({ kind: 'text', x: (t.cx + 0.5) * CELL, y: t.cy * CELL, text: `+${v}`, age: 0, max: 0.8 });
  selected = null; towerPanel(); hud();
}
function nextWave() { if (state === 'play' && game.startWave()) hud(); }
function towerPanel() {
  const p = $('tower-panel');
  if (!selected || state !== 'play') { p.hidden = true; return; }
  p.hidden = false;
  const T = TOWERS[selected.kind], S = T.levels[selected.level], up = game.upgradeCost(selected);
  $('tp-name').textContent = `${T.name} · level ${selected.level + 1}`;
  const stat = (s: typeof S) => selected!.kind === 'honey' ? `slows ${Math.round(s.slow * 100)}%, range ${s.range}` : selected!.kind === 'zapper' ? `${s.damage} damage, jumps ${s.chain} bugs` : `${s.damage} damage${s.splash ? ' splash' : ''}, range ${s.range}`;
  const armorNote = selected.kind === 'squirt' ? ' Shelled bugs shrug off small hits.' : '';
  $('tp-info').textContent = up === null ? `${stat(S)}. Fully upgraded!${armorNote}` : `${stat(S)} → next: ${stat(T.levels[selected.level + 1])}.${armorNote}`;
  const ub = $<HTMLButtonElement>('tp-up');
  ub.textContent = up === null ? 'Max level' : `Upgrade 🪙${up}`;
  ub.disabled = up === null;
  ub.classList.toggle('cant', up !== null && game.coins < up);
  $('tp-sell').textContent = `Sell +${game.sellValue(selected)}`;
}
function syncBar() { for (const b of document.querySelectorAll<HTMLElement>('.tw')) b.setAttribute('aria-pressed', String(b.dataset.kind === pick)); }
function buildBar() {
  const bar = $('bar'); bar.innerHTML = '';
  TOWER_KINDS.forEach((k, i) => {
    const b = document.createElement('button');
    b.className = 'tw'; b.type = 'button'; b.dataset.kind = k; b.title = TOWERS[k].blurb;
    b.innerHTML = `<canvas width="68" height="68"></canvas><b>${TOWERS[k].name}</b><em>🪙${TOWERS[k].levels[0].cost}</em><kbd>${i + 1}</kbd>`;
    b.addEventListener('click', () => { unlock(); sfx('click'); choose(k); });
    bar.appendChild(b);
    // a little picture of the gadget
    const cg = b.querySelector('canvas')!.getContext('2d')!;
    g = cg; cg.setTransform(2, 0, 0, 2, 0, 0); drawTower(k, 0, 17, 15, -0.6, 0.85); g = mainG;
  });
  syncBar();
}
// ---------- flow ----------
function start(i = mapIdx) {
  mapIdx = i;
  game = new Game(MAPS[i]);
  // a few flowers and stones on the grass
  deco = [];
  let s = (i + 1) * 9973;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let cy = 0; cy < ROWS; cy++) for (let cx = 0; cx < COLS; cx++) if (game.canBuild(cx, cy) && r() < 0.22) deco.push({ cx, cy, kind: Math.floor(r() * 5) });
  state = 'play'; fast = false; selected = null; pick = 'squirt'; fx.length = 0;
  $('speed').classList.remove('on'); $('speed').setAttribute('aria-pressed', 'false');
  hideAll();
  $('hud').hidden = false; $('bar').hidden = false;
  resize();
  syncBar(); towerPanel();
  setBusy(true);
  banner(MAPS[i].name);
  last = performance.now();
  hud();
}
function endGame(won: boolean) {
  state = 'over'; setBusy(false); selected = null; towerPanel();
  const st = game.stars, prevStars = stars(mapIdx), prevWave = bestWave(mapIdx);
  if (st > prevStars) localStorage.setItem(`${K}.stars.${mapIdx}`, String(st));
  const reached = won ? WAVES : Math.max(0, game.wave - 1);
  if (reached > prevWave) localStorage.setItem(`${K}.wave.${mapIdx}`, String(reached));
  sfx(won ? 'win' : 'lose');
  setTimeout(() => {
    $('end-title').textContent = won ? 'Picnic saved!' : 'The bugs ate the picnic!';
    $('end-score').innerHTML = won ? '★'.repeat(st) + '<i>' + '★'.repeat(3 - st) + '</i>' : '';
    $('end-text').innerHTML = won
      ? `${MAPS[mapIdx].name}: all ${WAVES} waves stopped with ${game.lives} slice${game.lives === 1 ? '' : 's'} left. ${game.popped} bugs popped.<br>${st > prevStars && prevStars ? 'New best!' : st === 3 ? 'Perfect picnic!' : 'Keep 18 slices for 3 stars.'}`
      : `${MAPS[mapIdx].name}: you held out until wave ${game.wave}. ${game.popped} bugs popped.<br>Tip: catapults are great on corners, and honey slows big groups.`;
    $('end-primary').textContent = won ? 'Play again' : 'Try again';
    $('bar').hidden = true;
    show('end');
  }, 900);
}
function pause() { if (state !== 'play') return; state = 'paused'; setBusy(false); show('paused'); }
function resume() { if (state !== 'paused') return; state = 'play'; setBusy(true); hideAll(); last = performance.now(); }

// ---------- overlays ----------
const OVERLAYS = ['menu', 'how', 'paused', 'end'];
function show(id: string) {
  for (const o of OVERLAYS) $(o).hidden = o !== id;
  if (id === 'end') (document.activeElement as HTMLElement | null)?.blur();
  else ($(id).querySelector('button') as HTMLElement | null)?.focus({ preventScroll: true });
}
function hideAll() { for (const o of OVERLAYS) $(o).hidden = true; }
function syncToggles() {
  const p = getPrefs();
  $('music-btn').setAttribute('aria-pressed', String(p.music)); $('music-btn').textContent = `♪ Music: ${p.music ? 'On' : 'Off'}`;
  $('sfx-btn').setAttribute('aria-pressed', String(p.sfx)); $('sfx-btn').textContent = `🔊 Sound: ${p.sfx ? 'On' : 'Off'}`;
}
function openMenu() {
  state = 'menu'; setBusy(false); selected = null;
  $('hud').hidden = true; $('bar').hidden = true; $('tower-panel').hidden = true;
  game = new Game(MAPS[0]); deco = [];
  $('maps').innerHTML = MAPS.map((m, i) => {
    const st = stars(i), bw = bestWave(i);
    return `<button class="map-btn" type="button" data-map="${i}"><b>${m.name}</b><span class="st">${'★'.repeat(st)}<i>${'★'.repeat(3 - st)}</i></span><em>${bw ? (bw >= WAVES ? 'Cleared' : `Best: wave ${bw}`) : 'Not played'}</em></button>`;
  }).join('');
  const total = MAPS.reduce((n, _, i) => n + stars(i), 0);
  $('records').textContent = total ? `Stars ${total}/9` : '';
  syncToggles();
  show('menu');
}
$('maps').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest('[data-map]') as HTMLElement | null; if (!b) return;
  unlock(); sfx('click'); start(Number(b.dataset.map));
});

const click = (id: string, fn: () => void) => $(id).addEventListener('click', () => { unlock(); sfx('click'); fn(); });
click('how-btn', () => show('how'));
click('how-close', () => { localStorage.setItem(`${K}.seenHow`, '1'); openMenu(); });
click('pause', pause);
click('resume', resume);
click('restart', () => start());
click('quit', openMenu);
click('end-primary', () => start());
click('end-secondary', openMenu);
click('next', nextWave);
click('speed', () => { fast = !fast; $('speed').classList.toggle('on', fast); $('speed').setAttribute('aria-pressed', String(fast)); });
click('tp-close', () => { selected = null; towerPanel(); });
$('tp-up').addEventListener('click', () => { unlock(); upgrade(); });
$('tp-sell').addEventListener('click', () => { unlock(); sell(); });
$('music-btn').addEventListener('click', () => { unlock(); setMusic(!getPrefs().music); syncToggles(); });
$('sfx-btn').addEventListener('click', () => { unlock(); setSfx(!getPrefs().sfx); syncToggles(); sfx('click'); });

// pointer: hover shows a preview on desktop, tap builds / selects
function cellAt(e: PointerEvent) { const p = toWorld(e.clientX, e.clientY); return { cx: Math.floor(p.x / CELL), cy: Math.floor(p.y / CELL) }; }
cv.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { const c = cellAt(e); hover = c.cx >= 0 && c.cy >= 0 && c.cx < COLS && c.cy < ROWS ? c : null; } });
cv.addEventListener('pointerleave', () => { hover = null; });
cv.addEventListener('pointerdown', e => { unlock(); const c = cellAt(e); cursor.show = false; tapCell(c.cx, c.cy); });

// keyboard
addEventListener('keydown', e => {
  unlock();
  const k = e.key.toLowerCase();
  if (state === 'play') {
    const moves: Record<string, [number, number]> = rot
      ? { arrowright: [0, -1], arrowleft: [0, 1], arrowdown: [1, 0], arrowup: [-1, 0] }
      : { arrowright: [1, 0], arrowleft: [-1, 0], arrowdown: [0, 1], arrowup: [0, -1] };
    if (k in moves) {
      e.preventDefault(); hover = null;
      if (cursor.show) { cursor.cx = Math.max(0, Math.min(COLS - 1, cursor.cx + moves[k][0])); cursor.cy = Math.max(0, Math.min(ROWS - 1, cursor.cy + moves[k][1])); }
      cursor.show = true; return;
    }
    if (['1', '2', '3', '4'].includes(k)) { choose(TOWER_KINDS[Number(k) - 1]); sfx('click'); return; }
    if ((k === ' ' || k === 'enter') && (document.activeElement === document.body || document.activeElement === cv)) { e.preventDefault(); cursor.show = true; tapCell(cursor.cx, cursor.cy); return; }
    if (k === 'u') return upgrade();
    if (k === 'x' || k === 'delete' || k === 'backspace') return sell();
    if (k === 'n') return nextWave();
    if (k === 'f') { $('speed').click(); return; }
    if (k === 'escape' && selected) { selected = null; towerPanel(); return; }
  }
  if (k === 'escape' || k === 'p') {
    if (state === 'play') return pause();
    if (state === 'paused') return resume();
    if (k === 'escape' && !$('how').hidden) { localStorage.setItem(`${K}.seenHow`, '1'); return openMenu(); }
    if (k === 'escape' && !$('end').hidden) return openMenu();
  }
  if (!$('end').hidden && k === 'enter' && document.activeElement === document.body) { e.preventDefault(); $('end-primary').click(); }
});
// buttons keep focus after a click; send Space/Enter back to the board while playing
for (const id of ['next', 'speed']) $(id).addEventListener('click', () => ($(id) as HTMLElement).blur());
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
addEventListener('blur', () => pause());

buildBar();
if (!localStorage.getItem(`${K}.seenHow`)) { openMenu(); show('how'); } else openMenu();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}));
}

(window as unknown as Record<string, unknown>).__td = {
  get game() { return game; },
  get state() { return state; },
  get rot() { return rot; },
  start, tapCell, choose, nextWave,
  toScreen(cx: number, cy: number) {
    const x = (cx + 0.5) * CELL, y = (cy + 0.5) * CELL;
    return rot ? { x: ox + WH * S - y * S, y: oy + x * S } : { x: ox + x * S, y: oy + y * S };
  },
};
