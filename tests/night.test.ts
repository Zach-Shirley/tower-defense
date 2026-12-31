import { describe, expect, it } from 'vitest';
import { CELL, Game, LIVES, MAPS, TREAT_KINDS, WAVES, statsOf, treatCoins, waveGroups } from '../src/engine';

const DT = 1 / 30;
/** A garden that has just seen off wave 15. */
function won(map = 0) {
  const g = new Game(MAPS[map]);
  g.coins = 5000;
  g.build('squirt', 1, 1); const z = g.build('zapper', 3, 3)!; g.upgrade(z); g.upgrade(z, 1); g.build('honey', 5, 5);
  g.wave = WAVES - 1; g.startWave();
  while (g.spawning) g.step(DT);
  g.bugs.length = 0; g.step(DT);
  return g;
}
const clearWave = (g: Game) => { g.startWave(); while (g.spawning) { g.bugs.length = 0; g.step(DT); } g.bugs.length = 0; g.step(DT); };

describe('staying for the night', () => {
  it('is only open once the day is won, and keeps the garden', () => {
    expect(new Game(MAPS[0]).stayForNight()).toBe(false);
    const g = won(), coins = g.coins, stars = g.stars;
    expect(g.won && g.over).toBe(true); expect(g.startWave()).toBe(false);
    expect(g.stayForNight()).toBe(true);
    expect([g.over, g.coins, g.towers.length, g.stars]).toEqual([false, coins, 3, stars]);
    expect(g.stayForNight()).toBe(false);
  });
  it('waits for the treat, then goes on past wave 15 without ending', () => {
    const g = won(); g.stayForNight();
    expect(g.treatsDue).toBe(1); expect(g.startWave()).toBe(false);
    g.take('range'); expect(g.treatsDue).toBe(0);
    clearWave(g); expect([g.wave, g.over, g.treatsDue]).toEqual([16, false, 0]);
    clearWave(g); expect([g.wave, g.over, g.treatsDue]).toEqual([17, false, 1]);
  });
  it('every night wave has bugs, and queens come every fifth', () => {
    for (let n = WAVES + 1; n < WAVES + 40; n++) { expect(waveGroups(n).every(q => q.count > 0 && q.gap > 0)).toBe(true); expect(waveGroups(n).some(q => q.kind === 'queen')).toBe(n % 5 === 0); }
    for (let n = 1; n <= WAVES; n++) expect(waveGroups(n).some(q => q.kind === 'moth')).toBe(false);
  });
});

describe('moths', () => {
  it('fly straight from the anthill to the basket, off the path', () => {
    for (const m of MAPS) {
      const g = new Game(m), a = g.path[0], b = g.path[g.path.length - 1], mid = g.where('moth', g.pathLen / 2);
      expect(g.where('moth', 0)).toEqual(a); expect(g.where('moth', g.pathLen)).toEqual(b);
      expect(mid.x).toBeCloseTo((a.x + b.x) / 2); expect(mid.y).toBeCloseTo((a.y + b.y) / 2);
    }
  });
  it('keep their own speed over the ground', () => {
    const g = new Game(MAPS[0]); g.bugs.push({ id: 1, kind: 'moth', hp: 50, maxHp: 50, d: 0, slow: 0, slowFor: 0, x: 0, y: 0, hitFlash: 0 });
    g.step(DT); const p = { ...g.bugs[0] }; for (let i = 0; i < 30; i++) g.step(DT);
    expect(Math.hypot(g.bugs[0].x - p.x, g.bugs[0].y - p.y)).toBeCloseTo(0.8 * CELL, 0);
  });
});

describe('treats', () => {
  it('offers three different ones, the same three if asked again, and none for gadgets you lack', () => {
    const g = won(); g.stayForNight();
    for (let seed = 1; seed < 40; seed++) {
      const o = g.offer(seed);
      expect(new Set(o).size).toBe(3); expect(g.offer(seed)).toEqual(o);
      expect(o).not.toContain('catapult'); expect(o).not.toContain('slices');   // no catapults here, and the basket is full
    }
  });
  it('do what they say', () => {
    const g = won(), [sq, za, ho] = g.towers; g.stayForNight();
    const pickOne = (k: (typeof TREAT_KINDS)[number]) => { g.taken = 0; expect(g.take(k)).toBe(true); };
    pickOne('squirt'); expect(g.stats(sq).damage).toBeCloseTo(statsOf(sq).damage * 1.3); expect(g.stats(za)).toEqual(statsOf(za));
    pickOne('range'); expect(g.stats(za).range).toBeCloseTo(statsOf(za).range * 1.08);
    pickOne('honey'); expect(g.stats(ho).range).toBeCloseTo(statsOf(ho).range * 1.28);
    const c = g.coins; pickOne('coins'); expect(g.coins - c).toBe(treatCoins(WAVES));
    g.lives = 9; pickOne('slices'); expect(g.lives).toBe(15); g.lives = 18; pickOne('slices'); expect(g.lives).toBe(LIVES);
    g.taken = 1; expect(g.take('range')).toBe(false);
  });
});

describe('the saved night', () => {
  it('comes back just as it was', () => {
    const g = won(1); g.stayForNight(); g.take('range'); clearWave(g);
    const r = Game.restore(MAPS[1], JSON.stringify(g.save()))!;
    expect(r.save()).toEqual(g.save()); expect([r.night, r.over, r.won]).toEqual([true, false, true]);
    expect(r.startWave()).toBe(true);
  });
  it('is ignored when it makes no sense', () => {
    const ok = won(); ok.stayForNight(); const s = ok.save();
    for (const bad of [null, '', '{', '[]', '{}', JSON.stringify({ ...s, wave: 3 }), JSON.stringify({ ...s, lives: 0 }), JSON.stringify({ ...s, towers: [['cannon', 1, 1, 0, -1, 50]] }), JSON.stringify({ ...s, towers: [['squirt', 0, 2, 0, -1, 50]] }), JSON.stringify({ ...s, towers: [['squirt', 1, 1, 2, -1, 50]] })]) expect(Game.restore(MAPS[0], bad)).toBeNull();
  });
});
