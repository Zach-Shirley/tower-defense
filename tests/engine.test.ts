import { describe, expect, it } from 'vitest';
import { BUGS, CELL, COLS, Game, LIVES, MAPS, ROWS, START_COINS, TOWERS, TOWER_KINDS, WAVES, statsOf, waveGroups, type BugKind, type TowerKind } from '../src/engine';
import { load, store } from '../src/store';

const DT = 1 / 30;
/** How much path a tower at (cx, cy) with this range would cover. */
function coverage(g: Game, cx: number, cy: number, range: number) {
  let n = 0;
  for (let d = 0; d < g.pathLen; d += 8) { const p = g.at(d); if (Math.hypot(p.x - (cx + 0.5) * CELL, p.y - (cy + 0.5) * CELL) <= range * CELL) n++; }
  return n;
}
/** A plain strategy a kid might use: squirters first, then a mix, then upgrades. */
function autoplay(g: Game, maxSecs = 2000) {
  const cells: { cx: number; cy: number }[] = [];
  for (let cy = 0; cy < ROWS; cy++) for (let cx = 0; cx < COLS; cx++) if (g.canBuild(cx, cy)) cells.push({ cx, cy });
  const ranked = {} as Record<TowerKind, { cx: number; cy: number }[]>;
  for (const k of ['squirt', 'catapult', 'honey', 'zapper'] as TowerKind[]) {
    const r = TOWERS[k].levels[0].range;
    ranked[k] = cells.map(c => ({ ...c, v: coverage(g, c.cx, c.cy, r) })).sort((a, b) => b.v - a.v);
  }
  const best = (kind: TowerKind) => ranked[kind].find(c => g.canBuild(c.cx, c.cy));
  const plan: TowerKind[] = ['squirt', 'squirt', 'catapult', 'squirt', 'honey', 'catapult', 'zapper', 'squirt', 'catapult', 'honey', 'zapper', 'catapult', 'zapper'];
  let next = 0;
  const spend = () => {
    for (let guard = 0; guard < 30; guard++) {
      if (next < plan.length) {
        const k = plan[next], c = g.coins >= TOWERS[k].levels[0].cost ? best(k) : undefined;
        if (c) { g.build(k, c.cx, c.cy); next++; continue; }
        if (next < 4) return;
      }
      const up = g.towers.filter(t => g.upgradeCost(t) !== null).sort((a, b) => g.upgradeCost(a)! - g.upgradeCost(b)!)[0];
      if (up && g.coins >= g.upgradeCost(up)! && (next >= plan.length || g.coins > 200)) { g.upgrade(up); continue; }
      return;
    }
  };
  let shop = 0;
  for (let t = 0; t < maxSecs && !g.over; t += DT) {
    shop -= DT;
    if (shop <= 0) { spend(); shop = 1; }
    if (!g.waveRunning) g.startWave();
    g.step(DT);
  }
}

describe('maps', () => {
  it('paths start off the left edge, end off the right edge, and run in straight lines', () => {
    for (const m of MAPS) {
      expect(m.path[0][0]).toBe(-1); expect(m.path[m.path.length - 1][0]).toBe(COLS);
      for (let i = 1; i < m.path.length; i++) expect(m.path[i][0] === m.path[i - 1][0] || m.path[i][1] === m.path[i - 1][1]).toBe(true);
      const g = new Game(m);
      expect(g.onPath.size).toBeGreaterThan(20);
      let free = 0; for (let cy = 0; cy < ROWS; cy++) for (let cx = 0; cx < COLS; cx++) if (g.canBuild(cx, cy)) free++;
      expect(free).toBeGreaterThan(60);
    }
  });
});

describe('building', () => {
  it('build costs coins, not on the path or on another tower; upgrade and sell', () => {
    const g = new Game(MAPS[0]);
    expect(g.build('squirt', 0, 2)).toBeNull();            // path
    const t = g.build('squirt', 1, 1)!;
    expect(g.coins).toBe(START_COINS - 50);
    expect(g.build('honey', 1, 1)).toBeNull();             // taken
    expect(g.upgrade(t)).toBe(true); expect(t.level).toBe(1);
    const before = g.coins; g.sell(t);
    expect(g.coins).toBe(before + Math.floor((50 + 45) * 0.7));
    expect(g.towers.length).toBe(0);
  });
});

