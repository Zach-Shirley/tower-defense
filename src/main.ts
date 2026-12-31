import './style.css';
import { BUGS, CELL, COLS, Game, H as WH, MAPS, ROWS, TOWERS, TOWER_KINDS, TREATS, W as WW, WAVES, towerName, treatCoins, waveGroups, type Bug, type BugKind, type Tower, type TowerKind, type TreatKind } from './engine';
import { getPrefs, setBusy, setMusic, setSfx, sfx, unlock } from './audio';
import { load, store } from './store';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const cv = $<HTMLCanvasElement>('scene');
const mainG = cv.getContext('2d')!;
let g = mainG;   // drawing helpers draw on g; the gadget buttons borrow it for their little pictures
const K = 'tower-defense';
const stars = (i: number) => Number(load(`${K}.stars.${i}`) || 0);
const bestWave = (i: number) => Number(load(`${K}.wave.${i}`) || 0);
// the night picnic: the garden as it was at dusk, the night being played now, and the best night so far
const dusk = (i: number) => load(`${K}.dusk.${i}`), night = (i: number) => load(`${K}.night.${i}`), bestNight = (i: number) => Number(load(`${K}.nights.${i}`) || 0);
const nightWave = () => game.wave - WAVES;

let mapIdx = 0;
let game = new Game(MAPS[0]);
let state: 'menu' | 'play' | 'paused' | 'treat' | 'over' = 'menu';
let fast = false;
let pick: TowerKind | null = 'squirt';
let selected: Tower | null = null;
let cursor = { cx: 7, cy: 4, show: false };
let hover: { cx: number; cy: number } | null = null;
let last = performance.now(), time = 0;
// effects
const fx: { kind: 'ring' | 'zap' | 'splash' | 'text' | 'puff'; x: number; y: number; r?: number; pts?: [number, number][]; text?: string; color?: string; big?: boolean; age: number; max: number }[] = [];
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
  const top = !rot ? 56 : H < 640 ? 100 : 134, bottom = bar && !bar.hidden ? innerHeight - bar.getBoundingClientRect().top + 8 : (H < 520 ? 64 : 84);
  if (rot) { S = Math.min((W - 12) / WH, (H - top - bottom) / WW); ox = (W - WH * S) / 2; oy = top + (H - top - bottom - WW * S) / 2; }
  else { S = Math.min((W - 16) / WW, (H - top - bottom) / WH); ox = (W - WW * S) / 2; oy = top + (H - top - bottom - WH * S) / 2; }
}
addEventListener('resize', resize); resize();
const scale = () => S;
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
/** Moonlight over the grass, with a lamp at every gadget and fireflies about. */
function drawNight() {
  g.fillStyle = 'rgba(14, 20, 74, .56)'; g.fillRect(-CELL * 2, 0, WW + CELL * 4, WH);   // same colour as the night around the garden, so only the path ends show
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(196, 190, 235, .26)'; g.lineWidth = CELL * 0.76; g.beginPath(); game.path.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.stroke();
  g.globalCompositeOperation = 'lighter';
  const lamp = (x: number, y: number, r: number, a: number) => { const q = g.createRadialGradient(x, y, 2, x, y, r); q.addColorStop(0, `rgba(255, 196, 96, ${a})`); q.addColorStop(1, 'rgba(255, 170, 60, 0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
  for (const t of game.towers) lamp((t.cx + 0.5) * CELL, (t.cy + 0.5) * CELL, CELL * 1.25, 0.34);
  const e = game.path[game.path.length - 1]; lamp(Math.min(WW - 22, e.x), e.y, CELL * 1.8, 0.36);
  for (let i = 0; i < 16; i++) {
    const x = ((i * 173 + 40) % WW) + Math.sin(time * 0.5 + i * 2) * 26, y = ((i * 97 + 30) % WH) + Math.cos(time * 0.4 + i * 3) * 20, a = 0.35 + 0.35 * Math.sin(time * 2.2 + i * 1.7);
    g.fillStyle = `rgba(214, 255, 120, ${a})`; g.beginPath(); g.arc(x, y, 2.2, 0, 7); g.fill(); g.fillStyle = `rgba(190, 255, 90, ${a * 0.3})`; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill();
  }
  g.restore();
}
const TOWER_COL: Record<TowerKind, string> = { squirt: '#3fa0e8', catapult: '#9a6a3a', honey: '#f2b02a', zapper: '#9a6ae0' };
function drawTower(kind: TowerKind, level: number, x: number, y: number, aim: number, scale = 1, form = -1) {
  g.save(); g.translate(x, y); g.scale(scale, scale);
  g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.ellipse(2, 6, 18, 12, 0, 0, 7); g.fill();
  g.fillStyle = '#8f9488'; g.beginPath(); g.arc(0, 0, 17, 0, 7); g.fill();
  g.fillStyle = '#a9ae9f'; g.beginPath(); g.arc(-2, -2, 14, 0, 7); g.fill();
  switch (kind) {
    case 'squirt':
      g.save(); g.rotate(aim); g.fillStyle = '#2a6aa8';
      if (form === 0) { rr(0, -7, 25, 14, 4); g.fill(); g.fillStyle = '#ffd04a'; rr(20, -8, 6, 16, 2); g.fill(); }
      else if (form === 1) for (const a of [-0.7, 0, 0.7]) { g.save(); g.rotate(a); rr(0, -3, 20, 6, 3); g.fill(); g.fillStyle = '#bfe6ff'; g.beginPath(); g.arc(20, 0, 3.5, 0, 7); g.fill(); g.fillStyle = '#2a6aa8'; g.restore(); }
      else { rr(0, -4, 20, 8, 3); g.fill(); }
      g.restore();
      g.fillStyle = TOWER_COL.squirt; g.beginPath(); g.arc(0, 0, 10, 0, 7); g.fill();
      g.fillStyle = '#bfe6ff'; g.beginPath(); g.arc(-3, -3, 3.5, 0, 7); g.fill();
      break;
    case 'catapult':
      g.save(); g.rotate(aim); g.fillStyle = '#6a4220'; g.fillRect(-12, -9, 24, 4); g.fillRect(-12, 5, 24, 4);
      g.fillStyle = '#9a6a3a'; rr(-6, -3, 22, 6, 2); g.fill(); g.fillStyle = '#777';
      if (form === 0) { g.beginPath(); g.arc(12, 0, 11, 0, 7); g.fill(); g.fillStyle = '#a4a4a4'; g.beginPath(); g.arc(9, -3, 5, 0, 7); g.fill(); }
      else if (form === 1) for (const [px, py] of [[17, 0], [11, -7], [11, 7]]) { g.beginPath(); g.arc(px, py, 5, 0, 7); g.fill(); }
      else { g.beginPath(); g.arc(14, 0, 5, 0, 7); g.fill(); }
      g.restore();
      break;
    case 'honey':
      if (form === 0) { g.fillStyle = '#f2b02a'; for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; g.beginPath(); g.arc(Math.cos(a) * 15, 2 + Math.sin(a) * 14, 5, 0, 7); g.fill(); } }
      if (form === 1) for (let i = -1; i <= 1; i++) { const h = 8 + 3 * Math.sin(time * 9 + i * 2 + x); g.fillStyle = '#ff8a2a'; g.beginPath(); g.ellipse(i * 9, -10, 5, h, 0, 0, 7); g.fill(); g.fillStyle = '#ffe066'; g.beginPath(); g.ellipse(i * 9, -8, 2.5, h * 0.5, 0, 0, 7); g.fill(); }
      g.fillStyle = form === 1 ? '#a8401a' : '#c47a1a'; g.beginPath(); g.ellipse(0, 2, 12, 11, 0, 0, 7); g.fill();
      g.fillStyle = form === 1 ? '#ff7a2a' : TOWER_COL.honey; g.beginPath(); g.ellipse(0, -7, 10, 4, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,240,180,.7)'; g.fillRect(-6, 0, 12, 5);
      break;
    case 'zapper':
      if (form === 0) for (let i = 0; i < 4; i++) { const a = time * 1.5 + i * Math.PI / 2; g.fillStyle = '#d8b8ff'; g.beginPath(); g.arc(Math.cos(a) * 16, Math.sin(a) * 16, 4, 0, 7); g.fill(); }
      if (form === 1) { g.fillStyle = '#ffe066'; g.strokeStyle = '#8a6a10'; g.lineWidth = 1; g.beginPath(); for (const [px, py] of [[4, -24], [-7, -11], [-1, -11], [-4, -3], [8, -15], [1, -15]]) g.lineTo(px, py); g.closePath(); g.fill(); g.stroke(); }
      g.fillStyle = '#5a3a9a'; rr(-8, -10, 16, 20, 4); g.fill();
      g.fillStyle = `rgba(200, 160, 255, ${0.6 + 0.4 * Math.sin(time * 8 + x)})`; rr(-5, -7, 10, 14, 3); g.fill();
      g.strokeStyle = '#e0d0ff'; g.lineWidth = 1.5; for (let i = -3; i <= 3; i += 3) { g.beginPath(); g.moveTo(i, -7); g.lineTo(i, 7); g.stroke(); }
      break;
  }
  for (let i = 0; i < level; i++) { g.fillStyle = '#ffe066'; g.strokeStyle = '#8a6a10'; g.lineWidth = 1; g.beginPath(); g.arc(-6 + i * 12, 15, 3.5, 0, 7); g.fill(); g.stroke(); }
  g.restore();
}
function drawBugShape(k: BugKind, x: number, y: number, a: number, size = 1, wob = 0, slow = false, flash = false) {
  g.save(); g.translate(x, y); g.rotate(a); g.scale(size, size);
  if (flash) g.filter = 'brightness(2)';
  const shade = (c: string) => (slow ? '#c8a020' : c);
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
    case 'moth':
      for (const s of [-1, 1]) {
        const f = 1 + wob * 0.12;
        g.fillStyle = slow ? '#e0c060' : '#e6dcff'; g.beginPath(); g.moveTo(3, 0); g.quadraticCurveTo(8, 15 * s * f, -5, 15 * s * f); g.quadraticCurveTo(-13, 9 * s * f, -5, 0); g.fill();
        g.fillStyle = '#9a7ad0'; g.beginPath(); g.arc(-2, 9 * s * f, 2.8, 0, 7); g.fill();
        g.strokeStyle = '#e6dcff'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(7, s); g.quadraticCurveTo(11, 2 * s, 12, 5 * s); g.stroke();
      }
      g.fillStyle = '#6a5290'; g.beginPath(); g.ellipse(0, 0, 8.5, 2.8, 0, 0, 7); g.fill();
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
}
function drawBug(b: Bug) {
  const k = b.kind, wob = Math.sin(time * 18 + b.id) * 1.5;
  // which way is it walking?
  const ahead = game.where(k, b.d + 4), a = Math.atan2(ahead.y - b.y, ahead.x - b.x);
  if (k === 'moth') { g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(b.x + 8, b.y + 12, 8, 5, 0, 0, 7); g.fill(); }
  else if (game.night) { g.fillStyle = 'rgba(226, 222, 255, .3)'; g.beginPath(); g.arc(b.x, b.y, k === 'queen' ? 24 : 14, 0, 7); g.fill(); }
  drawBugShape(k, b.x, b.y, a, 1, wob, b.slow > 0, b.hitFlash > 0);
  if (b.hp < b.maxHp) {
    const w = k === 'queen' ? 40 : 22, y = b.y - (k === 'queen' ? 24 : 15);
    g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(b.x - w / 2, y, w, 4);
    g.fillStyle = b.hp / b.maxHp > 0.5 ? '#6ad04a' : b.hp / b.maxHp > 0.25 ? '#f2c020' : '#e8453c'; g.fillRect(b.x - w / 2, y, w * Math.max(0, b.hp / b.maxHp), 4);
  }
}
function draw() {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = game.night ? '#0e144a' : '#2f4a26'; g.fillRect(0, 0, W, H);
  worldTransform();
  drawBoard(); if (game.night) drawNight();
  // ghost of the gadget about to be built, and range circles
  const spot = state === 'play' ? (hover ?? (cursor.show ? cursor : null)) : null;
  if (selected) ring((selected.cx + 0.5) * CELL, (selected.cy + 0.5) * CELL, game.stats(selected).range * CELL, 'rgba(255,255,255,.18)', 'rgba(255,255,255,.7)');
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
  if (state === 'play' && step === 'build' && !selected) for (const c of goodSpots()) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 4), x = c.cx * CELL, y = c.cy * CELL;
    g.fillStyle = `rgba(255, 236, 120, ${0.25 + 0.25 * pulse})`; rr(x + 3, y + 3, CELL - 6, CELL - 6, 10); g.fill();
    g.strokeStyle = `rgba(255, 246, 170, ${0.7 + 0.3 * pulse})`; g.lineWidth = 3; g.stroke();
  }
  for (const t of game.towers) drawTower(t.kind, t.level, (t.cx + 0.5) * CELL, (t.cy + 0.5) * CELL, t.aim, 1, t.form);
  for (const b of game.bugs) drawBug(b);
  for (const s of game.shots) {
    if (s.kind === 'squirt' && s.form === 0) {
      const a = Math.atan2(s.ty - s.sy, s.tx - s.sx), bx = s.x - Math.cos(a) * 34, by = s.y - Math.sin(a) * 34;
      g.lineCap = 'round'; g.strokeStyle = '#3fa0e8'; g.lineWidth = 11; g.beginPath(); g.moveTo(bx, by); g.lineTo(s.x, s.y); g.stroke(); g.strokeStyle = '#d8f2ff'; g.lineWidth = 5; g.stroke();
    } else if (s.kind === 'squirt') { g.fillStyle = '#7fd0ff'; g.beginPath(); g.arc(s.x, s.y, 4, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(s.x - 1, s.y - 1, 1.5, 0, 7); g.fill(); }
    else { const k = s.t / s.dur, lift = Math.sin(k * Math.PI) * 30, big = s.form === 0 ? 2.1 : 1;
      const lx = s.x - (rot ? lift : 0), ly = s.y - (rot ? 0 : lift);
      g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.arc(s.x, s.y, 5 * big, 0, 7); g.fill(); g.fillStyle = '#7c7c7c'; g.beginPath(); g.arc(lx, ly, 6 * big, 0, 7); g.fill();
      if (big > 1) { g.fillStyle = '#a4a4a4'; g.beginPath(); g.arc(lx - 3, ly - 3, 6, 0, 7); g.fill(); } }
  }
  for (const f of fx) {
    const k = f.age / f.max;
    if (f.kind === 'ring') { g.strokeStyle = `rgba(${f.color}, ${0.6 * (1 - k)})`; g.lineWidth = f.big ? 8 : 4; g.beginPath(); g.arc(f.x, f.y, f.r! * (0.4 + 0.6 * k), 0, 7); g.stroke(); }
    else if (f.kind === 'splash') { g.strokeStyle = `rgba(160, 140, 110, ${0.7 * (1 - k)})`; g.lineWidth = f.big ? 9 * (1 - k) + 1 : 3; g.beginPath(); g.arc(f.x, f.y, f.r! * k, 0, 7); g.stroke(); }
    else if (f.kind === 'puff') { g.fillStyle = `rgba(${f.color}, ${1 - k})`; for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.beginPath(); g.arc(f.x + Math.cos(a) * 14 * k, f.y + Math.sin(a) * 14 * k, 3 * (1 - k) + 1, 0, 7); g.fill(); } }
    else if (f.kind === 'zap') {
      g.strokeStyle = f.big ? `rgba(255, 244, 170, ${1 - k})` : `rgba(220, 190, 255, ${1 - k})`; g.lineWidth = f.big ? 9 * (1 - k) + 2 : 3; g.shadowColor = '#b080ff'; g.shadowBlur = 10;
      g.beginPath(); f.pts!.forEach(([x, y], i) => { if (!i) g.moveTo(x, y); else { const [px, py] = f.pts![i - 1]; g.lineTo((px + x) / 2 + (Math.random() - 0.5) * 12, (py + y) / 2 + (Math.random() - 0.5) * 12); g.lineTo(x, y); } }); g.stroke();
      g.shadowBlur = 0;
    } else if (f.kind === 'text') {
      g.globalAlpha = 1 - k; g.fillStyle = f.color ?? '#ffe066'; g.font = '800 14px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      uprightText(f.text!, f.x, f.y - k * 24); g.globalAlpha = 1;
    }
  }
  // the keyboard cursor
  if (state === 'play' && cursor.show && !hover) { g.strokeStyle = '#ffe066'; g.lineWidth = 3; g.setLineDash([6, 4]); g.strokeRect(cursor.cx * CELL + 3, cursor.cy * CELL + 3, CELL - 6, CELL - 6); g.setLineDash([]); }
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
    tips(dt); hud();
  }
  draw();
}
requestAnimationFrame(frame);

