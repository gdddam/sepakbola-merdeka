// The screenshot scenes behind ?shot=title|play|goal|fulltime. Each one plays
// the real rules forward from a fresh world — the autopilot drives both
// sides — so the frame is what a short match really looks like, and the
// same seed always gives the same frame. The boot paints the staged scene
// twice and sets window.__shotReady for the screenshot.
import { STEP } from './config.js';
import { createWorld, EVENT_GOAL } from './world.js';

const PLAY_SECONDS = 24;
const GOAL_CAP_SECONDS = 100;

/** Run the autopilot for `seconds`, or until `stop` says the frame is ready. */
function simulate(world, seconds, stop) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(STEP, null, true);
    if (stop && stop(world.state, events)) return true;
  }
  return false;
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * `world` is the live world; the caller repaints it, it never advances here.
 */
export function stageShot(name, world) {
  if (name === 'play') {
    world.reset(world.state.seed);
    // Stop early on a pass or shot in flight: the liveliest frame.
    simulate(world, PLAY_SECONDS, (state) => {
      if (state.time < 8) return false;
      const ball = state.ball;
      if (ball.owner) return false;
      const speed = Math.hypot(ball.vx, ball.vy);
      return speed > 320;
    });
    return { screen: 'play' };
  }

  if (name === 'goal') {
    world.reset(world.state.seed);
    // Let the autopilot find a goal on its own; the keeper and the press
    // usually let one in within a minute of play.
    const scored = simulate(world, GOAL_CAP_SECONDS, (state, events) => (events & EVENT_GOAL) !== 0);
    if (!scored) {
      // Otherwise stage one honestly: wrong-foot the keeper, put the ball
      // on a boot, and let the real physics carry it over the line.
      world.reset(world.state.seed);
      const state = world.state;
      const keeper = state.players[5]; // away GK
      keeper.y = 70;
      keeper.x = -505;
      const ball = state.ball;
      ball.owner = null;
      ball.x = 400;
      ball.y = -50;
      ball.z = 0;
      ball.vx = 850;
      ball.vy = -140;
      ball.vz = 120;
      ball.lastTouch = 0;
      ball.lastTouchPlayer = state.players[4];
      simulate(world, 3, (s, events) => (events & EVENT_GOAL) !== 0);
    }
    // Let the celebration run a little so the banner and confetti show.
    simulate(world, 1.4, null);
    return { screen: 'play' };
  }

  if (name === 'fulltime') {
    world.reset(world.state.seed);
    simulate(world, 150, (state) => state.phase === 'fulltime');
    return { screen: 'fulltime' };
  }

  // title (and anything unknown): the teams lined up for kickoff.
  world.reset(world.state.seed);
  return { screen: 'title' };
}

export { createWorld };