describe('the last upgrade', () => {
  it('is a choice of two forms at the same price', () => {
    for (const k of TOWER_KINDS) for (const form of [0, 1]) {
      const g = new Game(MAPS[0]); g.coins = 2000;
      const t = g.build(k, 1, 1)!;
      g.upgrade(t); expect(t.form).toBe(-1);
      const c = g.coins, price = g.upgradeCost(t)!;
      expect(g.upgrade(t, form)).toBe(true);
      expect(c - g.coins).toBe(price); expect(t.form).toBe(form);
      expect(statsOf(t)).toBe(TOWERS[k].forms[form]);
      expect(TOWERS[k].forms[0].cost).toBe(TOWERS[k].forms[1].cost);
      expect(g.upgradeCost(t)).toBeNull(); expect(g.upgrade(t, form)).toBe(false);
    }
  });
  const bug = (g: Game, kind: BugKind, d: number, hp = 500) => { const p = g.at(d); g.bugs.push({ id: 1000 + g.bugs.length, kind, hp, maxHp: hp, d, slow: 0, slowFor: 0, x: p.x, y: p.y, hitFlash: 0 }); return g.bugs[g.bugs.length - 1]; };
  const full = (g: Game, k: TowerKind, form: number) => { g.coins = 2000; const t = g.build(k, 1, 1)!; g.upgrade(t); g.upgrade(t, form); return t; };
  it('a Sprinkler hits three bugs at once', () => {
    const g = new Game(MAPS[0]); full(g, 'squirt', 1);
    const bs = [80, 100, 120, 140].map(d => bug(g, 'ant', d));
    for (let i = 0; i < 12; i++) g.step(DT);
    expect(bs.filter(b => b.hp < 500).length).toBe(3);
  });
  it('a Big Bolt picks the toughest bug, not the one in front', () => {
    const g = new Game(MAPS[0]); full(g, 'zapper', 1);
    const front = bug(g, 'ant', 150), tough = bug(g, 'beetle', 90, 900);
    for (let i = 0; i < 8; i++) g.step(DT);
    expect(front.hp).toBe(500); expect(tough.hp).toBeLessThan(900);
  });
  it('Extra Sticky slows snails, Hot Honey does not', () => {
    for (const [form, slowed] of [[0, true], [1, false]] as const) {
      const g = new Game(MAPS[0]); full(g, 'honey', form);
      const s = bug(g, 'snail', 100);
      for (let i = 0; i < 8; i++) g.step(DT);
      expect(s.slow > 0).toBe(slowed);
    }
  });
});

describe('waves', () => {
  it('waves grow and every fifth has a queen', () => {
    const count = (n: number) => waveGroups(n).reduce((a, g) => a + g.count, 0);
    for (let n = 2; n <= WAVES; n++) expect(count(n)).toBeGreaterThan(count(n - 1) - 1);
    expect(waveGroups(5).some(g => g.kind === 'queen')).toBe(true);
    expect(waveGroups(4).some(g => g.kind === 'queen')).toBe(false);
  });
  it('with no gadgets, bugs eat the picnic and the game is lost', () => {
    const g = new Game(MAPS[0]);
    for (let t = 0; t < 600 && !g.over; t += DT) { if (!g.waveRunning) g.startWave(); g.step(DT); }
    expect(g.over).toBe(true); expect(g.won).toBe(false); expect(g.lives).toBe(0);
  });
  it('honey slows bugs (but not snails)', () => {
    const g = new Game(MAPS[0]);
    g.build('honey', 1, 1);
    g.startWave();
    for (let t = 0; t < 4; t += DT) g.step(DT);
    expect(g.bugs.some(b => b.slow > 0)).toBe(true);
    expect(BUGS.snail.slowable).toBe(false);
  });
  it('calling a wave early pays a bonus', () => {
    const g = new Game(MAPS[0]);
    g.startWave(); for (let t = 0; t < 30; t += DT) g.step(DT);
    if (g.bugs.length === 0) return;   // nothing out: no bonus to check
    const c = g.coins; g.startWave();
    expect(g.coins).toBeGreaterThan(c);
  });
  it('an early wave keeps the clear bonus of the wave it cuts short', () => {
    const g = new Game(MAPS[0]);
    g.startWave(); while (g.spawning) g.step(DT);
    expect(g.bugs.length).toBeGreaterThan(0);
    const c = g.coins; g.startWave();
    expect(g.coins - c).toBe(5 + 2);                        // the early bonus for wave 2
    while (g.spawning) g.step(DT);
    g.bugs.length = 0; const d = g.coins; g.step(DT);
    expect(g.coins - d).toBe((10 + 1 * 2) + (10 + 2 * 2));  // both clear bonuses
  });
});

describe('a whole game', () => {
  it('a plain strategy beats all 15 waves on every map', () => {
    for (const m of MAPS) {
      const g = new Game(m);
      autoplay(g);
      expect(g.won, `${m.name}: wave ${g.wave}, lives ${g.lives}`).toBe(true);
      expect(g.lives).toBeGreaterThan(0);
    }
  }, 120000);
  it('the end waves are a real test: a few squirters alone are not enough', () => {
    const g = new Game(MAPS[0]);
    g.build('squirt', 3, 1); g.build('squirt', 5, 3);
    for (let t = 0; t < 2000 && !g.over; t += DT) { if (!g.waveRunning) g.startWave(); g.step(DT); }
    expect(g.won).toBe(false);
    expect(LIVES).toBe(20);
  }, 120000);
});

describe('saving', () => {
  it('blocked storage reads as empty and never throws', () => {
    const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('blocked'); } });
    try {
      expect(load('x')).toBeNull();
      expect(() => store('x', '1')).not.toThrow();
    } finally {
      if (had) Object.defineProperty(globalThis, 'localStorage', had); else delete (globalThis as Record<string, unknown>).localStorage;
    }
  });
});