const BUG_PUFF: Record<BugKind, string> = { ant: '60,40,30', beetle: '46,122,106', snail: '180,100,58', wasp: '242,192,32', queen: '122,58,180', moth: '230,220,255' };
function handle() {
  for (const e of game.drain()) {
    switch (e.type) {
      case 'shoot': sfx(e.kind === 'squirt' ? 'squirt' : 'catapult'); break;
      case 'hit':
        if (e.kind === 'honey') { fx.push({ kind: 'ring', x: e.x, y: e.y, r: e.r, color: e.form === 1 ? '255, 90, 30' : '255, 200, 60', big: e.form >= 0, age: 0, max: 0.6 }); sfx('honey'); }
        else if (e.kind === 'catapult') { fx.push({ kind: 'splash', x: e.x, y: e.y, r: e.r, big: e.form === 0, age: 0, max: 0.35 }); sfx('splat'); }
        else fx.push({ kind: 'puff', x: e.x, y: e.y, color: '127,208,255', age: 0, max: 0.25 });
        break;
      case 'zap': fx.push({ kind: 'zap', x: 0, y: 0, pts: e.points, big: e.form === 1, age: 0, max: e.form === 1 ? 0.4 : 0.25 }); sfx('zap'); break;
      case 'pop': fx.push({ kind: 'puff', x: e.x, y: e.y, color: BUG_PUFF[e.bug], age: 0, max: 0.4 }); fx.push({ kind: 'text', x: e.x, y: e.y - 10, text: `+${e.reward}`, age: 0, max: 0.8 }); sfx('pop'); break;
      case 'leak': sfx('leak'); banner(e.bug === 'queen' ? 'The Queen ate 5 slices!' : `${BUGS[e.bug].name} ate a slice!`); break;
      case 'wave': sfx('wave'); banner(e.n > WAVES ? `Night wave ${e.n - WAVES}` : e.n % 5 === 0 ? `Wave ${e.n}: the Queen Beetle!` : `Wave ${e.n}`); lookAhead(e.n); break;
      case 'waveClear':
        if (e.n > WAVES) { sfx('clear'); banner(`Night wave ${e.n - WAVES} cleared! +${e.bonus} 🪙`); lookAhead(e.n + 1); nightCleared(); }
        else if (e.n < WAVES) { sfx('clear'); banner(`Wave ${e.n} cleared! +${e.bonus} 🪙`); lookAhead(e.n + 1); } break;
      case 'win': endGame(true); break;
      case 'lose': endGame(false); break;
    }
  }
}
function hud() {
  $('lives').textContent = String(game.lives);
  $('lives-pill').classList.toggle('lives-low', game.lives <= 5);
  $('coins').textContent = String(game.coins);
  $('wave').textContent = game.night ? `🌙 ${nightWave()}` : String(game.wave); $('of').hidden = game.night;
  ($('next') as HTMLButtonElement).disabled = game.over || (game.wave >= WAVES && !game.night) || game.spawning;
  for (const b of document.querySelectorAll<HTMLElement>('.tw')) b.classList.toggle('poor', game.coins < TOWERS[b.dataset.kind as TowerKind].levels[0].cost);
  if (selected) towerPanel();
  nextUp();
  $('next').classList.toggle('pulse', step === 'wave');
}
function banner(text: string) { const b = $('banner'); b.textContent = text; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); }

