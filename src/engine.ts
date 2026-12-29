// Tower Defense rules: garden bugs march along the path toward the picnic basket.
// Build gadgets beside the path to stop them. Each bug that reaches the basket eats a slice.

export const CELL = 48, COLS = 16, ROWS = 10;
export const W = CELL * COLS, H = CELL * ROWS;
export const LIVES = 20, START_COINS = 120, WAVES = 15;

export type TowerKind = 'squirt' | 'catapult' | 'honey' | 'zapper';
export const TOWER_KINDS: TowerKind[] = ['squirt', 'catapult', 'honey', 'zapper'];
export interface TowerStats { cost: number; range: number; damage: number; rate: number; splash: number; slow: number; chain: number; targets?: number; sticksSnails?: boolean }
export interface TowerForm extends TowerStats { name: string; blurb: string }
// stats for the first two levels; the last upgrade is a choice between two forms. cost is what that step costs to buy / upgrade to
export const TOWERS: Record<TowerKind, { name: string; blurb: string; levels: TowerStats[]; forms: [TowerForm, TowerForm] }> = {
  squirt: { name: 'Squirter', blurb: 'Quick water shots', levels: [
    { cost: 50, range: 2.3, damage: 6, rate: 3, splash: 0, slow: 0, chain: 0 },
    { cost: 45, range: 2.6, damage: 10, rate: 3.6, splash: 0, slow: 0, chain: 0 },
  ], forms: [
    { name: 'Power Hose', blurb: 'Hard, long shots. Cracks shells.', cost: 80, range: 3.5, damage: 38, rate: 1.7, splash: 0, slow: 0, chain: 0 },
    { name: 'Sprinkler', blurb: 'Sprays 3 bugs at once.', cost: 80, range: 2.6, damage: 13, rate: 3.4, splash: 0, slow: 0, chain: 0, targets: 3 },
  ] },
  catapult: { name: 'Pebble Catapult', blurb: 'Splash hits groups', levels: [
    { cost: 80, range: 3, damage: 16, rate: 0.7, splash: 0.95, slow: 0, chain: 0 },
    { cost: 70, range: 3.3, damage: 28, rate: 0.8, splash: 1.1, slow: 0, chain: 0 },
  ], forms: [
    { name: 'Big Boulder', blurb: 'One huge rock. Slow, but crushing.', cost: 120, range: 3.6, damage: 100, rate: 0.45, splash: 1.2, slow: 0, chain: 0 },
    { name: 'Pebble Shower', blurb: 'Throws 3 pebbles at 3 places.', cost: 120, range: 3.4, damage: 25, rate: 0.9, splash: 1, slow: 0, chain: 0, targets: 3 },
  ] },
  honey: { name: 'Honey Pot', blurb: 'Slows bugs nearby', levels: [
    { cost: 60, range: 1.8, damage: 1.5, rate: 1.5, splash: 1.8, slow: 0.45, chain: 0 },
    { cost: 50, range: 2.1, damage: 3, rate: 1.5, splash: 2.1, slow: 0.55, chain: 0 },
  ], forms: [
    { name: 'Extra Sticky', blurb: 'Slows more bugs, even snails.', cost: 80, range: 2.6, damage: 3, rate: 1.5, splash: 2.6, slow: 0.65, chain: 0, sticksSnails: true },
    { name: 'Hot Honey', blurb: 'Burns every bug it slows.', cost: 80, range: 2.1, damage: 14, rate: 1.5, splash: 2.1, slow: 0.5, chain: 0 },
  ] },
  zapper: { name: 'Bug Zapper', blurb: 'Sparks jump bug to bug', levels: [
    { cost: 130, range: 3.4, damage: 20, rate: 0.9, splash: 0, slow: 0, chain: 3 },
    { cost: 110, range: 3.7, damage: 32, rate: 1, splash: 0, slow: 0, chain: 4 },
  ], forms: [
    { name: 'Long Chain', blurb: 'Jumps through 8 bugs in a row.', cost: 170, range: 3.8, damage: 44, rate: 1.1, splash: 0, slow: 0, chain: 8 },
    { name: 'Big Bolt', blurb: 'One giant zap at the toughest bug.', cost: 170, range: 4.4, damage: 190, rate: 0.9, splash: 0, slow: 0, chain: 1 },
  ] },
};
/** What a gadget does right now. */
export const statsOf = (t: { kind: TowerKind; level: number; form: number }): TowerStats => t.level < 2 ? TOWERS[t.kind].levels[t.level] : TOWERS[t.kind].forms[t.form];
export const towerName = (t: { kind: TowerKind; level: number; form: number }) => t.level < 2 ? TOWERS[t.kind].name : TOWERS[t.kind].forms[t.form].name;
export const SELL_BACK = 0.7;

