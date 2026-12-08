// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (chase the ball, dribble at goal, shoot from range, pass when pressed), so the frame is
// what a short game really looks like and the same seed always gives the same frame. The
// crowd's bounce uses a fixed clock, so the render is identical on every run.
import { GOAL_CY, PITCH, STEP } from './config.js';
import { createRandom } from './random.js';
import { EVENT_FULLTIME, EVENT_GOAL } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** The autopilot's own seeded dice, so a shot never depends on Math.random. */
const dice = createRandom(20261207);

function autopilot(state) {
  const me = state.controlled;
  const b = state.ball;
  const goalX = PITCH.x1;
  const ctrl = { dx: 0, dy: 0, sprint: false, pass: null, shoot: false };
  const go = (x, y, sprint) => {
    const dx = x - me.x; const dy = y - me.y;
    const len = Math.hypot(dx, dy) || 1;
    ctrl.dx = dx / len; ctrl.dy = dy / len;
    // Sprint only over distance, so the autopilot does not arrive exhausted.
    ctrl.sprint = sprint && len > 160;
  };
  if (b.owner === me) {
    const dGoal = Math.hypot(goalX - me.x, GOAL_CY - me.y);
    let pressed = false;
    for (const p of state.players) {
      if (p.team !== me.team && Math.hypot(p.x - me.x, p.y - me.y) < 30) pressed = true;
    }
    if (dGoal < 290) { ctrl.shoot = true; return ctrl; }
    if (pressed) {
      // Pass upfield to the most advanced team-mate.
      let best = null;
      for (const p of state.players) {
        if (p.team === me.team && p !== me && p.x > me.x && (!best || p.x > best.x)) best = p;
      }
      if (best) { ctrl.pass = { x: best.x, y: best.y }; return ctrl; }
    }
    go(goalX, GOAL_CY + (me.y > GOAL_CY ? -40 : 40), dGoal > 320);
    return ctrl;
  }
  if (b.owner && b.owner.team === me.team) {
    go(b.owner.x + 160, b.owner.y + (me.y > GOAL_CY ? -90 : 90), false);
    return ctrl;
  }
  if (b.owner) {
    go(b.owner.x, b.owner.y, true);
    return ctrl;
  }
  go(b.x, b.y, true);
  return ctrl;
}

function playFor(world, seconds, stopOn) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(STEP, autopilot(world.state));
    if (stopOn && (events & stopOn)) return events;
    if (world.state.phase === 'fulltime') return EVENT_FULLTIME;
  }
  return 0;
}

/**
 * Set `world` to the named scene (start, play, goal or end; any other name is start) and
 * return the screen to draw over it and the frozen clock for the crowd.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    return { screen: SCREEN_TITLE, now: 0.8 };
  }
  if (name === 'play') {
    playFor(world, 26, 0);
    // Freeze the frame on a pass in flight: the carrier feeds a team-mate upfield.
    const b = world.state.ball;
    if (b.owner && b.owner.team === 0) {
      const me = b.owner;
      let best = null;
      for (const p of world.state.players) {
        if (p.team === 0 && p !== me && p.x > me.x && (!best || p.x > best.x)) best = p;
      }
      if (best) {
        world.passBall(me, best.x, best.y);
        for (let i = 0; i < 21; i += 1) world.step(STEP, { dx: 0, dy: 0, sprint: false, pass: null, shoot: false });
      }
    }
    return { screen: SCREEN_PLAY, now: 1.7 };
  }
  if (name === 'goal') {
    let events = playFor(world, 118, EVENT_GOAL);
    if (!(events & EVENT_GOAL)) {
      // No goal in open play: tee one up the honest way — a shot from range, then let
      // the world's own goal check call it.
      const me = world.state.controlled;
      const b = world.state.ball;
      b.owner = me;
      me.x = PITCH.x1 - 240; me.y = GOAL_CY + 40;
      b.x = me.x; b.y = me.y;
      world.shootBall(me);
      playFor(world, 3, EVENT_GOAL);
    }
    // One second into the celebration: banner up, crowd jumping, confetti falling.
    for (let i = 0; i < 60; i += 1) world.step(STEP, { dx: 0, dy: 0, sprint: false, pass: null, shoot: false });
    return { screen: SCREEN_PLAY, now: 0.4 };
  }
  // end: play the whole match out.
  playFor(world, 150, 0);
  return { screen: SCREEN_OVER, now: 2.3 };
}