// ---------- learning by playing ----------
// Short notes appear when they're useful: the first build, each new bug before its wave, each gadget the first time it's picked.
const seen = new Set((load(`${K}.seen`) || '').split(',').filter(Boolean));
const remember = (id: string) => { seen.add(id); store(`${K}.seen`, [...seen].join(',')); };
let step: 'build' | 'wave' | 'watch' | 'done' = 'done';
type Note = { icon: BugKind | TowerKind | null; text: string; secs: number; until?: 'spend' };
let notes: Note[] = [], note: Note | null = null, noteLeft = 0;
const BUG_NOTE: Partial<Record<BugKind, string>> = {
  beetle: '<b>Beetles</b> are coming. Their shells shrug off small hits, so use a <b>Catapult</b> or <b>Zapper</b>.',
  wasp: '<b>Wasps</b> are coming. They are very fast! <b>Honey</b> slows them down.',
  queen: 'The <b>Queen Beetle</b> is coming. Tough shell, and she eats 5 slices. Bring big hits.',
  moth: '<b>Moths</b> are coming. They fly <b>straight over the grass</b> to the basket, not along the path!',
  snail: '<b>Snails</b> are coming. Slow and tough, and honey won\'t stick to them.',
};
const TOWER_NOTE: Record<TowerKind, string> = {
  squirt: '<b>Squirter</b>: fast little shots. Good against ants and wasps.',
  catapult: '<b>Pebble Catapult</b>: hits a whole group at once and cracks shells.',
  honey: '<b>Honey Pot</b>: slows every bug close to it. Put it next to other gadgets.',
  zapper: '<b>Bug Zapper</b>: the spark jumps from bug to bug.',
};
const isTower = (k: string): k is TowerKind => k in TOWERS;
/** A little picture of a bug or a gadget on its own canvas. */
function picture(c: HTMLCanvasElement, kind: BugKind | TowerKind, level = 0, form = -1) {
  const cg = c.getContext('2d')!, z = c.width / 44;
  cg.setTransform(1, 0, 0, 1, 0, 0); cg.clearRect(0, 0, c.width, c.height); cg.setTransform(z, 0, 0, z, 0, 0);
  g = cg;
  if (isTower(kind)) drawTower(kind, level, 21, form === 1 && kind === 'zapper' ? 26 : 22, -0.6, 0.9, form);
  else drawBugShape(kind, 21, 22, 0, kind === 'queen' ? 0.85 : kind === 'ant' || kind === 'wasp' ? 1.7 : 1.35);
  g = mainG;
}
function say(n: Note, now = false) { if (now) { notes = [n]; note = null; noteLeft = 0; } else notes.push(n); }
/** A note that asked for something goes away once it's been done. */
function noteDone() { if (note?.until === 'spend') { note = null; $('tip').hidden = true; } }
/** Notes stand in the top bar, where the next wave is shown, so they never cover the garden. */
function placeTip() {
  const t = $('tip');
  if (rot) { t.style.left = t.style.right = '8px'; return; }
  t.style.left = `${$('wave').parentElement!.getBoundingClientRect().right + 8}px`;
  t.style.right = `${innerWidth - $('next').getBoundingClientRect().left + 8}px`;
}
addEventListener('resize', placeTip);
function clearNotes() { notes = []; note = null; noteLeft = 0; $('tip').hidden = true; }
function tips(dt: number) {
  if (step === 'build' && game.towers.length && game.wave) { step = 'watch'; clearNotes(); }   // sent the wave before building
  else if (step === 'build' && game.towers.length) { step = 'wave'; say({ icon: null, text: 'Nice! Build one more, or press <b>▶ Wave</b> when you\'re ready.', secs: 1e9 }, true); }
  if (selected) { $('tip').hidden = true; return; }   // the gadget panel has the screen; notes wait for it
  if (note) $('tip').hidden = false;
  if (note && (noteLeft -= dt) <= 0) { note = null; $('tip').hidden = true; }
  if (!note && notes.length) {
    note = notes.shift()!; noteLeft = note.secs;
    $('tip-text').innerHTML = note.text;
    const c = $<HTMLCanvasElement>('tip-pic'); c.hidden = !note.icon; if (note.icon) picture(c, note.icon);
    placeTip(); $('tip').hidden = false;
  }
}
/** Tell the player about any bug they haven't met yet that is in wave n. */
function lookAhead(n: number) {
  if (step === 'wave') { step = 'watch'; say({ icon: 'ant', text: 'Each bug that reaches the <b>basket</b> eats a slice. Lose all 20 and it\'s over.', secs: 8 }, true); }
  else if (step === 'watch' && n >= 2) { step = 'done'; remember('guide'); say({ icon: null, text: 'You earned coins! Build something new, or <b>tap a gadget</b> to upgrade it.', secs: 9, until: 'spend' }, true); }
  for (const { kind } of waveGroups(n)) if (BUG_NOTE[kind] && !seen.has(kind)) { remember(kind); say({ icon: kind, text: BUG_NOTE[kind]!, secs: 8 }); }
}
/** Three good places for the picked gadget: they see the most path, and aren't side by side. */
let spotKey = '', spots: { cx: number; cy: number }[] = [];
function goodSpots() {
  const key = `${mapIdx} ${pick}`;
  if (key === spotKey || !pick) return spots;
  spotKey = key; spots = [];
  const r = TOWERS[pick].levels[0].range * CELL, all: { cx: number; cy: number; n: number }[] = [];
  for (let cy = 0; cy < ROWS; cy++) for (let cx = 0; cx < COLS; cx++) if (game.canBuild(cx, cy)) {
    let n = 0;
    for (let d = 0; d < game.pathLen; d += 12) { const p = game.at(d); if (Math.hypot(p.x - (cx + 0.5) * CELL, p.y - (cy + 0.5) * CELL) <= r) n++; }
    all.push({ cx, cy, n });
  }
  all.sort((a, b) => b.n - a.n);
  for (const c of all) if (spots.length < 3 && spots.every(o => Math.hypot(o.cx - c.cx, o.cy - c.cy) > 3)) spots.push(c);
  return spots;
}
/** The bugs in the next wave, as pictures with counts. */
let nextKey = '';
function nextUp() {
  const n = game.wave + 1, key = game.over || (n > WAVES && !game.night) ? '' : String(n);
  if (key === nextKey) return; nextKey = key;
  const el = $('nextup'); el.hidden = !key; if (!key) return;
  const groups = waveGroups(n);
  el.innerHTML = '<span class="lbl">Next</span>' + groups.map(q => `<span class="nx" title="${BUGS[q.kind].name}"><canvas width="52" height="52"></canvas>${q.count}</span>`).join('');
  el.setAttribute('aria-label', 'Next wave: ' + groups.map(q => `${q.count} ${BUGS[q.kind].name}`).join(', '));
  el.querySelectorAll('canvas').forEach((c, i) => picture(c, groups[i].kind));
}