export type BugKind = 'ant' | 'beetle' | 'snail' | 'wasp' | 'queen';
export const BUGS: Record<BugKind, { name: string; hp: number; speed: number; reward: number; armor: number; slowable: boolean }> = {
  ant: { name: 'Ant', hp: 22, speed: 1.55, reward: 4, armor: 0, slowable: true },
  beetle: { name: 'Beetle', hp: 70, speed: 0.9, reward: 9, armor: 3, slowable: true },
  snail: { name: 'Snail', hp: 150, speed: 0.55, reward: 14, armor: 0, slowable: false },
  wasp: { name: 'Wasp', hp: 32, speed: 2.3, reward: 6, armor: 0, slowable: true },
  queen: { name: 'Queen Beetle', hp: 760, speed: 0.6, reward: 80, armor: 4, slowable: true },
};

export interface MapDef { name: string; path: [number, number][] }
// paths are lists of cell corners joined by straight runs; the first and last sit just off the board
export const MAPS: MapDef[] = [
  { name: 'Garden Path', path: [[-1, 2], [4, 2], [4, 7], [9, 7], [9, 2], [13, 2], [13, 8], [16, 8]] },
  { name: 'Veggie Patch', path: [[-1, 8], [2, 8], [2, 1], [6, 1], [6, 6], [11, 6], [11, 3], [14, 3], [14, 8], [16, 8]] },
  { name: 'Pond Loop', path: [[-1, 5], [3, 5], [3, 1], [12, 1], [12, 8], [6, 8], [6, 4], [9, 4], [9, 6], [16, 6]] },
];

export interface Bug { id: number; kind: BugKind; hp: number; maxHp: number; d: number; slow: number; slowFor: number; x: number; y: number; hitFlash: number }
export interface Tower { id: number; kind: TowerKind; cx: number; cy: number; level: number; form: number; cool: number; spent: number; aim: number }
export interface Shot { kind: TowerKind; form: number; x: number; y: number; tx: number; ty: number; target: number; damage: number; splash: number; t: number; dur: number; sx: number; sy: number }
export type Event =
  | { type: 'shoot'; kind: TowerKind; x: number; y: number } | { type: 'hit'; kind: TowerKind; form: number; x: number; y: number; r: number }
  | { type: 'zap'; points: [number, number][]; form: number } | { type: 'pop'; bug: BugKind; x: number; y: number; reward: number }
  | { type: 'leak'; bug: BugKind; lives: number } | { type: 'wave'; n: number } | { type: 'waveClear'; n: number; bonus: number }
  | { type: 'win' } | { type: 'lose' };

interface Group { kind: BugKind; count: number; gap: number; delay: number }
/** The bugs in wave n (1-based). Health grows each wave. */
export function waveGroups(n: number): Group[] {
  const g: Group[] = [];
  g.push({ kind: 'ant', count: 6 + n * 2, gap: Math.max(0.35, 0.9 - n * 0.03), delay: 0 });
  if (n >= 3) g.push({ kind: 'beetle', count: Math.floor(n / 2) + 1, gap: 1.4, delay: 3 });
  if (n >= 5) g.push({ kind: 'wasp', count: n, gap: 0.45, delay: 6 });
  if (n >= 7) g.push({ kind: 'snail', count: Math.floor((n - 5) / 2), gap: 2.2, delay: 4 });
  if (n % 5 === 0) g.push({ kind: 'queen', count: n / 5, gap: 4, delay: 10 });
  return g;
}
export const hpScale = (n: number) => Math.pow(1.14, n - 1);

export class Game {
  path: { x: number; y: number }[];
  segLen: number[] = [];
  pathLen = 0;
  onPath = new Set<number>();
  bugs: Bug[] = [];
  towers: Tower[] = [];
  shots: Shot[] = [];
  coins = START_COINS;
  lives = LIVES;
  wave = 0;            // waves started
  waveRunning = false;
  over = false; won = false;
  popped = 0;
  events: Event[] = [];
  private spawnQ: { kind: BugKind; at: number }[] = [];
  private clock = 0;
  private nextId = 1;

