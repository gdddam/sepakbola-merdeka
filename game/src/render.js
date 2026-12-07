// Sepakbola Merdeka — everything the eye sees, drawn on one 1280x800 canvas:
// a striped kampung pitch under floodlights, stands full of supporters, the
// two kits, the ball, and the scoreboard. No images are loaded; every pixel
// is painted here, so the game works with no network at all.
import { GOAL_HALF, HALF_H, HALF_W } from './world.js';
import { PITCH, TEAMS, VIEW } from './config.js';
import { clamp, createRandom, range } from './random.js';

const W = VIEW.width;
const H = VIEW.height;
const OX = VIEW.ox;
const OY = VIEW.oy;

const px = (x) => OX + x + HALF_W;
const py = (y) => OY + y + HALF_H;

const CROWD_COLORS = ['#f1c27d', '#e0ac69', '#8d5524', '#ffdbac', '#e5342e', '#2563eb', '#ffd23e', '#ffffff', '#22c55e', '#f97316', '#a855f7'];
const CONFETTI_COLORS = ['#ffd23e', '#e5342e', '#2563eb', '#22c55e', '#ffffff', '#f97316'];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // The crowd is fixed for the life of the page: same seats, same colours.
  const crowd = [];
  {
    const rng = createRandom(1234);
    const scatter = (x0, y0, x1, y1, n) => {
      for (let i = 0; i < n; i += 1) {
        crowd.push({
          x: range(rng, x0, x1),
          y: range(rng, y0, y1),
          r: range(rng, 2.2, 4.2),
          color: CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)],
          phase: range(rng, 0, Math.PI * 2),
          speed: range(rng, 6, 11),
        });
      }
    };
    scatter(10, 8, W - 10, 50, 260); // top stand
    scatter(10, 752, W - 10, 792, 260); // bottom stand
    scatter(8, 60, 106, 740, 130); // left stand
    scatter(1174, 60, 1272, 740, 130); // right stand
  }

  let confetti = [];
  let lastGoalId = 0;
  let time = 0;

  function spawnConfetti(gx, gy) {
    const rng = createRandom(700 + lastGoalId * 131);
    confetti = [];
    for (let i = 0; i < 110; i += 1) {
      confetti.push({
        x: gx + range(rng, -30, 30),
        y: gy + range(rng, -20, 20),
        vx: range(rng, -90, 90),
        vy: range(rng, -260, -60),
        rot: range(rng, 0, Math.PI * 2),
        vr: range(rng, -6, 6),
        w: range(rng, 4, 8),
        h: range(rng, 3, 6),
        color: CONFETTI_COLORS[Math.floor(rng() * CONFETTI_COLORS.length)],
        life: range(rng, 1.4, 2.4),
      });
    }
  }

  function drawStands(state, dt) {
    ctx.fillStyle = '#10151c';
    ctx.fillRect(0, 0, W, 56);
    ctx.fillRect(0, 744, W, 56);
    ctx.fillRect(0, 56, 110, 688);
    ctx.fillRect(1170, 56, 110, 688);
    // Stand edges.
    ctx.fillStyle = '#1d2632';
    ctx.fillRect(0, 52, W, 4);
    ctx.fillRect(0, 744, W, 4);
    ctx.fillRect(106, 56, 4, 688);
    ctx.fillRect(1170, 56, 4, 688);
    const cheer = state.cheer;
    for (const dot of crowd) {
      const bob = cheer > 0.02 ? Math.abs(Math.sin(time * dot.speed + dot.phase)) * cheer * 7 : 0;
      ctx.fillStyle = dot.color;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - bob, dot.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPitch() {
    // Mow stripes.
    const bands = 14;
    const bw = PITCH.width / bands;
    for (let i = 0; i < bands; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? '#35a047' : '#2e9440';
      ctx.fillRect(px(-HALF_W + i * bw), py(-HALF_H), bw + 1, PITCH.height);
    }
    // Apron around the pitch.
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px(-HALF_W) - 8, py(-HALF_H) - 8, PITCH.width + 16, PITCH.height + 16);

    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 3;
    // Boundary.
    ctx.strokeRect(px(-HALF_W), py(-HALF_H), PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(px(0), py(-HALF_H));
    ctx.lineTo(px(0), py(HALF_H));
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px(0), py(0), 92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px(0), py(0), 4, 0, Math.PI * 2);
    ctx.fill();
    // Boxes, spots and arcs, both ends.
    for (const s of [-1, 1]) {
      const bx = px(s * HALF_W);
      const dir = -s; // boxes reach inward
      ctx.strokeRect(Math.min(bx, bx + dir * 150), py(-160), 150, 320);
      ctx.strokeRect(Math.min(bx, bx + dir * 60), py(-92), 60, 184);
      ctx.beginPath();
      ctx.arc(px(s * (HALF_W - 105)), py(0), 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px(s * (HALF_W - 150)), py(0), 82, s > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, s > 0 ? Math.PI * 1.5 : Math.PI * 0.5);
      ctx.stroke();
      // Corner arcs.
      for (const cy of [-HALF_H, HALF_H]) {
        ctx.beginPath();
        ctx.arc(px(s * HALF_W), py(cy), 14, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawGoals() {
    for (const s of [-1, 1]) {
      const gx0 = px(s * HALF_W);
      const depth = PITCH.goalDepth;
      const x0 = s > 0 ? gx0 : gx0 - depth;
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(x0, py(-GOAL_HALF), depth, PITCH.goalWidth);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i <= 4; i += 1) {
        const gx = x0 + (depth / 4) * i;
        ctx.beginPath();
        ctx.moveTo(gx, py(-GOAL_HALF));
        ctx.lineTo(gx, py(GOAL_HALF));
        ctx.stroke();
      }
      for (let i = 0; i <= 6; i += 1) {
        const gy = py(-GOAL_HALF + (PITCH.goalWidth / 6) * i);
        ctx.beginPath();
        ctx.moveTo(x0, gy);
        ctx.lineTo(x0 + depth, gy);
        ctx.stroke();
      }
      // Posts.
      ctx.fillStyle = '#ffffff';
      for (const gy of [-GOAL_HALF, GOAL_HALF]) {
        ctx.beginPath();
        ctx.arc(px(s * HALF_W), py(gy), 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawPlayer(p, controlled) {
    const x = px(p.x);
    const y = py(p.y);
    const team = TEAMS[p.team];
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(x + 3, y + 9, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    const down = p.downT > 0;
    const diving = p.diveT > 0;
    if (down) {
      // Flat on the grass, catching breath.
      ctx.fillStyle = team.color;
      ctx.beginPath();
      ctx.ellipse(x, y + 2, 15, 7, p.face, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = team.trim;
      ctx.font = 'bold 10px Arial';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(p.num), x, y - 12);
      return;
    }
    // Controlled-player ring.
    if (controlled) {
      const pulse = 3 + Math.sin(time * 5) * 1.2;
      ctx.strokeStyle = '#ffd23e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, 20 + pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.moveTo(x, y - 30 - pulse);
      ctx.lineTo(x - 6, y - 38 - pulse);
      ctx.lineTo(x + 6, y - 38 - pulse);
      ctx.closePath();
      ctx.fill();
    }
    // Body.
    ctx.fillStyle = team.color;
    ctx.beginPath();
    ctx.arc(x, y, diving ? 15 : 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, Math.PI * 2);
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(p.face) * 15, y + Math.sin(p.face) * 15);
    ctx.stroke();
    // Number.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), x, y + 0.5);
    // Stamina bar under tired legs.
    if (p.stamina < 60) {
      const w = 26;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(x - w / 2, y + 18, w, 4);
      ctx.fillStyle = p.stamina < 25 ? '#ff5252' : '#ffd23e';
      ctx.fillRect(x - w / 2, y + 18, w * (p.stamina / 100), 4);
    }
  }

  function drawBall(ball) {
    const lift = ball.z * 0.45;
    const x = px(ball.x);
    const y = py(ball.y) - lift;
    // Shadow stays on the grass and shrinks as the ball rises.
    const shScale = clamp(1 - ball.z / 500, 0.45, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.ellipse(px(ball.x) + 2, py(ball.y) + 7, 9 * shScale, 3.5 * shScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222222';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.stroke();
    // Pentagon patches, spinning with the ball.
    ctx.fillStyle = '#222222';
    ctx.beginPath();
    ctx.arc(x, y, 2.6, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 5; i += 1) {
      const a = ball.spin + (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 6.4, y + Math.sin(a) * 6.4, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawConfetti(dt) {
    for (const c of confetti) {
      c.life -= dt;
      if (c.life <= 0) continue;
      c.vy += 320 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vr * dt;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.globalAlpha = clamp(c.life, 0, 1);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }
    confetti = confetti.filter((c) => c.life > 0);
    ctx.globalAlpha = 1;
  }

  function clockText(state) {
    const total = (state.time / 120) * 90;
    const minutes = Math.floor(total);
    const seconds = Math.floor((total - minutes) * 60);
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  function drawScoreboard(state) {
    const x0 = 400;
    const y0 = 8;
    const w = 480;
    const h = 48;
    ctx.fillStyle = 'rgba(10,14,18,0.88)';
    roundRect(ctx, x0, y0, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, x0, y0, w, h, 10);
    ctx.stroke();
    // Team chips.
    for (let t = 0; t < 2; t += 1) {
      ctx.fillStyle = TEAMS[t].color;
      ctx.beginPath();
      ctx.arc(x0 + 26 + t * (w - 52), y0 + h / 2, 10, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 22px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(TEAMS[0].name, x0 + 96, y0 + h / 2 - 1);
    ctx.fillText(TEAMS[1].name, x0 + w - 96, y0 + h / 2 - 1);
    ctx.font = '900 26px Arial';
    ctx.fillText(`${state.score[0]}  –  ${state.score[1]}`, x0 + w / 2, y0 + h / 2 - 8);
    ctx.font = '700 13px Arial';
    ctx.fillStyle = '#ffd23e';
    const half = state.phase === 'fulltime' ? 'SELESAI' : `BABAK ${state.half}  •  ${clockText(state)}`;
    ctx.fillText(half, x0 + w / 2, y0 + h - 12);
  }

  function drawHud(state, ui) {
    const human = state.players[state.controlled];
    // Controlled player's stamina, bottom left.
    ctx.fillStyle = 'rgba(10,14,18,0.82)';
    roundRect(ctx, 16, 748, 250, 40, 8);
    ctx.fill();
    ctx.fillStyle = TEAMS[human.team].color;
    ctx.beginPath();
    ctx.arc(38, 768, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px Arial';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${human.name}  #${human.num}`, 56, 762);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(56, 774, 190, 6);
    ctx.fillStyle = human.stamina < 25 ? '#ff5252' : '#37d67a';
    ctx.fillRect(56, 774, 190 * (human.stamina / 100), 6);
    // Shot charge bar, above the stamina card.
    if (ui.charge !== null && ui.charge !== undefined) {
      const w = 250;
      ctx.fillStyle = 'rgba(10,14,18,0.82)';
      roundRect(ctx, 16, 712, w, 26, 8);
      ctx.fill();
      ctx.fillStyle = '#ffd23e';
      ctx.fillRect(24, 720, (w - 16) * clamp(ui.charge, 0, 1), 10);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px Arial';
      ctx.textAlign = 'left';
      ctx.fillText('TEMBAKAN', 24, 717);
    }
    // Controls hint, bottom right, on a near-opaque pill so it reads over the crowd.
    ctx.fillStyle = 'rgba(8,10,12,0.95)';
    roundRect(ctx, 808, 748, 456, 40, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '12px Arial';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('WASD gerak  •  Klik kiri oper  •  Tahan Spasi tembak  •  Shift lari  •  E tekel  •  P jeda', 1252, 769);
  }

  function panel(title, lines, accent = '#ffd23e') {
    ctx.fillStyle = 'rgba(8,12,10,0.72)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(12,18,16,0.94)';
    roundRect(ctx, 340, 210, 600, 330, 16);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    roundRect(ctx, 340, 210, 600, 330, 16);
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.font = '900 54px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 640, 268);
    ctx.fillStyle = '#ffffff';
    ctx.font = '20px Arial';
    lines.forEach((line, i) => {
      ctx.fillText(line, 640, 330 + i * 34);
    });
  }

  function drawTitle(state) {
    ctx.fillStyle = 'rgba(8,12,10,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffd23e';
    ctx.font = '900 84px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SEPAKBOLA', 640, 218);
    ctx.fillText('MERDEKA', 640, 302);
    ctx.fillStyle = '#ffffff';
    ctx.font = '22px Arial';
    ctx.fillText('Garuda Merah  vs  Komodo Biru  •  5 lawan 5  •  2 babak', 640, 368);
    ctx.font = '17px Arial';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('WASD / panah untuk bergerak  •  klik kiri mengoper  •  tahan Spasi lalu lepas untuk menembak', 640, 420);
    ctx.fillText('Shift untuk lari (menguras stamina)  •  E untuk tekel  •  Tab ganti pemain', 640, 446);
    const blink = Math.sin(time * 4) > -0.2;
    if (blink) {
      ctx.fillStyle = '#ffd23e';
      ctx.font = '900 26px Arial';
      ctx.fillText('KLIK ATAU TEKAN ENTER UNTUK KICK OFF', 640, 512);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '14px Arial';
    ctx.fillText('Original game  •  No libraries  •  Plays offline  •  Built for make.fun', 640, 560);
  }

  function draw(state, screen, ui = {}) {
    time += 1 / 60;
    const dt = 1 / 60;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0d1f14';
    ctx.fillRect(0, 0, W, H);
    drawStands(state, dt);
    drawPitch();
    drawGoals();
    // A fresh goal starts the confetti.
    if (state.goalId !== lastGoalId) {
      lastGoalId = state.goalId;
      if (state.lastGoal) {
        const gx = px(TEAMS[state.lastGoal.team].attack * HALF_W);
        spawnConfetti(gx, py(0));
      }
    }
    for (const p of state.players) drawPlayer(p, screen === 'play' && p === state.players[state.controlled]);
    drawBall(state.ball);
    drawConfetti(dt);
    if (screen !== 'title') drawScoreboard(state);
    if (screen === 'play') drawHud(state, ui);

    if (state.phase === 'goal') {
      const g = state.lastGoal;
      ctx.fillStyle = 'rgba(8,12,10,0.45)';
      ctx.fillRect(0, 300, W, 150);
      ctx.fillStyle = '#ffd23e';
      ctx.font = '900 88px Arial';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('GOOOL!', 640, 348);
      ctx.fillStyle = '#ffffff';
      ctx.font = '26px Arial';
      ctx.fillText(`${g.name}  •  ${TEAMS[g.team].full}  •  ${g.minute}'`, 640, 408);
      ctx.font = '900 30px Arial';
      ctx.fillText(`${state.score[0]}  –  ${state.score[1]}`, 640, 442);
    } else if (state.phase === 'kickoff' && screen === 'play') {
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.font = '900 40px Arial';
      ctx.textAlign = 'center';
      ctx.fillText('KICK OFF!', 640, 150);
    } else if (state.phase === 'halftime') {
      panel('PARUH WAKTU', [
        `${TEAMS[0].full}  ${state.score[0]}  –  ${state.score[1]}  ${TEAMS[1].full}`,
        'Minum dulu, babak kedua segera dimulai.',
      ]);
    } else if (screen === 'paused') {
      panel('JEDA', ['Tekan P atau Esc untuk lanjut main.', 'Spasi untuk menembak, klik kiri untuk mengoper.']);
    } else if (screen === 'fulltime') {
      const win = state.score[0] > state.score[1] ? 0 : state.score[1] > state.score[0] ? 1 : -1;
      const title = win === 0 ? 'GARUDA MENANG!' : win === 1 ? 'KOMODO MENANG!' : 'IMBANG!';
      const lines = [
        `${TEAMS[0].full}  ${state.score[0]}  –  ${state.score[1]}  ${TEAMS[1].full}`,
        state.scorers.length > 0
          ? `Gol: ${state.scorers.map((s) => `${s.name} ${s.minute}'`).join(',  ')}`
          : 'Tanpa gol — pertahanan kedua tim terlalu rapat.',
        `Tembakan ${state.stats.shots[0]} – ${state.stats.shots[1]}  •  Operan ${state.stats.passes[0]} – ${state.stats.passes[1]}  •  Penyelamatan ${state.stats.saves[0]} – ${state.stats.saves[1]}`,
        'Tekan R untuk main lagi.',
      ];
      panel(title, lines);
    } else if (screen === 'title') {
      drawTitle(state);
    }
  }

  return { draw };
}