// ---------- actions ----------
function tapCell(cx: number, cy: number) {
  if (state !== 'play' || cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) return;
  const tw = game.towerAt(cx, cy);
  if (tw) { noteDone(); selected = selected === tw ? null : tw; sfx('click'); towerPanel(); return; }
  if (selected) { selected = null; towerPanel(); return; }
  if (!pick) return;
  if (!game.canBuild(cx, cy)) { sfx('nope'); banner("Can't build there"); return; }
  if (game.coins < TOWERS[pick].levels[0].cost) { sfx('nope'); banner('Not enough coins'); return; }
  game.build(pick, cx, cy); sfx('build'); noteDone();
  fx.push({ kind: 'puff', x: (cx + 0.5) * CELL, y: (cy + 0.5) * CELL, color: '255,255,255', age: 0, max: 0.35 });
  hud();
}
function choose(kind: TowerKind) {
  if (state === 'play' && step === 'build') say({ icon: kind, text: `Tap a <b>glowing spot</b> to build a ${TOWERS[kind].name}.`, secs: 1e9 }, true);
  else if (state === 'play' && !seen.has(kind)) { remember(kind); say({ icon: kind, text: TOWER_NOTE[kind], secs: 6 }, true); }
  pick = kind; selected = null; towerPanel(); syncBar(); }
