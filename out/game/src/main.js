// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The
// game moves between four screens: title, play, paused and full time.
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { createWorld, EVENT_FULLTIME, EVENT_GOAL, EVENT_KICKOFF, EVENT_PASS, EVENT_SAVE, EVENT_SHOT, EVENT_TACKLE } from './world.js';
import {
  ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, ACTION_SHOOT, createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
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

function bestText() {
  try {
    return window.localStorage.getItem(BEST_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, value);
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.now, bestText());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function startMatch() {
    audio.unlock();
    world.reset();
    screen = SCREEN_PLAY;
    audio.whistle(1);
    announce('Kick off. Ember Foxes against Azure Herons. Two minutes on the clock.');
  }

  function endMatch() {
    screen = SCREEN_OVER;
    const s = world.state.score;
    const result = s[0] > s[1] ? `Foxes ${s[0]} – ${s[1]} Herons` : s[0] < s[1] ? `Herons ${s[1]} – ${s[0]} Foxes` : `Foxes ${s[0]} – ${s[1]} Herons, a draw`;
    saveBest(result);
    announce(`Full time. ${result}.`);
  }

  function react(events) {
    if (events & EVENT_SHOT) audio.kick(1);
    if (events & EVENT_PASS) audio.pass();
    if (events & EVENT_TACKLE) audio.kick(0.5);
    if (events & EVENT_SAVE) audio.save();
    if (events & EVENT_GOAL) {
      audio.cheer();
      audio.goalHorn();
      const s = world.state.score;
      announce(`Goal! ${s[0]} – ${s[1]}.`);
    }
    if (events & EVENT_KICKOFF) audio.whistle(1);
    if (events & EVENT_FULLTIME) {
      audio.whistle(3);
      endMatch();
    }
  }

  // The shoot press is one-shot: the frame takes the actions word once and hands it to
  // the world together with the movement keys, so a press between two frames is never lost.
  let frameActions = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    frameActions = input.takeActions();
    if (frameActions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (frameActions & ACTION_RESTART && (screen === SCREEN_OVER || screen === SCREEN_PLAY)) {
      startMatch();
    } else if (frameActions & ACTION_CONFIRM && screen === SCREEN_TITLE) startMatch();
    else if (frameActions & ACTION_CONFIRM && screen === SCREEN_OVER) startMatch();
    else if (frameActions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (frameActions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        const dir = input.direction();
        const pass = input.takePass();
        const ctrl = {
          dx: dir.x, dy: dir.y, sprint: input.sprinting(), pass,
          shoot: Boolean(frameActions & ACTION_SHOOT),
        };
        frameActions &= ~ACTION_SHOOT;
        const events = world.step(STEP, ctrl);
        react(events);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, now / 1000, bestText());
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Cup. Ember Foxes against Azure Herons. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