  constructor(public map: MapDef) {
    this.path = map.path.map(([cx, cy]) => ({ x: (cx + 0.5) * CELL, y: (cy + 0.5) * CELL }));
    for (let i = 0; i < this.path.length - 1; i++) {
      const a = this.path[i], b = this.path[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y);
      this.segLen.push(l); this.pathLen += l;
      const [ax, ay] = map.path[i], [bx, by] = map.path[i + 1];
      for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x++) for (let y = Math.min(ay, by); y <= Math.max(ay, by); y++) {
        if (x >= 0 && x < COLS && y >= 0 && y < ROWS) this.onPath.add(y * COLS + x);
      }
    }
  }
  /** Position along the path at distance d. */
  at(d: number) {
    let i = 0;
    while (i < this.segLen.length - 1 && d > this.segLen[i]) { d -= this.segLen[i]; i++; }
    const a = this.path[i], b = this.path[i + 1], t = Math.min(1, d / this.segLen[i]);
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  }
  canBuild(cx: number, cy: number) {
    return cx >= 0 && cy >= 0 && cx < COLS && cy < ROWS && !this.onPath.has(cy * COLS + cx) && !this.towers.some(t => t.cx === cx && t.cy === cy);
  }
  towerAt(cx: number, cy: number) { return this.towers.find(t => t.cx === cx && t.cy === cy) ?? null; }
  build(kind: TowerKind, cx: number, cy: number) {
    const cost = TOWERS[kind].levels[0].cost;
    if (this.over || !this.canBuild(cx, cy) || this.coins < cost) return null;
    this.coins -= cost;
    const t: Tower = { id: this.nextId++, kind, cx, cy, level: 0, form: -1, cool: 0.2, spent: cost, aim: 0 };
    this.towers.push(t);
    return t;
  }
  upgradeCost(t: Tower) { return t.level >= 2 ? null : t.level === 1 ? TOWERS[t.kind].forms[0].cost : TOWERS[t.kind].levels[t.level + 1].cost; }
  /** The last upgrade turns the gadget into one of its two forms. */
  upgrade(t: Tower, form = 0) {
    const c = this.upgradeCost(t);
    if (c === null || this.coins < c || this.over) return false;
    this.coins -= c; t.spent += c; t.level++; if (t.level === 2) t.form = form;
    return true;
  }
  sellValue(t: Tower) { return Math.floor(t.spent * SELL_BACK); }
  sell(t: Tower) {
    if (this.over) return;
    this.coins += this.sellValue(t);
    this.towers.splice(this.towers.indexOf(t), 1);
  }
  /** Start the next wave. Calling it early (while bugs are still out) pays a bonus; the current wave's clear bonus is kept and paid once the field is clear. */
  startWave() {
    if (this.over || this.wave >= WAVES) return false;
    if (this.waveRunning && this.spawnQ.length) return false;   // still spawning
    const early = this.bugs.length > 0;
    if (early) this.owed += this.clearBonus();
    this.wave++;
    this.waveRunning = true;
    let t = this.clock + 0.3;
    for (const grp of waveGroups(this.wave)) {
      t += grp.delay * 0.4;
      for (let i = 0; i < grp.count; i++) this.spawnQ.push({ kind: grp.kind, at: t + i * grp.gap });
    }
    this.spawnQ.sort((a, b) => a.at - b.at);
    if (early) this.coins += 5 + this.wave;
    this.events.push({ type: 'wave', n: this.wave });
    return true;
  }
  private owed = 0;   // clear bonuses of waves cut short by an early call
  private clearBonus() { return 10 + this.wave * 2; }
  get spawning() { return this.spawnQ.length > 0; }

  step(dt: number) {
    if (this.over) return;
    this.clock += dt;
    while (this.spawnQ.length && this.spawnQ[0].at <= this.clock) {
      const s = this.spawnQ.shift()!, B = BUGS[s.kind], hp = Math.round(B.hp * hpScale(this.wave));
      const p = this.at(0);
      this.bugs.push({ id: this.nextId++, kind: s.kind, hp, maxHp: hp, d: 0, slow: 0, slowFor: 0, x: p.x, y: p.y, hitFlash: 0 });
    }
    // move bugs
    for (const b of [...this.bugs]) {
      b.slowFor = Math.max(0, b.slowFor - dt); if (b.slowFor === 0) b.slow = 0;
      b.hitFlash = Math.max(0, b.hitFlash - dt);
      b.d += BUGS[b.kind].speed * CELL * (1 - b.slow) * dt;
      const p = this.at(b.d); b.x = p.x; b.y = p.y;
      if (b.d >= this.pathLen) {
        this.bugs.splice(this.bugs.indexOf(b), 1);
        const bite = b.kind === 'queen' ? 5 : 1;
        this.lives = Math.max(0, this.lives - bite);
        this.events.push({ type: 'leak', bug: b.kind, lives: this.lives });
        if (this.lives === 0) { this.over = true; this.events.push({ type: 'lose' }); return; }
      }
    }
    // towers
    for (const t of this.towers) {
      t.cool -= dt;
      if (t.cool > 0) continue;
      const S = statsOf(t);
      const tx = (t.cx + 0.5) * CELL, ty = (t.cy + 0.5) * CELL, range = S.range * CELL;
      const inRange = this.bugs.filter(b => Math.hypot(b.x - tx, b.y - ty) <= range);
      if (!inRange.length) continue;
      t.cool = 1 / S.rate;
      if (t.kind === 'honey') {
        // a sticky pulse: slows and nibbles everything nearby
        for (const b of inRange) { this.damage(b, S.damage); if (BUGS[b.kind].slowable || S.sticksSnails) { b.slow = Math.max(b.slow, S.slow); b.slowFor = 1.2; } }
        this.events.push({ type: 'hit', kind: 'honey', form: t.form, x: tx, y: ty, r: range });
        continue;
      }
      // aim at the bug furthest along (the Big Bolt picks the toughest one instead)
      inRange.sort((a, b) => b.d - a.d);
      const target = t.kind === 'zapper' && t.form === 1 ? inRange.reduce((a, b) => (b.hp > a.hp ? b : a)) : inRange[0];
      t.aim = Math.atan2(target.y - ty, target.x - tx);
      if (t.kind === 'zapper') {
        const pts: [number, number][] = [[tx, ty]];
        const hit = new Set<number>();
        let cur: Bug | undefined = target, dmg = S.damage;
        for (let k = 0; k < S.chain && cur; k++) {
          hit.add(cur.id); pts.push([cur.x, cur.y]);
          this.damage(cur, dmg); dmg *= 0.8;
          const from: Bug = cur;
          cur = this.bugs.filter(b => !hit.has(b.id) && Math.hypot(b.x - from.x, b.y - from.y) < CELL * 1.8)
            .sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))[0];
        }
        this.events.push({ type: 'zap', points: pts, form: t.form });
        continue;
      }
      // squirter and catapult throw something that takes time to arrive
      const dur = t.kind === 'squirt' ? 0.15 : 0.55;
      for (const q of inRange.slice(0, S.targets ?? 1)) {
        let aimX = q.x, aimY = q.y;
        if (t.kind === 'catapult') {   // lead the target a little
          const p = this.at(q.d + BUGS[q.kind].speed * CELL * (1 - q.slow) * dur); aimX = p.x; aimY = p.y;
        }
        this.shots.push({ kind: t.kind, form: t.form, x: tx, y: ty, sx: tx, sy: ty, tx: aimX, ty: aimY, target: q.id, damage: S.damage, splash: S.splash * CELL, t: 0, dur });
      }
      this.events.push({ type: 'shoot', kind: t.kind, x: tx, y: ty });
    }
    // shots
    for (const s of [...this.shots]) {
      s.t += dt;
      if (s.kind === 'squirt') { const b = this.bugs.find(q => q.id === s.target); if (b) { s.tx = b.x; s.ty = b.y; } }
      const k = Math.min(1, s.t / s.dur);
      s.x = s.sx + (s.tx - s.sx) * k; s.y = s.sy + (s.ty - s.sy) * k;
      if (k < 1) continue;
      this.shots.splice(this.shots.indexOf(s), 1);
      if (s.kind === 'squirt') { const b = this.bugs.find(q => q.id === s.target); if (b) this.damage(b, s.damage); this.events.push({ type: 'hit', kind: 'squirt', form: s.form, x: s.tx, y: s.ty, r: 6 }); }
      else {
        for (const b of this.bugs.filter(q => Math.hypot(q.x - s.tx, q.y - s.ty) <= s.splash)) this.damage(b, s.damage);
        this.events.push({ type: 'hit', kind: 'catapult', form: s.form, x: s.tx, y: s.ty, r: s.splash });
      }
    }
    // wave finished?
    if (this.waveRunning && !this.spawnQ.length && !this.bugs.length) {
      this.waveRunning = false;
      const bonus = this.clearBonus() + this.owed; this.owed = 0;
      this.coins += bonus;
      this.events.push({ type: 'waveClear', n: this.wave, bonus });
      if (this.wave >= WAVES) { this.over = true; this.won = true; this.events.push({ type: 'win' }); }
    }
  }
  private damage(b: Bug, amount: number) {
    if (b.hp <= 0) return;
    b.hp -= Math.max(1, amount - BUGS[b.kind].armor);
    b.hitFlash = 0.1;
    if (b.hp <= 0) {
      const i = this.bugs.indexOf(b); if (i >= 0) this.bugs.splice(i, 1);
      const reward = BUGS[b.kind].reward;
      this.coins += reward; this.popped++;
      this.events.push({ type: 'pop', bug: b.kind, x: b.x, y: b.y, reward });
    }
  }
  get stars() { return !this.won ? 0 : this.lives >= 18 ? 3 : this.lives >= 10 ? 2 : 1; }
  drain() { const e = this.events; this.events = []; return e; }
}
