# Tower Defense

**Status: Finished (v1.4, December 2026).** Playable on desktop and phones, installable, plays offline.

A garden tower defense game. Ants, beetles, snails, wasps and a Queen Beetle march along the dirt path toward your picnic basket. Build squirters, pebble catapults, honey pots and bug zappers beside the path to stop all 15 waves.

**Play:** https://zach-shirley.github.io/tower-defense/

![Tower Defense: gadgets beside a winding garden path, wave 4 cleared](docs/screenshot.png)

## How to play

- Press **Play** and you're in the garden. The first game shows good spots to build on and explains each thing when it comes up: every new bug gets a one-line note before its wave.
- Pick a gadget in the bar at the bottom, then tap or click the grass to build it. Popping bugs earns coins.
- **Next** at the top shows which bugs are in the next wave and how many.
- **Squirter** (50): quick water shots. **Pebble Catapult** (80): lobs pebbles that splash a group. **Honey Pot** (60): a sticky pulse that slows every bug nearby (snails don't care). **Bug Zapper** (130): a spark that jumps from bug to bug.
- Tap a gadget to see its range, **upgrade** it or **sell** it for 70% of what you spent. The second and last upgrade is a choice of two, and you can see it on the gadget:

  | Gadget | One choice | The other |
  | --- | --- | --- |
  | Squirter | **Power Hose**: hard, long shots that crack shells | **Sprinkler**: sprays 3 bugs at once |
  | Pebble Catapult | **Big Boulder**: one huge, slow rock | **Pebble Shower**: 3 pebbles at 3 places |
  | Honey Pot | **Extra Sticky**: slows more bugs, even snails | **Hot Honey**: burns every bug it slows |
  | Bug Zapper | **Long Chain**: jumps through 8 bugs | **Big Bolt**: one giant zap at the toughest bug |

- Beetles and the Queen have tough shells, so tiny hits do less to them.
- Press **▶ Wave** to send the next wave, and clearing a wave pays a bonus. Sending a wave while bugs are still out pays extra. **×2** doubles the speed.
- Each bug that reaches the basket eats a slice (the Queen eats 5). You start with 20. Stop all 15 waves to save the picnic: 18 or more slices left is 3 stars, 10 or more is 2.
- **The night picnic:** after wave 15 you can stay for the night with the same garden. Night waves never stop and toughen quickly. **Moths** join in: they fly straight over the grass instead of following the path. You choose one of three treats at dusk and after every second night wave, such as harder-hitting Squirters or 6 slices back. The garden is saved at dusk and after each night wave, so you can leave and go on later, or try the night again from dusk with the 🌙 button on the map.
- **Maps:** Garden Path, Veggie Patch and Pond Loop. Stars, the best wave and the longest night are saved for each.
- **Keyboard:** 1–4 pick a gadget, arrows move the cursor, Space or Enter builds or selects, U upgrades (Q or E picks the last upgrade), X sells, N sends the next wave, F toggles speed, Esc deselects or pauses.

## Run it locally

```
npm install
npm run dev        # http://127.0.0.1:5541
npm test
npm run build      # base "/"
BASE_PATH=/play/tower-defense/ npm run build   # or: npx vite build --base=/play/tower-defense/
```

On Git Bash for Windows, set `MSYS_NO_PATHCONV=1` before passing `BASE_PATH`. When previewing a base-path build, pass the same `BASE_PATH` to `vite preview`. The live site is built by GitHub Actions (`.github/workflows/pages.yml`) with `BASE_PATH=/tower-defense/`.

## How it works

Vite and TypeScript with no runtime dependencies, drawn on a 2D canvas. `src/engine.ts` holds the rules apart from the drawing. It covers the 16×10 board and paths, gadget stats for two levels and two final forms each, bugs with health, speed, armour and slowing, and wave lists that grow and get tougher each wave (a Queen every fifth wave). It also handles targeting (each gadget aims at the bug furthest along), splash, chain sparks, coins and stars. On tall phone screens the board turns sideways so it fills the screen, and taps and arrow keys still go where you see. All music and sound effects are synthesised in code with Web Audio (`src/audio.ts`): an original garden waltz, water squirts, splats, zaps and pops. `build/pwa-plugin.ts` writes a service worker that precaches the build relative to its own scope.

## Verification

- `npm test` (23 tests, 9 of them for the night picnic: staying on, moths, treats and the saved garden): both final upgrades cost the same and do what they say; paths run in straight lines from edge to edge with plenty of grass to build on; building, refusing the path and taken cells, upgrading and selling; waves grow and every fifth has a Queen; with no gadgets the picnic is lost; honey slows bugs; sending a wave early pays a bonus and keeps the current clear bonus; blocked storage is harmless; a plain build-and-upgrade strategy beats all 15 waves on every map (keeping 10–15 slices); two squirters alone are not enough.
- Night balance, simulated 48 times with random treats: every run reached the night and lasted 4 to 15 night waves, 6 to 16 minutes on average depending on the map at normal speed. No single treat was clearly the best.
- Headless Chromium (Playwright): how-to, menu, building with clicks and with the keyboard, refusing a path cell, waves at ×2, the gadget panel with upgrade and sell, a strong defence holding several live waves, pause, a win (stars saved on the menu, Space can't press an end-screen button) and a loss, and phone portrait (sideways board) and landscape with touch building. The board is kept clear of the gadget bar on every screen. No console errors.
- Haiku play-test on the live site (real clicks, keyboard, phone portrait and landscape with touch). It found that the Upgrade button looked enabled when you couldn't afford it, that the first Queen Beetle wave was a sharp spike that the Squirter barely scratched, and that a tap on the path gave no message. v1.1 fixes all three: "Not enough coins" and "Can't build there" messages, a weaker first Queen (armor 4, less health), and armor explained in the how-to and gadget panel.
- Not tested: real phones and how the music sounds on phone speakers.

## Known limitations

- A night is saved between waves only: leaving in the middle of a wave goes back to the start of it.
- Stars and best waves are stored per device (localStorage).

## Story

Part of Foundry's Arcade Classics set: quick, original takes on well-known genres for the Foundry Arcade, a hub of browser games aimed at roughly 11 to 13 year olds. Tower defense is a familiar genre. This game's own pieces are the garden-bug parade and picnic basket, the four garden gadgets, the maps and the waves.

## AI assistance and Zach's role

Claude Code (Anthropic) wrote the code, art, synthesised audio and tests. Zach Shirley chose to build a quick set of original genre games for his arcade, set the rules for originality and publication, and owns the project.

## Attribution

- No third-party assets. Fonts and emoji come from the visitor's own system.

## License

All rights reserved; source is public to read.