function upgrade(form = 0) {
  if (!selected) return;
  const cost = game.upgradeCost(selected);
  if (cost !== null && game.coins < cost) { sfx('nope'); banner('Not enough coins'); return; }
  if (game.upgrade(selected, form)) { sfx('upgrade'); fx.push({ kind: 'text', x: (selected.cx + 0.5) * CELL, y: selected.cy * CELL, text: selected.level === 2 ? `${towerName(selected)}!` : 'Upgraded!', color: '#fff', age: 0, max: 1.1 }); }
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
  const t = selected, up = game.upgradeCost(t), poor = up !== null && game.coins < up;
  $('tp-name').textContent = t.level === 2 ? towerName(t) : `${towerName(t)} · level ${t.level + 1}`;
  const S = game.stats(t), round = (n: number) => Math.round(n * 10) / 10;
  const stat = (q: typeof S) => t.kind === 'honey' ? `slows ${Math.round(q.slow * 100)}%, range ${round(q.range)}` : t.kind === 'zapper' ? `${round(q.damage)} damage, jumps ${q.chain} bugs` : `${round(q.damage)} damage${q.splash ? ' splash' : ''}, range ${round(q.range)}`;
  $('tp-info').textContent = t.level === 2 ? TOWERS[t.kind].forms[t.form].blurb : t.level === 1 ? 'Last upgrade: pick one.' : `${stat(S)} → next: ${stat(TOWERS[t.kind].levels[1])}`;
  $('tp-forms').hidden = t.level !== 1;
  const key = `${t.id} ${t.level}`;
  if (p.dataset.key !== key) {
    p.dataset.key = key;
    if (t.level === 1) document.querySelectorAll<HTMLElement>('.form').forEach((b, i) => {
      const F = TOWERS[t.kind].forms[i];
      b.querySelector('b')!.textContent = F.name; b.querySelector('span')!.textContent = F.blurb; b.querySelector('em')!.textContent = `🪙${F.cost}`;
      picture(b.querySelector('canvas')!, t.kind, 2, i);
    });
    // keep the panel off the gadget it's about
    const y = rot ? oy + (t.cx + 0.5) * CELL * scale() : oy + (t.cy + 0.5) * CELL * scale();
    p.classList.toggle('up', y > H * 0.5);
  }
  for (const b of document.querySelectorAll('.form')) b.classList.toggle('cant', poor);
  const ub = $<HTMLButtonElement>('tp-up');
  ub.hidden = t.level !== 0;
  ub.textContent = `Upgrade 🪙${up}`;
  ub.classList.toggle('cant', poor);
  $('tp-sell').textContent = `Sell +${game.sellValue(selected)}`;
}
function syncBar() { for (const b of document.querySelectorAll<HTMLElement>('.tw')) b.setAttribute('aria-pressed', String(b.dataset.kind === pick)); }
function buildBar() {
  const bar = $('bar'); bar.innerHTML = '';
  TOWER_KINDS.forEach((k, i) => {
    const b = document.createElement('button');
    b.className = 'tw'; b.type = 'button'; b.dataset.kind = k; b.title = TOWERS[k].blurb;
    b.innerHTML = `<canvas width="68" height="68"></canvas><b>${TOWERS[k].name}</b><em>🪙${TOWERS[k].levels[0].cost}</em><kbd>${i + 1}</kbd>`;
    b.addEventListener('click', () => { unlock(); sfx('click'); choose(k); b.blur(); });
    bar.appendChild(b);
    // a little picture of the gadget
    const cg = b.querySelector('canvas')!.getContext('2d')!;
    g = cg; cg.setTransform(2, 0, 0, 2, 0, 0); drawTower(k, 0, 17, 15, -0.6, 0.85); g = mainG;
  });
  syncBar();
}
// ---------- the night picnic ----------
/** Carry on after wave 15 with the same garden. It is kept, so the night can be tried again from here. */
function stay() {
  if (!game.stayForNight()) return;
  store(`${K}.dusk.${mapIdx}`, JSON.stringify(game.save()));
  begin(); nightCleared();
}
/** Pick a night up where it was left, or start it again from dusk. */
function openNight(i: number, again = false) {
  const g2 = (!again && Game.restore(MAPS[i], night(i))) || Game.restore(MAPS[i], dusk(i));
  if (!g2) return start(i);
  mapIdx = i; game = g2; plant(i);
  begin(); if (game.treatsDue) nightCleared();
}
/** Between night waves: keep the garden as it is now, and offer a treat when one is due. */
function nightCleared() {
  if (nightWave() > bestNight(mapIdx)) store(`${K}.nights.${mapIdx}`, String(nightWave()));
  keepNight();
  if (game.treatsDue) offerTreat();
}
function keepNight() { if (game.night && !game.over && !game.waveRunning) store(`${K}.night.${mapIdx}`, JSON.stringify(game.save())); }
let offered: TreatKind[] = [];
function offerTreat() {
  state = 'treat'; selected = null; towerPanel(); hud();
  offered = game.offer(mapIdx + 1);
  $('treat-title').textContent = nightWave() ? 'Pick a treat' : 'Night falls';
  $('treat-text').textContent = nightWave() ? `Night wave ${nightWave()} cleared.` : 'The bugs come all night now. How long can you last? Pick a treat to start.';
  $('treat-cards').innerHTML = offered.map((k, i) => { const have = game.treats[k] ?? 0; return `<button class="form treat" type="button" data-treat="${k}"><canvas width="88" height="88"></canvas><b>${TREATS[k].name}</b><span>${k === 'coins' ? `${treatCoins(game.wave)} coins right now` : TREATS[k].blurb}</span>${have && k !== 'slices' && k !== 'coins' ? `<em>You have ${have}</em>` : ''}<kbd>${i + 1}</kbd></button>`; }).join('');
  $('treat-cards').querySelectorAll('canvas').forEach((c, i) => treatPicture(c, offered[i]));
  show('treat');
}
function takeTreat(k: TreatKind) {
  if (state !== 'treat' || !game.take(k)) return;
  sfx('upgrade'); keepNight();
  if (game.treatsDue) return offerTreat();
  state = 'play'; hideAll(); last = performance.now(); hud();
  if (k !== 'coins' && k !== 'slices') for (const t of game.towers) if (k === 'range' || t.kind === k) fx.push({ kind: 'ring', x: (t.cx + 0.5) * CELL, y: (t.cy + 0.5) * CELL, r: CELL, color: '255, 236, 150', big: true, age: 0, max: 0.8 });
  banner(TREATS[k].name + '!');
}
function treatPicture(c: HTMLCanvasElement, k: TreatKind) {
  if (isTower(k)) return picture(c, k, 2);
  const cg = c.getContext('2d')!; cg.setTransform(2, 0, 0, 2, 0, 0);
  if (k === 'range') { cg.fillStyle = '#fff3b0'; cg.beginPath(); cg.arc(22, 22, 14, 0, 7); cg.fill(); cg.globalCompositeOperation = 'destination-out'; cg.beginPath(); cg.arc(29, 17, 12, 0, 7); cg.fill(); cg.globalCompositeOperation = 'source-over'; return; }
  cg.font = '28px system-ui'; cg.textAlign = 'center'; cg.textBaseline = 'middle'; cg.fillText(k === 'coins' ? '🪙' : '🥪', 22, 24);
}
// ---------- flow ----------
function start(i = mapIdx) {
  mapIdx = i;
  game = new Game(MAPS[i]);
  plant(i);
  begin();
}
/** A few flowers and stones on the grass, the same ones every time. */
function plant(i: number) {
  deco = [];
  let s = (i + 1) * 9973;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let cy = 0; cy < ROWS; cy++) for (let cx = 0; cx < COLS; cx++) if (game.canBuild(cx, cy) && r() < 0.22) deco.push({ cx, cy, kind: Math.floor(r() * 5) });
}
function begin() {
  const i = mapIdx;
  state = 'play'; fast = false; selected = null; pick = 'squirt'; fx.length = 0;
  $('speed').classList.remove('on'); $('speed').setAttribute('aria-pressed', 'false');
  hideAll();
  $('hud').hidden = false; $('bar').hidden = false; $('nextup').hidden = false; nextKey = '-';
  clearNotes(); step = seen.has('guide') || game.night ? 'done' : 'build';
  if (step === 'build') say({ icon: 'squirt', text: 'Tap a <b>glowing spot</b> to build a Squirter.', secs: 1e9 });
  resize();
  syncBar(); towerPanel();
  setBusy(true);
  banner(game.night ? 'The night picnic' : MAPS[i].name);
  last = performance.now();
  hud();
}
function endGame(won: boolean) {
  state = 'over'; setBusy(false); selected = null; towerPanel();
  if (game.night) return endNight();
  const st = game.stars, prevStars = stars(mapIdx), prevWave = bestWave(mapIdx);
  if (st > prevStars) store(`${K}.stars.${mapIdx}`, String(st));
  const reached = won ? WAVES : Math.max(0, game.wave - 1);
  if (reached > prevWave) store(`${K}.wave.${mapIdx}`, String(reached));
  sfx(won ? 'win' : 'lose');
  setTimeout(() => {
    $('end-title').textContent = won ? 'Picnic saved!' : 'The bugs ate the picnic!';
    $('end-score').innerHTML = won ? '★'.repeat(st) + '<i>' + '★'.repeat(3 - st) + '</i>' : '';
    $('end-text').innerHTML = won
      ? `${MAPS[mapIdx].name}: all ${WAVES} waves stopped with ${game.lives} slice${game.lives === 1 ? '' : 's'} left. ${game.popped} bugs popped.<br>${st > prevStars && prevStars ? 'New best!' : st === 3 ? 'Perfect picnic!' : 'Keep 18 slices for 3 stars.'}`
      : `${MAPS[mapIdx].name}: you held out until wave ${game.wave}. ${game.popped} bugs popped.<br>Tip: catapults are great on corners, and honey slows big groups.`;
    $('end-primary').textContent = won ? 'Stay for the night' : 'Try again'; endGo = won ? stay : () => start();
    $('end-again').hidden = !won;
    $('bar').hidden = true; clearNotes();
    show('end');
  }, 900);
}
let endGo = () => start();
function endNight() {
  sfx('lose'); store(`${K}.night.${mapIdx}`, '');
  const lasted = nightWave() - 1, best = bestNight(mapIdx);
  setTimeout(() => {
    $('end-title').textContent = 'The picnic is over!';
    $('end-score').textContent = `🌙 ${lasted}`;
    $('end-text').innerHTML = `${MAPS[mapIdx].name}: you cleared ${lasted} night wave${lasted === 1 ? '' : 's'}. ${game.popped} bugs popped.<br>${best > lasted ? `Your best is ${best}.` : lasted ? 'Your best night here!' : 'Moths skip the path, so put a gadget near the middle.'}`;
    $('end-primary').textContent = 'Try the night again'; endGo = () => openNight(mapIdx, true);
    $('end-again').hidden = true;
    $('bar').hidden = true; clearNotes();
    show('end');
  }, 900);
}
function pause() { if (state !== 'play') return; state = 'paused'; keepNight(); $('restart').textContent = game.night ? 'Night from dusk' : 'Restart map'; setBusy(false); show('paused'); }
function resume() { if (state !== 'paused') return; state = 'play'; setBusy(true); hideAll(); last = performance.now(); }

