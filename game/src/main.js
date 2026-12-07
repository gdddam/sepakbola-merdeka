// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps, and the renderer paints what is there. The game moves
// between four screens: title, play, paused and full time.
//
// ?seed=N fixes the match. ?shot=title|play|goal|fulltime (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot. window.__merdeka exposes the live
// state for play-testing.
import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_SWITCH, ACTION_TACKLE, createInput } from './input.js';
import { createWorld, EVENT_FULL, EVENT_GOAL, EVENT_HALF, EVENT_KICKOFF, EVENT_PASS, EVENT_SAVE, EVENT_SHOT } from './world.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, {});
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  window.__merdeka = { state: world.state, screen: scene.screen, shot: name };
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = 'title';
  let accumulator = 0;
  let last = performance.now();
  let charging = false;
  let chargeT = 0;
  let shootPower = null;
  let shootAimY = 0;

  window.__merdeka = { state: world.state, screen, charge: null, input };

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset(seed);
    accumulator = 0;
    charging = false;
    chargeT = 0;
    screen = 'play';
    input.takeActions();
    input.takeEdges();
    input.takeClicks();
    audio.unlock();
    audio.whistle(1);
    audio.startAmbience();
    announce('Kick off! Garuda Merah melawan Komodo Biru.');
  }

  function endGame() {
    screen = 'fulltime';
    audio.whistle(3);
    audio.stopAmbience();
    const s = world.state.score;
    const result = s[0] > s[1] ? 'Garuda Merah menang.' : s[1] > s[0] ? 'Komodo Biru menang.' : 'Imbang.';
    announce(`Selesai. ${s[0]} lawan ${s[1]}. ${result} Tekan R untuk main lagi.`);
  }

  function handleEvents(events) {
    if (events & EVENT_GOAL) {
      const g = world.state.lastGoal;
      audio.cheer();
      announce(`GOOOL! ${g.name} mencetak gol untuk ${g.team === 0 ? 'Garuda Merah' : 'Komodo Biru'}. ${world.state.score[0]} lawan ${world.state.score[1]}.`);
    }
    if (events & EVENT_HALF) {
      audio.whistle(2);
      announce('Paruh waktu.');
    }
    if (events & EVENT_FULL) endGame();
    if (events & EVENT_KICKOFF) audio.whistle(1);
    if (events & EVENT_PASS) audio.pass();
    if (events & EVENT_SHOT) audio.kick(0.7);
    if (events & EVENT_SAVE) audio.kick(0.4);
  }

  function frameInput() {
    const out = {
      move: input.direction(),
      sprint: input.sprint(),
      pass: null,
      shoot: shootPower,
      aimY: shootAimY,
      tackle: false,
      switch: false,
    };
    shootPower = null;
    const actions = input.takeActions();
    if (actions & ACTION_SWITCH) out.switch = true;
    if (actions & ACTION_TACKLE) out.tackle = true;
    for (const click of input.takeClicks()) {
      const pitchX = click.x - 115 - 525;
      const pitchY = click.y - 60 - 340;
      if (click.button === 2) {
        if (world.state.ball.owner === world.state.players[world.state.controlled]) {
          out.shoot = 0.65;
          out.aimY = pitchY;
        }
      } else if (click.button === 0) {
        if (world.state.ball.owner === world.state.players[world.state.controlled]) {
          out.pass = { x: pitchX, y: pitchY };
        } else {
          out.tackle = true;
        }
      }
    }
    return out;
  }

  function stepGame() {
    const edges = input.takeEdges();
    const human = world.state.players[world.state.controlled];
    const hasBall = world.state.ball.owner === human;
    // Hold Space to charge a shot; release to let it fly.
    if (edges.pressed.has('Space') && hasBall) {
      charging = true;
      chargeT = 0;
    }
    if (charging) {
      if (edges.released.has('Space')) {
        shootPower = Math.min(Math.max(chargeT / 0.9, 0.15), 1);
        shootAimY = input.mouse.pitchY;
        charging = false;
        chargeT = 0;
      } else if (!input.chargingShoot() || !hasBall) {
        charging = false;
        chargeT = 0;
      } else {
        chargeT += STEP;
      }
    }
    const events = world.step(STEP, frameInput(), false);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;

    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && screen === 'title') {
      audio.unlock();
      audio.click();
      startGame();
    } else if (actions & ACTION_CONFIRM && screen === 'fulltime') {
      startGame();
    } else if (actions & ACTION_PAUSE && screen === 'play') {
      screen = 'paused';
      announce('Jeda.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === 'paused') {
      screen = 'play';
      announce('Lanjut main.');
    }
    // R restarts after full time; Enter does too (handled above as confirm).
    if (screen === 'fulltime' && input.keys.has('KeyR')) startGame();

    if (screen === 'play') {
      while (accumulator >= STEP) {
        stepGame();
        accumulator -= STEP;
        if (world.state.phase === 'fulltime') {
          accumulator = 0;
          break;
        }
      }
    } else {
      accumulator = 0;
      // Swallow clicks and edges on the menu screens so they do not leak
      // into the match when it starts.
      input.takeClicks();
      input.takeEdges();
    }

    const ui = { charge: charging ? Math.min(chargeT / 0.9, 1) : null };
    renderer.draw(world.state, screen, ui);
    window.__merdeka.screen = screen;
    window.__merdeka.charge = ui.charge;
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play') {
      screen = 'paused';
      announce('Jeda.');
    }
  });

  announce('Sepakbola Merdeka. Klik atau tekan Enter untuk kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
