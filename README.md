# Sepakbola Merdeka

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/gdddam/sepakbola-merdeka/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/gdddam/sepakbola-merdeka/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A complete, original 5v5 arcade soccer game that plays offline in a desktop
browser from its own static files. Built for the [make.fun "Make the best
soccer game" bounty](https://make.fun/bounty/best-soccer-game-20261207-1600).

Two neighbourhood teams — **Garuda Merah** (red, yours) against **Komodo
Biru** (blue, AI) — play two 60-second halves on a floodlit kampung pitch.
Pass, press, sprint, shoot, and mind your stamina: a tired player runs
slower and tackles worse. The crowd jumps when the ball crosses the line.

## Play

Open `game/index.html` in a desktop browser (or serve `game/` with any
static server). No network request is made; all sound is synthesized live
with WebAudio.

| Input | Action |
| --- | --- |
| WASD / arrow keys | Move the controlled player (ringed; auto-switches to the player nearest the ball, Tab cycles) |
| Left mouse click | Pass toward the click (ground pass to the teammate in that direction) |
| Hold Space, release | Charge and shoot at goal (aim slightly with the mouse) |
| Right mouse click | Shoot at goal |
| Shift | Sprint (drains stamina) |
| E or left click off the ball | Sliding tackle (cooldown; a miss leaves you down briefly) |
| P / Esc | Pause |
| Enter / Space / click | Kick off, continue |
| R | Play again after full time |

Match rules: kickoff after every goal, throw-ins from the touchline,
goalkeeper dives, posts bounce. Halftime at 01:00, full time at 02:00.

## Layout

- `main.ts` — Node 22 entrypoint: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with the vendored make.fun library.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `game/` — the game itself: `index.html` plus ES modules under `src/`
  (`config`, `random`, `audio`, `input`, `world`, `render`, `shots`, `main`).
- `screenshots/` — four real renders of the game running in a browser.
- `shots.json` — the `?shot=` scenes behind each screenshot.

Screenshot scenes (`?shot=title|play|goal|fulltime&seed=N`) stage a real
match by playing the game's own rules forward with an autopilot, so every
screenshot is a genuine render of the game's code.