// ---------- overlays ----------
const OVERLAYS = ['menu', 'how', 'paused', 'treat', 'end'];
function show(id: string) {
  for (const o of OVERLAYS) $(o).hidden = o !== id;
  if (id === 'end' || id === 'treat') (document.activeElement as HTMLElement | null)?.blur();
  else (($(id).querySelector('.primary') ?? $(id).querySelector('button')) as HTMLElement | null)?.focus({ preventScroll: true });
}
function hideAll() { for (const o of OVERLAYS) $(o).hidden = true; }
function syncToggles() {
  const p = getPrefs();
  $('music-btn').setAttribute('aria-pressed', String(p.music)); $('music-btn').textContent = `♪ Music: ${p.music ? 'On' : 'Off'}`;
  $('sfx-btn').setAttribute('aria-pressed', String(p.sfx)); $('sfx-btn').textContent = `🔊 Sound: ${p.sfx ? 'On' : 'Off'}`;
}
function openMenu() {
  state = 'menu'; setBusy(false); selected = null;
  $('hud').hidden = true; $('nextup').hidden = true; clearNotes(); $('bar').hidden = true; $('tower-panel').hidden = true;
  game = new Game(MAPS[0]); deco = [];
  $('maps').innerHTML = MAPS.map((m, i) => {
    const st = stars(i), bw = bestWave(i);
    const nb = bestNight(i), moon = dusk(i) ? `<button class="moon" type="button" data-night="${i}" aria-label="Night picnic, ${m.name}">🌙 ${night(i) ? 'Go on' : nb ? `Best ${nb}` : 'Night'}</button>` : '';
    return `<div class="map-cell"><button class="map-btn" type="button" data-map="${i}"><svg viewBox="-8 -8 ${WW + 16} ${WH + 16}" aria-hidden="true"><rect x="-8" y="-8" width="${WW + 16}" height="${WH + 16}" rx="40" fill="#74bb52"/><polyline points="${new Game(m).path.map(p => `${p.x},${p.y}`).join(' ')}" fill="none" stroke="#d6b07a" stroke-width="46" stroke-linejoin="round"/></svg><b>${m.name}</b><span class="st">${'★'.repeat(st)}<i>${'★'.repeat(3 - st)}</i></span><em>${bw ? (bw >= WAVES ? 'Cleared' : `Best: wave ${bw}`) : 'Not played'}</em></button>${moon}</div>`;
  }).join('');
  const total = MAPS.reduce((n, _, i) => n + stars(i), 0);
  $('records').textContent = total ? `Stars ${total}/9` : '';
  syncToggles();
  show('menu');
}
$('maps').addEventListener('click', e => {
  const n = (e.target as HTMLElement).closest('[data-night]') as HTMLElement | null;
  if (n) { unlock(); sfx('click'); return openNight(Number(n.dataset.night)); }
  const b = (e.target as HTMLElement).closest('[data-map]') as HTMLElement | null; if (!b) return;
  unlock(); sfx('click'); start(Number(b.dataset.map));
});

