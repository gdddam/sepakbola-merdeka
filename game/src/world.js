// Sepakbola Merdeka — the match itself: players, ball, rules, stamina and AI.
// The world advances in fixed STEP slices and never touches the DOM, so the
// screenshot scenes can run it forward fast without a renderer.
import { FORMATION, HALF_SECONDS, MATCH_SECONDS, PITCH, STEP, TEAMS, TUNE } from './config.js';
import { clamp, dist, lerp, range } from './random.js';

export const EVENT_GOAL = 1;
export const EVENT_HALF = 2;
export const EVENT_FULL = 4;
export const EVENT_SAVE = 8;
export const EVENT_KICKOFF = 16;
export const EVENT_PASS = 32;
export const EVENT_SHOT = 64;
export const EVENT_TACKLE = 128;

const HALF_W = PITCH.width / 2;
const HALF_H = PITCH.height / 2;
const GOAL_HALF = PITCH.goalWidth / 2;

function makePlayer(team, index) {
  const def = TEAMS[team];
  return {
    team,
    index,
    role: FORMATION[index].role,
    name: def.names[index],
    num: index === 0 ? 1 : index + 1,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    face: def.attack > 0 ? 0 : Math.PI,
    stamina: 100,
    tackleCd: 0,
    decideT: 0, // AI re-decides pass / shoot / tackle only when this hits 0
    lungeT: 0,
    lungeHit: true,
    lungeX: 0,
    lungeY: 0,
    downT: 0,
    diveT: 0,
    homeX: 0,
    homeY: 0,
  };
}

