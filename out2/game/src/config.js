// Every tuning number and colour in one place. The playfield is a fixed 1280x800 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 800 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A full match lasts two minutes of play. */
export const MATCH_SECONDS = 120;

/** How long the goal celebration lasts before the conceding team kicks off again. */
export const GOAL_CELEBRATION = 3;

/** The pitch: stands sit in the band between the canvas edge and these lines. */
export const PITCH = { x0: 100, y0: 112, x1: 1180, y1: 700 };
export const GOAL = { mouth: 150, depth: 26, crossbar: 34 };
export const GOAL_CY = (PITCH.y0 + PITCH.y1) / 2;

export const TEAM_HOME = {
  id: 0,
  name: 'Ember Foxes',
  short: 'FOX',
  color: '#ff7a1a',
  dark: '#c2410c',
  trim: '#ffd43b',
  attacks: 1, // home attacks the right-hand goal
};
export const TEAM_AWAY = {
  id: 1,
  name: 'Azure Herons',
  short: 'HER',
  color: '#4dabf7',
  dark: '#1864ab',
  trim: '#e7f5ff',
  attacks: -1,
};

export const PLAYER = {
  radius: 13,
  baseSpeed: 238,
  sprintSpeed: 342,
  tiredSpeed: 188,
  withBall: 0.92,
  pressed: 0.86,
  staminaMax: 100,
  sprintDrain: 24,
  regenWalk: 11,
  regenIdle: 18,
  tiredBelow: 22,
  trapRadius: 20,
  tackleRadius: 24,
  tackleCooldown: 1.1,
};

export const BALL = {
  radius: 8,
  friction: 1.15, // exponential damping per second while rolling
  passSpeed: 580,
  shotSpeed: 880,
  shotRise: 150,
  shotRiseJitter: 110,
  gravity: 560,
  wallBounce: 0.55,
};

export const PALETTE = {
  backdrop: '#0d1526',
  stand: '#16213a',
  grassA: '#2f9e44',
  grassB: '#2b8a3e',
  line: 'rgba(255,255,255,0.85)',
  panel: '#101828',
  panelEdge: '#2b3a55',
  text: '#f1f3f5',
  muted: '#adb5bd',
  gold: '#ffd43b',
  white: '#ffffff',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Crowd dots, one per seat block, drawn in the stands around the pitch. */
export const CROWD = {
  count: 300,
  colors: ['#f1f3f5', '#e8590c', '#1971c2', '#ffd43b', '#fa5252', '#69db7c', '#9775fa'],
};

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'ember-cup.best';