const click = (id: string, fn: () => void) => $(id).addEventListener('click', () => { unlock(); sfx('click'); fn(); });
click('how-btn', () => { document.querySelectorAll<HTMLCanvasElement>('#how canvas').forEach(c => picture(c, c.dataset.pic as BugKind)); show('how'); });
click('play', () => { const i = MAPS.findIndex((_, m) => !stars(m)); start(i < 0 ? MAPS.findIndex((_, m) => stars(m) < 3) < 0 ? 0 : MAPS.findIndex((_, m) => stars(m) < 3) : i); });
click('how-close', openMenu);
click('pause', pause);
click('resume', resume);
click('restart', () => (game.night ? openNight(mapIdx, true) : start()));
click('quit', openMenu);
click('end-primary', () => endGo());
click('end-again', () => start());
$('treat-cards').addEventListener('click', e => { const b = (e.target as HTMLElement).closest('[data-treat]') as HTMLElement | null; if (b) { unlock(); takeTreat(b.dataset.treat as TreatKind); } });
click('end-secondary', openMenu);
click('next', nextWave);
click('speed', () => { fast = !fast; $('speed').classList.toggle('on', fast); $('speed').setAttribute('aria-pressed', String(fast)); });
click('tp-close', () => { selected = null; towerPanel(); });
$('tp-up').addEventListener('click', () => { unlock(); upgrade(); });
document.querySelectorAll('.form').forEach((b, i) => b.addEventListener('click', () => { unlock(); upgrade(i); }));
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
  if (state === 'treat') { if (offered[Number(k) - 1]) takeTreat(offered[Number(k) - 1]); else if (k === 'escape') openMenu(); return; }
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
    if (k === 'u') { if (selected?.level === 1) banner('Pick one: Q or E'); else upgrade(); return; }
    if ((k === 'q' || k === 'e') && selected?.level === 1) return upgrade(k === 'q' ? 0 : 1);
    if (k === 'x' || k === 'delete' || k === 'backspace') return sell();
    if (k === 'n') return nextWave();
    if (k === 'f') { $('speed').click(); return; }
    if (k === 'escape' && selected) { selected = null; towerPanel(); return; }
  }
  if (k === 'escape' || k === 'p') {
    if (state === 'play') return pause();
    if (state === 'paused') return resume();
    if (k === 'escape' && !$('how').hidden) return openMenu();
    if (k === 'escape' && !$('end').hidden) return openMenu();
  }
  if (!$('end').hidden && k === 'enter' && document.activeElement === document.body) { e.preventDefault(); $('end-primary').click(); }
});
// buttons keep focus after a click; send Space/Enter back to the board while playing
for (const id of ['next', 'speed']) $(id).addEventListener('click', () => ($(id) as HTMLElement).blur());
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
addEventListener('blur', () => pause());

buildBar();
if (load(`${K}.seenHow`)) seen.add('guide');   // read the old instructions page already
openMenu();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}));
}

(window as unknown as Record<string, unknown>).__td = {
  get game() { return game; },
  get state() { return state; },
  get rot() { return rot; },
  get step() { return step; }, get spots() { return goodSpots(); },
  start, stay, openNight, tapCell, upgrade, choose, nextWave,
  toScreen(cx: number, cy: number) {
    const x = (cx + 0.5) * CELL, y = (cy + 0.5) * CELL;
    return rot ? { x: ox + WH * S - y * S, y: oy + x * S } : { x: ox + x * S, y: oy + y * S };
  },
};