export function createWorld(rng) {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let i = 0; i < 5; i += 1) players.push(makePlayer(team, i));
  }

  const state = {
    time: 0, // real seconds of play (clock pauses for goals, halves)
    half: 1,
    score: [0, 0],
    phase: 'kickoff', // kickoff | play | goal | halftime | fulltime
    phaseT: 0,
    players,
    ball: { x: 0, y: 0, vx: 0, vy: 0, z: 0, vz: 0, owner: null, lastTouch: 0, spin: 0 },
    controlled: 3, // index into players: the human's player (home MF by default)
    kickoffTeam: 0,
    goalId: 0,
    kickoffProtectT: 0, // after a kickoff, no pressing or tackling for a beat
    lastGoal: null, // {team, name, minute}
    scorers: [],
    stats: { shots: [0, 0], passes: [0, 0], saves: [0, 0] },
    cheer: 0, // 0..1, the crowd's excitement; the renderer reads it
    seed: 0,
  };

  function formationSpot(player) {
    const def = TEAMS[player.team];
    const f = FORMATION[player.index];
    // Spots are given for a team attacking right; mirror for the away side.
    const sx = f.x * PITCH.width * def.attack;
    const sy = f.y * PITCH.height;
    return { x: sx, y: sy };
  }

  function placeKickoff() {
    for (const p of players) {
      const spot = formationSpot(p);
      p.x = spot.x;
      p.y = spot.y;
      p.homeX = spot.x;
      p.homeY = spot.y;
      p.vx = 0;
      p.vy = 0;
      p.face = TEAMS[p.team].attack > 0 ? 0 : Math.PI;
      p.stamina = 100;
      p.tackleCd = 0;
      p.lungeT = 0;
      p.downT = 0;
      p.diveT = 0;
    }
    // The kickoff team's midfielder takes the ball at the centre spot.
    const taker = players[state.kickoffTeam * 5 + 3];
    state.ball.x = 0;
    state.ball.y = 0;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.z = 0;
    state.ball.vz = 0;
    state.ball.owner = taker;
    state.ball.lastTouch = state.kickoffTeam;
    taker.x = -TEAMS[state.kickoffTeam].attack * 24;
    taker.y = 0;
    // The human always drives a home player; auto-switch fixes the exact one.
    state.controlled = 3;
    state.kickoffProtectT = 1.1;
  }

  function reset(seed = 0) {
    state.seed = seed;
    state.time = 0;
    state.half = 1;
    state.score = [0, 0];
    state.phase = 'kickoff';
    state.phaseT = 0;
    state.kickoffTeam = 0;
    state.goalId = 0;
    state.lastGoal = null;
    state.scorers = [];
    state.stats = { shots: [0, 0], passes: [0, 0], saves: [0, 0] };
    state.cheer = 0;
    placeKickoff();
  }

  // The match clock, shown as 90 match minutes over 120 real seconds.
  function clock() {
    const total = (state.time / MATCH_SECONDS) * 90;
    const minutes = Math.floor(total);
    const seconds = Math.floor((total - minutes) * 60);
    return { minutes, seconds, minute: minutes + 1 };
  }

  function goalPoint(team) {
    return { x: TEAMS[team].attack * HALF_W, y: 0 };
  }

  function ownGoalPoint(team) {
    return { x: -TEAMS[team].attack * HALF_W, y: 0 };
  }

  function carrier() {
    return state.ball.owner;
  }

  function giveBall(player) {
    state.ball.owner = player;
    state.ball.lastTouch = player.team;
    state.ball.lastTouchPlayer = player;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.z = 0;
    state.ball.vz = 0;
  }

  function looseBall(vx, vy, vz = 0) {
    state.ball.owner = null;
    state.ball.vx = vx;
    state.ball.vy = vy;
    state.ball.vz = vz;
  }

  function nearestTeammate(player, exclude) {
    let best = null;
    let bestD = Infinity;
    for (const p of players) {
      if (p.team !== player.team || p === player || p === exclude) continue;
      const d = dist(player.x, player.y, p.x, p.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  // Choose the teammate a pass toward (x, y) should find: the one whose
  // direction from the carrier best matches the click, weighted by distance.
  function passTarget(from, tx, ty) {
    const want = Math.atan2(ty - from.y, tx - from.x);
    let best = null;
    let bestScore = Infinity;
    for (const p of players) {
      if (p.team !== from.team || p === from) continue;
      const d = dist(from.x, from.y, p.x, p.y);
      if (d < 30) continue;
      const ang = Math.atan2(p.y - from.y, p.x - from.x);
      let diff = Math.abs(ang - want);
      if (diff > Math.PI) diff = 2 * Math.PI - diff;
      // Prefer a forward mate with space; a backward pass is still possible.
      const forward = Math.cos(ang) * TEAMS[from.team].attack;
      const score = diff * 2.2 + d * 0.0022 - forward * 0.55;
      if (score < bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return best;
  }

  function doPass(from, tx, ty) {
    const target = passTarget(from, tx, ty);
    if (!target) return false;
    const leadX = target.x + target.vx * 0.25;
    const leadY = target.y + target.vy * 0.25;
    const d = Math.max(1, dist(from.x, from.y, leadX, leadY));
    const speed = Math.min(TUNE.passSpeed + d * 0.3, 640);
    state.ball.lastTouchPlayer = from;
    looseBall(((leadX - from.x) / d) * speed, ((leadY - from.y) / d) * speed);
    state.stats.passes[from.team] += 1;
    return true;
  }

  function doShoot(from, power, aimPitchY) {
    const attack = TEAMS[from.team].attack;
    const gx = attack * HALF_W;
    const gy = clamp(aimPitchY, -GOAL_HALF + 14, GOAL_HALF - 14);
    const d = Math.max(1, dist(from.x, from.y, gx, gy));
    const speed = TUNE.shotMinSpeed + TUNE.shotPowerSpeed * power;
    state.ball.lastTouchPlayer = from;
    looseBall(((gx - from.x) / d) * speed, ((gy - from.y) / d) * speed, 200 + 320 * power);
    state.stats.shots[from.team] += 1;
    return true;
  }

  function startTackle(player) {
    if (player.tackleCd > 0 || player.downT > 0 || player.lungeT > 0) return false;
    const ball = state.ball;
    const bx = ball.owner ? ball.owner.x : ball.x;
    const by = ball.owner ? ball.owner.y : ball.y;
    const d = dist(player.x, player.y, bx, by);
    if (d > TUNE.tackleRange + 26) return false;
    const ang = Math.atan2(by - player.y, bx - player.x);
    player.lungeT = TUNE.tackleLungeSeconds;
    player.lungeX = Math.cos(ang);
    player.lungeY = Math.sin(ang);
    player.lungeHit = false;
    player.tackleCd = TUNE.tackleCooldown;
    return true;
  }

  function goalScored(team) {
    const scorer = state.ball.lastTouchPlayer;
    const name = scorer && scorer.team === team ? scorer.name : TEAMS[team].names[4];
    state.score[team] += 1;
    state.goalId += 1;
    const minute = clock().minute;
    state.lastGoal = { team, name, minute };
    state.scorers.push({ team, name, minute });
    state.phase = 'goal';
    state.phaseT = 0;
    state.cheer = 1;
    state.kickoffTeam = 1 - team; // the conceded team restarts
    return EVENT_GOAL;
  }

  // The ball left the pitch: throw-in off the side, goal kick off the back.
  function restartAfterOut() {
    const ball = state.ball;
    const entitled = 1 - ball.lastTouch;
    let x = ball.x;
    let y = ball.y;
    if (Math.abs(ball.x) > HALF_W) {
      x = Math.sign(ball.x) * (HALF_W - 46);
      y = clamp(ball.y, -HALF_H + 60, HALF_H - 60);
    } else {
      y = Math.sign(ball.y) * (HALF_H - 12);
      x = clamp(ball.x, -HALF_W + 60, HALF_W - 60);
    }
    ball.x = x;
    ball.y = y;
    // The nearest player of the entitled team takes it.
    let best = null;
    let bestD = Infinity;
    for (const p of players) {
      if (p.team !== entitled) continue;
      const d = dist(x, y, p.x, p.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best) {
      best.x = x - TEAMS[entitled].attack * 26;
      best.y = y;
      giveBall(best);
    }
  }

  // ---- AI: one brain for every player the human is not driving ----
  function brainTarget(player) {
    const ball = state.ball;
    const me = player.team;
    const attack = TEAMS[me].attack;
    const ownGoal = ownGoalPoint(me);
    const foeGoal = goalPoint(me);
    const hasBall = ball.owner && ball.owner.team === me;
    const imCarrier = ball.owner === player;
    const spot = { x: player.homeX, y: player.homeY };

    if (player.role === 'GK') {
      // Track the ball along the line; burst out when a shot is coming in.
      let tx = ownGoal.x + attack * 14;
      let ty = clamp(ball.y * 0.7 + range(rng, -35, 35), -GOAL_HALF - 14, GOAL_HALF + 14);
      let speed = TUNE.walkSpeed;
      if (!ball.owner && Math.abs(ball.vx) > TUNE.gkSaveSpeed) {
        const headingHome = Math.sign(ball.vx) === -attack;
        if (headingHome && Math.abs(ball.y) < 200) {
          // Where the ball crosses my goal line — guessed, not known: a
          // keeper reads the shot late and often dives to the wrong side.
          const t = (ownGoal.x - ball.x) / ball.vx;
          if (t > 0 && t < 0.9) {
            tx = ownGoal.x + attack * 18;
            ty = clamp(ball.y + ball.vy * t + range(rng, -55, 55), -GOAL_HALF - 10, GOAL_HALF + 10);
            speed = 250;
            player.diveT = Math.max(player.diveT, 0.35);
          }
        }
      }
      return { x: tx, y: ty, speed, shoot: false };
    }

    if (hasBall) {
      if (imCarrier) {
        // The keeper never dribbles out: distribute at once.
        if (player.role === 'GK') {
          return { x: player.x, y: player.y, speed: 0, pass: true };
        }
        // Dribble at goal; pass when pressed, shoot when close. The caller
        // gates these decisions behind decideT, so the carrier commits to a
        // dribble for a beat instead of flicking a pass every step.
        const dGoal = dist(player.x, player.y, foeGoal.x, foeGoal.y);
        let foeD = Infinity;
        for (const p of players) {
          if (p.team === me) continue;
          foeD = Math.min(foeD, dist(player.x, player.y, p.x, p.y));
        }
        if (dGoal < (player.role === 'FW' ? 300 : 270) && rng() < 0.55) {
          const aim = clamp(range(rng, -60, 60) + (dGoal > 170 ? range(rng, -30, 30) : 0), -GOAL_HALF + 14, GOAL_HALF - 14);
          return { x: foeGoal.x, y: aim, speed: TUNE.walkSpeed, shoot: true, aim, power: clamp(1 - dGoal / 420, 0.5, 1) };
        }
        if (foeD < 46 && rng() < 0.75) {
          return { x: player.x, y: player.y, speed: 0, pass: true };
        }
        // Steer around the nearest defender a little, but never walk the
        // ball over the line: stop short of the goal and shoot from there.
        let ty = player.y;
        if (foeD < 90) {
          let closest = null;
          let cd = Infinity;
          for (const p of players) {
            if (p.team === me) continue;
            const d = dist(player.x, player.y, p.x, p.y);
            if (d < cd) {
              cd = d;
              closest = p;
            }
          }
          if (closest) ty += closest.y > player.y ? -70 : 70;
        }
        return { x: foeGoal.x - attack * 46, y: clamp(ty, -HALF_H + 40, HALF_H - 40), speed: TUNE.walkSpeed, shoot: false };
      }
      // Support: one mate offers a lane ahead of the carrier, the rest hold shape.
      const c = ball.owner;
      const lane = c.y > 0 ? -1 : 1;
      const isSupport = nearestTeammate(c, null) === player;
      if (isSupport) {
        return {
          x: clamp(c.x + attack * 130, -HALF_W + 40, HALF_W - 40),
          y: clamp(c.y + lane * 120, -HALF_H + 40, HALF_H - 40),
          speed: TUNE.walkSpeed,
          shoot: false,
        };
      }
      return {
        x: clamp(spot.x + ball.x * 0.32, -HALF_W + 30, HALF_W - 30),
        y: clamp(spot.y + ball.y * 0.2, -HALF_H + 30, HALF_H - 30),
        speed: TUNE.walkSpeed * 0.9,
        shoot: false,
      };
    }

    // Defending: the two nearest outfielders press the carrier, the rest
    // drop goal-side and the keeper's line is already handled above.
    // Right after a kickoff the pressers jog in instead of swarming it.
    const protect = state.kickoffProtectT > 0;
    const c = ball.owner;
    if (c) {
      const d = dist(player.x, player.y, c.x, c.y);
      const pressers = players
        .filter((p) => p.team === me && p.role !== 'GK')
        .sort((a, b) => dist(a.x, a.y, c.x, c.y) - dist(b.x, b.y, c.x, c.y))
        .slice(0, 2);
      if (pressers.includes(player)) {
        const ix = c.x + c.vx * 0.16;
        const iy = c.y + c.vy * 0.16;
        const tackle = !protect && d < TUNE.tackleRange && rng() < 0.5;
        return { x: ix, y: iy, speed: protect ? TUNE.walkSpeed : TUNE.sprintSpeed * 0.94, shoot: false, tackle };
      }
      return {
        x: clamp(spot.x - attack * 70 + ball.x * 0.18, -HALF_W + 30, HALF_W - 30),
        y: clamp(spot.y * 0.7 + ball.y * 0.3, -HALF_H + 30, HALF_H - 30),
        speed: TUNE.walkSpeed * 0.92,
        shoot: false,
      };
    }
    // Loose ball: the nearest outfielder of each side chases it.
    const chasers = players
      .filter((p) => p.team === me && p.role !== 'GK')
      .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
    if (chasers[0] === player) {
      return { x: ball.x + ball.vx * 0.12, y: ball.y + ball.vy * 0.12, speed: protect ? TUNE.walkSpeed : TUNE.sprintSpeed * 0.9, shoot: false };
    }
    return { x: spot.x, y: spot.y, speed: TUNE.walkSpeed * 0.9, shoot: false };
  }

  function movePlayer(player, dt, wantX, wantY, speed) {
    if (player.downT > 0) {
      wantX = 0;
      wantY = 0;
      speed = 0;
    }
    if (player.lungeT > 0) {
      wantX = player.lungeX;
      wantY = player.lungeY;
      speed = TUNE.tackleLungeSpeed;
    }
    const mag = Math.hypot(wantX, wantY);
    let dvx = 0;
    let dvy = 0;
    if (mag > 0.001) {
      dvx = (wantX / mag) * speed;
      dvy = (wantY / mag) * speed;
    }
    const k = Math.min(1, TUNE.accel * dt);
    player.vx = lerp(player.vx, dvx, k);
    player.vy = lerp(player.vy, dvy, k);
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    if (Math.hypot(player.vx, player.vy) > 24) {
      player.face = Math.atan2(player.vy, player.vx);
    }
    player.x = clamp(player.x, -HALF_W - 20, HALF_W + 20);
    player.y = clamp(player.y, -HALF_H - 20, HALF_H + 20);
    // A carrier cannot walk the ball over the line: stop short of the goal
    // and shoot from there instead.
    if (state.ball.owner === player) {
      player.x = clamp(player.x, -HALF_W + 40, HALF_W - 40);
    }
  }

  function applyStamina(player, dt, sprinting, moving) {
    if (sprinting && moving) player.stamina -= TUNE.sprintDrain * dt;
    else player.stamina += (moving ? TUNE.staminaRegenMove : TUNE.staminaRegenIdle) * dt;
    player.stamina = clamp(player.stamina, 0, 100);
  }

  function speedFor(player, sprinting) {
    let speed = sprinting && player.stamina > 0 ? TUNE.sprintSpeed : TUNE.walkSpeed;
    if (state.ball.owner === player) speed *= TUNE.carryFactor;
    if (player.stamina < TUNE.tiredBelow) speed *= TUNE.tiredFactor;
    return speed;
  }

  function separatePlayers() {
    for (let i = 0; i < players.length; i += 1) {
      for (let j = i + 1; j < players.length; j += 1) {
        const a = players[i];
        const b = players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = TUNE.playerRadius * 2 - 2;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
  }

  function stepBall(dt) {
    const ball = state.ball;
    if (ball.owner) {
      const c = ball.owner;
      const fx = Math.cos(c.face);
      const fy = Math.sin(c.face);
      ball.x = c.x + fx * (TUNE.playerRadius + TUNE.ballRadius + 2);
      ball.y = c.y + fy * (TUNE.playerRadius + TUNE.ballRadius + 2);
      ball.vx = c.vx;
      ball.vy = c.vy;
      ball.spin += Math.hypot(c.vx, c.vy) * dt * 0.05;
      return 0;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const damp = Math.exp(-TUNE.ballFriction * dt);
    ball.vx *= damp;
    ball.vy *= damp;
    if (Math.hypot(ball.vx, ball.vy) < 8) {
      ball.vx = 0;
      ball.vy = 0;
    }
    if (ball.z > 0 || ball.vz !== 0) {
      ball.vz -= TUNE.ballGravity * dt;
      ball.z += ball.vz * dt;
      if (ball.z <= 0) {
        ball.z = 0;
        ball.vz = Math.abs(ball.vz) > 90 ? -ball.vz * 0.42 : 0;
      }
    }
    ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.06;

    // Posts: the ball bounces off them.
    for (const gx of [-HALF_W, HALF_W]) {
      for (const gy of [-GOAL_HALF, GOAL_HALF]) {
        const d = dist(ball.x, ball.y, gx, gy);
        const min = TUNE.ballRadius + PITCH.postRadius;
        if (d < min && d > 0.01) {
          const nx = (ball.x - gx) / d;
          const ny = (ball.y - gy) / d;
          ball.x = gx + nx * min;
          ball.y = gy + ny * min;
          const dot = ball.vx * nx + ball.vy * ny;
          if (dot < 0) {
            ball.vx -= 2 * dot * nx;
            ball.vy -= 2 * dot * ny;
            ball.vx *= 0.72;
            ball.vy *= 0.72;
          }
        }
      }
    }

    // A goal is the ball crossing the line inside the mouth.
    if (ball.x > HALF_W + TUNE.ballRadius && Math.abs(ball.y) < GOAL_HALF) return goalScored(0);
    if (ball.x < -HALF_W - TUNE.ballRadius && Math.abs(ball.y) < GOAL_HALF) return goalScored(1);
    // Out of bounds anywhere else: throw-in or goal kick.
    if (Math.abs(ball.x) > HALF_W + TUNE.ballRadius || Math.abs(ball.y) > HALF_H + TUNE.ballRadius) {
      restartAfterOut();
    }
    return 0;
  }

  function trapAndSave() {
    const ball = state.ball;
    if (ball.owner) return 0;
    const speed = Math.hypot(ball.vx, ball.vy);
    let events = 0;
    for (const p of players) {
      if (p.downT > 0) continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      // The keeper covers more ground against a rocket than anyone else.
      const reach = p.role === 'GK' ? TUNE.trapRadius - 2 : TUNE.trapRadius + 4;
      if (d > reach) continue;
      if (speed > TUNE.gkSaveSpeed) {
        // A rocket: only a keeper (or a brave block) can stop it.
        if (p.role === 'GK') {
          looseBall(-ball.vx * 0.45 + range(rng, -80, 80), range(rng, -320, 320), 300);
          p.diveT = 0.5;
          state.stats.saves[p.team] += 1;
          events |= EVENT_SAVE;
          return events;
        }
        if (d < TUNE.trapRadius - 2) {
          ball.vx *= -0.35;
          ball.vy = range(rng, -200, 200);
          ball.vz = 200;
          return events;
        }
        continue;
      }
      giveBall(p);
      return events;
    }
    return events;
  }

  // One fixed step. `input` is the human's frame input or null (autopilot
  // drives everyone); `auto` forces the autopilot even with input present.
  function step(dt, input, auto = false) {
    let events = 0;
    state.cheer = Math.max(0, state.cheer - dt * 0.45);

    if (state.phase === 'kickoff') {
      state.phaseT += dt;
      if (state.phaseT >= TUNE.kickoffSeconds) {
        state.phase = 'play';
        state.phaseT = 0;
        events |= EVENT_KICKOFF;
      }
      return events;
    }
    if (state.phase === 'goal') {
      state.phaseT += dt;
      // The celebration plays out, then the conceded team kicks off.
      if (state.phaseT >= TUNE.goalCelebrateSeconds) {
        placeKickoff();
        state.phase = 'kickoff';
        state.phaseT = 0;
      }
      return events;
    }
    if (state.phase === 'halftime') {
      state.phaseT += dt;
      if (state.phaseT >= TUNE.halftimeSeconds) {
        state.half = 2;
        state.kickoffTeam = 1;
        placeKickoff();
        state.phase = 'kickoff';
        state.phaseT = 0;
      }
      return events;
    }
    if (state.phase === 'fulltime') return events;

    // Play: the clock runs.
    state.time += dt;
    if (state.kickoffProtectT > 0) state.kickoffProtectT -= dt;
    if (state.time >= MATCH_SECONDS) {
      state.time = MATCH_SECONDS;
      state.phase = 'fulltime';
      state.phaseT = 0;
      return EVENT_FULL;
    }
    if (state.half === 1 && state.time >= HALF_SECONDS) {
      state.phase = 'halftime';
      state.phaseT = 0;
      return EVENT_HALF;
    }

    const human = players[state.controlled];
    const autopilot = auto || !input;

    // Human decisions first (pass / shoot / tackle / switch).
    if (!autopilot && input) {
      if (input.pass && state.ball.owner === human) {
        if (doPass(human, input.pass.x, input.pass.y)) events |= EVENT_PASS;
      }
      if (input.shoot !== null && input.shoot !== undefined && state.ball.owner === human) {
        const aimY = input.aimY !== undefined ? input.aimY : human.y * 0.4;
        if (doShoot(human, input.shoot, aimY)) events |= EVENT_SHOT;
      }
      if (input.tackle) {
        if (startTackle(human)) events |= EVENT_TACKLE;
      }
      if (input.switch) {
        // Cycle to the next-nearest teammate to the ball.
        const mates = players
          .filter((p) => p.team === human.team)
          .sort((a, b) => dist(a.x, a.y, state.ball.x, state.ball.y) - dist(b.x, b.y, state.ball.x, state.ball.y));
        const at = mates.indexOf(human);
        state.controlled = players.indexOf(mates[(at + 1) % mates.length]);
      }
    }

    // Auto-switch: the human always drives the teammate nearest the ball
    // when their side does not have it, or the carrier when they do.
    if (!autopilot) {
      if (state.ball.owner && state.ball.owner.team === human.team) {
        state.controlled = players.indexOf(state.ball.owner);
      } else if (!state.ball.owner || state.ball.owner.team !== human.team) {
        const nearest = players
          .filter((p) => p.team === human.team && p.role !== 'GK')
          .sort((a, b) => dist(a.x, a.y, state.ball.x, state.ball.y) - dist(b.x, b.y, state.ball.x, state.ball.y))[0];
        if (nearest && state.ball.owner?.team !== human.team) state.controlled = players.indexOf(nearest);
      }
    }

    // Move every player.
    for (const p of players) {
      if (p.tackleCd > 0) p.tackleCd -= dt;
      if (p.decideT > 0) p.decideT -= dt;
      if (p.downT > 0) p.downT -= dt;
      if (p.lungeT > 0) p.lungeT -= dt;
      if (p.diveT > 0) p.diveT -= dt;
      const isHuman = !autopilot && p === players[state.controlled];
      if (isHuman && input) {
        const dir = input.move || { x: 0, y: 0 };
        const moving = Math.hypot(dir.x, dir.y) > 0.01;
        const sprinting = input.sprint && moving;
        const speed = speedFor(p, sprinting);
        movePlayer(p, dt, dir.x, dir.y, speed);
        applyStamina(p, dt, sprinting, moving);
      } else {
        const plan = brainTarget(p);
        if (plan.pass && state.ball.owner === p && p.decideT <= 0) {
          const mate = passTarget(p, p.x + TEAMS[p.team].attack * 300, p.y + range(rng, -160, 160));
          if (mate && doPass(p, mate.x, mate.y)) {
            events |= EVENT_PASS;
            p.decideT = 0.5;
          }
        } else if (plan.shoot && state.ball.owner === p && p.decideT <= 0) {
          if (doShoot(p, plan.power ?? 0.7, plan.aim ?? range(rng, -60, 60))) {
            events |= EVENT_SHOT;
            p.decideT = 0.6;
          }
        } else if (plan.tackle && p.decideT <= 0) {
          if (startTackle(p)) {
            events |= EVENT_TACKLE;
            p.decideT = 0.9;
          }
        }
        const sprinting = plan.speed > TUNE.walkSpeed + 10;
        const moving = Math.hypot(plan.x - p.x, plan.y - p.y) > 6;
        movePlayer(p, dt, plan.x - p.x, plan.y - p.y, Math.min(plan.speed, speedFor(p, sprinting)));
        applyStamina(p, dt, sprinting, moving);
      }
    }

    // A lunge that connects wins the ball; a missed lunge leaves the
    // tackler on the ground a beat.
    for (const p of players) {
      if (p.lungeT <= 0) continue;
      const c = state.ball.owner;
      if (!c || c.team === p.team) continue;
      if (dist(p.x, p.y, c.x, c.y) < TUNE.playerRadius * 2 + 4) {
        // A clean tackle takes the ball; otherwise it pops loose sideways,
        // a short hop the nearest players can fight for — never a clearance
        // into either goal.
        if (rng() < 0.45) {
          giveBall(p);
        } else {
          const side = rng() < 0.5 ? -1 : 1;
          looseBall(-TEAMS[c.team].attack * 40 + range(rng, -50, 50), side * range(rng, 120, 200), 100);
        }
        c.downT = Math.max(c.downT, 0.35);
        p.lungeT = 0;
        p.lungeHit = true;
        events |= EVENT_TACKLE;
      }
    }
    for (const p of players) {
      if (p.lungeT <= 0 && p.lungeHit === false && p.tackleCd > 0 && p.tackleCd < TUNE.tackleCooldown) {
        // The lunge ended without contact: a short stumble.
        if (p.downT <= 0) p.downT = TUNE.tackleDownSeconds;
        p.lungeHit = true;
      }
    }

    separatePlayers();
    events |= stepBall(dt);
    events |= trapAndSave();
    return events;
  }

  reset(0);

  return { state, reset, step, clock, goalScored };
}

// Re-exported for the renderer and tests.
export { HALF_W, HALF_H, GOAL_HALF, STEP };
