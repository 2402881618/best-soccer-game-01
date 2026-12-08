// The game's rules and state, with no drawing and no browser in it: two 5-a-side teams, a
// ball with height (shots rise, the shadow stays on the grass), passing, shooting, tackling,
// stamina and sprinting, goalkeepers who dive at shots, a 2-minute clock, kickoffs and a
// full-time whistle. step() advances one fixed step and returns what happened as bit flags,
// so the caller can react without the world knowing about screens or sound. Nothing here
// allocates after createWorld returns.
import {
  BALL, CROWD, GOAL, GOAL_CELEBRATION, GOAL_CY, MATCH_SECONDS, PITCH, PLAYER,
  TEAM_AWAY, TEAM_HOME,
} from './config.js';

export const EVENT_GOAL = 1;
export const EVENT_SAVE = 2;
export const EVENT_SHOT = 4;
export const EVENT_PASS = 8;
export const EVENT_TACKLE = 16;
export const EVENT_KICKOFF = 32;
export const EVENT_FULLTIME = 64;

const ROLES = ['GK', 'DF', 'DF', 'MF', 'FW'];

/** Formation spots for a team that attacks `dir` (+1 right, -1 left). */
function formation(team) {
  const dir = team.attacks;
  const cx = (PITCH.x0 + PITCH.x1) / 2;
  const cy = GOAL_CY;
  const own = dir === 1 ? PITCH.x0 : PITCH.x1;
  const fx = (d) => cx + dir * d;
  return [
    { role: 'GK', x: own + dir * 34, y: cy },
    { role: 'DF', x: fx(-330), y: cy - 120 },
    { role: 'DF', x: fx(-330), y: cy + 120 },
    { role: 'MF', x: fx(-140), y: cy },
    { role: 'FW', x: fx(60), y: cy },
  ];
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createWorld(random) {
  const players = [];
  for (const team of [TEAM_HOME, TEAM_AWAY]) {
    const spots = formation(team);
    for (let i = 0; i < 5; i += 1) {
      const spot = spots[i];
      players.push({
        team: team.id, role: spot.role, homeX: spot.x, homeY: spot.y,
        x: spot.x, y: spot.y, vx: 0, vy: 0, faceX: team.attacks, faceY: 0,
        stamina: PLAYER.staminaMax, tackleCd: 0, stumble: 0, sprinting: false,
        moving: false, number: i + 1,
      });
    }
  }
  const ball = { x: 640, y: GOAL_CY, z: 0, vx: 0, vy: 0, vz: 0, owner: null, passTarget: null, passTeam: -1, blockCd: 0 };
  const crowd = [];
  for (let i = 0; i < CROWD.count; i += 1) {
    // Seats in the band around the pitch: sides and ends, never over the HUD.
    const side = Math.floor(random() * 4);
    let x; let y;
    if (side === 0) { x = 10 + random() * 78; y = PITCH.y0 + random() * (PITCH.y1 - PITCH.y0); }
    else if (side === 1) { x = PITCH.x1 + 12 + random() * 78; y = PITCH.y0 + random() * (PITCH.y1 - PITCH.y0); }
    else if (side === 2) { x = PITCH.x0 + random() * (PITCH.x1 - PITCH.x0); y = 78 + random() * 24; }
    else { x = PITCH.x0 + random() * (PITCH.x1 - PITCH.x0); y = PITCH.y1 + 8 + random() * 24; }
    crowd.push({
      x, y,
      color: CROWD.colors[Math.floor(random() * CROWD.colors.length)],
      phase: random() * Math.PI * 2,
    });
  }
  const particles = [];
  const state = {
    players, ball, crowd, particles,
    score: [0, 0],
    timeLeft: MATCH_SECONDS,
    phase: 'kickoff', // kickoff | play | goal | fulltime
    goalTimer: 0,
    goalScorer: -1,
    crowdExcite: 0,
    stats: { shots: [0, 0], possession: [0, 0] },
    controlled: players[4], // home forward kicks off
    switchTimer: 0,
    kickoffTeam: 0,
    elapsed: 0,
  };

  function teamOf(id) {
    return id === 0 ? TEAM_HOME : TEAM_AWAY;
  }
  function goalXFor(team) {
    return team.attacks === 1 ? PITCH.x1 : PITCH.x0;
  }
  function ownGoalXFor(team) {
    return team.attacks === 1 ? PITCH.x0 : PITCH.x1;
  }
  function dist(ax, ay, bx, by) {
    return Math.hypot(ax - bx, ay - by);
  }
  function nearestTeammateTo(x, y, teamId, exclude) {
    let best = null; let bestD = Infinity;
    for (const p of players) {
      if (p.team !== teamId || p === exclude || p.role === 'GK') continue;
      const d = dist(x, y, p.x, p.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  function placeFormation() {
    for (const p of players) {
      const spots = formation(teamOf(p.team));
      const spot = spots[p.number - 1];
      p.homeX = spot.x; p.homeY = spot.y;
      p.x = spot.x; p.y = spot.y; p.vx = 0; p.vy = 0;
      p.stamina = Math.max(p.stamina, 60);
      p.tackleCd = 0; p.stumble = 0;
    }
  }

  function kickoff(teamId) {
    placeFormation();
    state.kickoffTeam = teamId;
    const fw = players.find((p) => p.team === teamId && p.role === 'FW');
    fw.x = 640; fw.y = GOAL_CY;
    ball.x = 640; ball.y = GOAL_CY; ball.z = 0;
    ball.vx = 0; ball.vy = 0; ball.vz = 0;
    ball.owner = fw; ball.passTarget = null; ball.passTeam = -1;
    state.phase = 'play';
    state.controlled = fw;
    state.switchTimer = 0;
    return EVENT_KICKOFF;
  }

  function reset() {
    state.score = [0, 0];
    state.timeLeft = MATCH_SECONDS;
    state.goalTimer = 0;
    state.goalScorer = -1;
    state.crowdExcite = 0;
    state.stats = { shots: [0, 0], possession: [0, 0] };
    state.particles.length = 0;
    state.elapsed = 0;
    for (const p of players) p.stamina = PLAYER.staminaMax;
    kickoff(0);
  }

  function spawnConfetti(x, y, color) {
    for (let i = 0; i < 70 && particles.length < 140; i += 1) {
      particles.push({
        x, y,
        vx: (random() - 0.5) * 420, vy: -random() * 380 - 60,
        life: 1.6 + random() * 0.9, maxLife: 2.5,
        color: random() < 0.5 ? color : '#ffd43b',
        size: 3 + random() * 4,
      });
    }
  }

  function doGoal(teamId, lineX, side) {
    state.score[teamId] += 1;
    state.goalScorer = teamId;
    state.phase = 'goal';
    state.goalTimer = GOAL_CELEBRATION;
    state.crowdExcite = 1;
    const gx = goalXFor(teamOf(teamId));
    spawnConfetti(gx, GOAL_CY, teamOf(teamId).color);
    // Stop the ball dead just inside the net so it cannot re-cross the line.
    ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.z = 0;
    ball.x = lineX + side * 12;
    return EVENT_GOAL;
  }

  function goalKick(defendingTeamId) {
    const gk = players.find((p) => p.team === defendingTeamId && p.role === 'GK');
    const gx = ownGoalXFor(teamOf(defendingTeamId));
    ball.x = gx + (teamOf(defendingTeamId).attacks === 1 ? 44 : -44);
    ball.y = GOAL_CY + (random() - 0.5) * 60;
    ball.z = 0; ball.vx = 0; ball.vy = 0; ball.vz = 0;
    ball.owner = gk; ball.passTarget = null; ball.passTeam = -1;
    gk.x = ball.x; gk.y = ball.y;
  }

  function chooseReceiver(owner, tx, ty) {
    const dx = tx - owner.x; const dy = ty - owner.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len; const uy = dy / len;
    let best = null; let bestScore = -Infinity;
    for (const p of players) {
      if (p.team !== owner.team || p === owner) continue;
      const px = p.x - owner.x; const py = p.y - owner.y;
      const pd = Math.hypot(px, py) || 1;
      const align = (px * ux + py * uy) / pd;
      const forward = (p.x - owner.x) * teamOf(owner.team).attacks;
      let score = align * 1.6 - pd / 900 + forward / 500;
      if (p.role === 'GK') score -= 1.2;
      // Prefer a teammate with space around them.
      let nearestOpp = Infinity;
      for (const o of players) {
        if (o.team === owner.team) continue;
        nearestOpp = Math.min(nearestOpp, dist(p.x, p.y, o.x, o.y));
      }
      score += Math.min(nearestOpp, 200) / 400;
      if (score > bestScore) { bestScore = score; best = p; }
    }
    return best;
  }

  function passBall(owner, tx, ty) {
    const target = chooseReceiver(owner, tx, ty);
    if (!target) return 0;
    const lead = 0.3;
    const txp = target.x + target.vx * lead;
    const typ = target.y + target.vy * lead;
    const dx = txp - owner.x; const dy = typ - owner.y;
    const len = Math.hypot(dx, dy) || 1;
    ball.owner = null;
    ball.passTarget = target;
    ball.passTeam = owner.team;
    ball.vx = (dx / len) * BALL.passSpeed;
    ball.vy = (dy / len) * BALL.passSpeed;
    ball.vz = 0; ball.z = 0;
    ball.x = owner.x + (dx / len) * 18;
    ball.y = owner.y + (dy / len) * 18;
    return EVENT_PASS;
  }

  function shootBall(shooter) {
    const team = teamOf(shooter.team);
    const gx = goalXFor(team);
    const aimY = GOAL_CY + (shooter.y > GOAL_CY ? -54 : 54) + (random() - 0.5) * 44;
    const dx = gx - shooter.x; const dy = aimY - shooter.y;
    const len = Math.hypot(dx, dy) || 1;
    ball.owner = null;
    ball.passTarget = null;
    ball.passTeam = shooter.team;
    ball.vx = (dx / len) * BALL.shotSpeed;
    ball.vy = (dy / len) * BALL.shotSpeed;
    ball.vz = BALL.shotRise + random() * BALL.shotRiseJitter;
    ball.x = shooter.x + (dx / len) * 18;
    ball.y = shooter.y + (dy / len) * 18;
    state.stats.shots[shooter.team] += 1;
    state.crowdExcite = Math.max(state.crowdExcite, 0.45);
    return EVENT_SHOT;
  }

  function maybeSwitchControl() {
    const b = ball;
    let want = state.controlled;
    if (b.owner && b.owner.team === 0 && b.owner.role !== 'GK') want = b.owner;
    else {
      const tx = b.owner ? b.owner.x : b.x;
      const ty = b.owner ? b.owner.y : b.y;
      const near = nearestTeammateTo(tx, ty, 0, null);
      if (near) want = near;
    }
    if (want !== state.controlled) state.controlled = want;
  }

  function playerSpeed(p, sprinting, pressed) {
    let speed = PLAYER.baseSpeed;
    if (sprinting && p.stamina > 0) speed = PLAYER.sprintSpeed;
    if (p.stamina < PLAYER.tiredBelow) speed = Math.min(speed, PLAYER.tiredSpeed);
    if (ball.owner === p) speed *= PLAYER.withBall;
    if (pressed) speed *= PLAYER.pressed;
    if (p.stumble > 0) speed *= 0.6;
    return speed;
  }

  function movePlayer(p, tx, ty, dt, sprint) {
    const dx = tx - p.x; const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    const pressed = ball.owner && ball.owner.team !== p.team
      && p.team !== ball.owner.team && dist(p.x, p.y, ball.owner.x, ball.owner.y) < 30;
    const speed = playerSpeed(p, sprint, pressed && ball.owner !== p);
    if (d > 6) {
      const ux = dx / d; const uy = dy / d;
      p.vx = ux * speed; p.vy = uy * speed;
      p.faceX = ux; p.faceY = uy;
      p.moving = true;
    } else {
      p.vx = 0; p.vy = 0;
      p.moving = false;
    }
    p.x = clamp(p.x + p.vx * dt, PITCH.x0 + PLAYER.radius, PITCH.x1 - PLAYER.radius);
    p.y = clamp(p.y + p.vy * dt, PITCH.y0 + PLAYER.radius, PITCH.y1 - PLAYER.radius);
    p.sprinting = sprint && p.moving && p.stamina > 0;
    if (p.sprinting) p.stamina = Math.max(0, p.stamina - PLAYER.sprintDrain * dt);
    else p.stamina = Math.min(PLAYER.staminaMax, p.stamina + (p.moving ? PLAYER.regenWalk : PLAYER.regenIdle) * dt);
    if (p.tackleCd > 0) p.tackleCd -= dt;
    if (p.stumble > 0) p.stumble -= dt;
  }

  function aiTarget(p) {
    const b = ball;
    const team = teamOf(p.team);
    const gx = goalXFor(team);
    const ownGx = ownGoalXFor(team);
    const carrier = b.owner;
    const ballX = carrier ? carrier.x : b.x;
    const ballY = carrier ? carrier.y : b.y;

    if (p.role === 'GK') {
      // Hold the line between ball and goal, and rush a shot's landing spot.
      const shotComing = !carrier && b.passTeam !== p.team && Math.abs(b.vx) > 480
        && ((team.attacks === 1 && b.vx < 0) || (team.attacks === -1 && b.vx > 0));
      if (shotComing) {
        const t = (ownGx - b.x) / (b.vx || 1);
        const landY = clamp(b.y + b.vy * t, GOAL_CY - 70, GOAL_CY + 70);
        return { x: ownGx + (team.attacks === 1 ? 26 : -26), y: landY, sprint: true };
      }
      return {
        x: ownGx + (team.attacks === 1 ? 26 : -26),
        y: GOAL_CY + clamp(ballY - GOAL_CY, -58, 58) * 0.62,
        sprint: false,
      };
    }

    if (carrier && carrier.team === p.team) {
      if (carrier === p) {
        // Dribble at goal; shoot from range, pass when pressed.
        const dGoal = dist(p.x, p.y, gx, GOAL_CY);
        return { x: gx, y: GOAL_CY + (p.y > GOAL_CY ? -30 : 30), sprint: dGoal > 260, dribble: true };
      }
      // Support: push up into space ahead of the ball.
      const shift = 0.38;
      return {
        x: clamp(p.homeX + (ballX - p.homeX) * shift, PITCH.x0 + 30, PITCH.x1 - 30),
        y: clamp(p.homeY + (ballY - p.homeY) * 0.3, PITCH.y0 + 30, PITCH.y1 - 30),
        sprint: false,
      };
    }

    if (!carrier) {
      // Loose ball: the closest outfield player of each side chases it.
      const closest = nearestTeammateTo(b.x, b.y, p.team, null);
      if (closest === p) return { x: b.x, y: b.y, sprint: true };
      return { x: p.homeX, y: p.homeY, sprint: false };
    }

    // Opponent has the ball: the two closest press, the rest drop goal-side.
    let rank = 0;
    for (const q of players) {
      if (q.team === p.team && q.role !== 'GK' && dist(q.x, q.y, carrier.x, carrier.y) < dist(p.x, p.y, carrier.x, carrier.y)) rank += 1;
    }
    if (rank < 2) return { x: carrier.x, y: carrier.y, sprint: true };
    return {
      x: clamp(p.homeX + (carrier.x - p.homeX) * 0.2, PITCH.x0 + 30, PITCH.x1 - 30),
      y: clamp(p.homeY + (carrier.y - p.homeY) * 0.2, PITCH.y0 + 30, PITCH.y1 - 30),
      sprint: false,
    };
  }

  function aiDecide(p, dt) {
    // A teammate AI with the ball shoots from range or passes out of pressure.
    if (ball.owner !== p) return 0;
    const team = teamOf(p.team);
    const gx = goalXFor(team);
    const dGoal = dist(p.x, p.y, gx, GOAL_CY);
    let pressed = false;
    for (const o of players) {
      if (o.team !== p.team && dist(o.x, o.y, p.x, p.y) < 34) pressed = true;
    }
    if (dGoal < 300 && random() < dt * 1.4) return shootBall(p);
    if (pressed && random() < dt * 2.2) {
      const ahead = players.filter((q) => q.team === p.team && q !== p && (q.x - p.x) * team.attacks > 0);
      const target = ahead.length > 0 ? ahead[Math.floor(random() * ahead.length)] : null;
      if (target) return passBall(p, target.x, target.y);
    }
    return 0;
  }

  function tryTackles(dt) {
    if (!ball.owner) return 0;
    const carrier = ball.owner;
    let events = 0;
    for (const o of players) {
      if (o.team === carrier.team || o.tackleCd > 0) continue;
      if (dist(o.x, o.y, carrier.x, carrier.y) > PLAYER.tackleRadius) continue;
      if (random() >= 1.5 * dt) continue;
      const chance = 0.5 + (carrier.stamina < 30 ? 0.15 : 0) - (carrier.sprinting ? 0.1 : 0);
      if (random() < chance) {
        ball.owner = o;
        ball.x = o.x + o.faceX * 16; ball.y = o.y + o.faceY * 16;
        o.tackleCd = 0.6;
        events |= EVENT_TACKLE;
      } else {
        o.tackleCd = PLAYER.tackleCooldown;
        carrier.stumble = 0.3;
      }
      break; // one tackle attempt per step at most
    }
    return events;
  }

  function separatePlayers() {
    for (let i = 0; i < players.length; i += 1) {
      for (let j = i + 1; j < players.length; j += 1) {
        const a = players[i]; const b = players[j];
        const dx = b.x - a.x; const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = PLAYER.radius * 2 - 2;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const ux = dx / d; const uy = dy / d;
          a.x -= ux * push; a.y -= uy * push;
          b.x += ux * push; b.y += uy * push;
        }
      }
    }
  }

  function stepBall(dt) {
    const b = ball;
    let events = 0;
    if (b.owner) {
      const o = b.owner;
      b.x = o.x + o.faceX * 18;
      b.y = o.y + o.faceY * 18;
      b.z = 0; b.vx = 0; b.vy = 0; b.vz = 0;
      state.stats.possession[o.team] += dt;
      return 0;
    }
    if (b.blockCd > 0) b.blockCd -= dt;
    // Integrate, with gravity on the height while a shot is in the air.
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    if (b.z > 0 || b.vz !== 0) {
      b.vz -= BALL.gravity * dt;
      if (b.z <= 0) { b.z = 0; if (b.vz < 0) b.vz = 0; }
    }
    const damp = Math.exp(-BALL.friction * dt);
    b.vx *= damp; b.vy *= damp;

    const speed = Math.hypot(b.vx, b.vy);
    // Sidelines bounce; the goal lines bounce too, except through the mouth.
    if (b.y < PITCH.y0 + BALL.radius) { b.y = PITCH.y0 + BALL.radius; b.vy = Math.abs(b.vy) * BALL.wallBounce; }
    if (b.y > PITCH.y1 - BALL.radius) { b.y = PITCH.y1 - BALL.radius; b.vy = -Math.abs(b.vy) * BALL.wallBounce; }

    for (const side of [1, -1]) {
      const lineX = side === 1 ? PITCH.x1 : PITCH.x0;
      const crossed = side === 1 ? b.x > lineX : b.x < lineX;
      if (!crossed) continue;
      const inMouth = Math.abs(b.y - GOAL_CY) < GOAL.mouth / 2;
      if (inMouth && b.z < GOAL.crossbar) {
        // The keeper gets a glove to it when they are on the ball's line.
        const defending = side === 1 ? 1 : 0;
        const gk = players.find((p) => p.team === defending && p.role === 'GK');
        if (gk && Math.abs(gk.y - b.y) < 34 && Math.abs(gk.x - lineX) < 60) {
          b.x = lineX - side * 6;
          b.vx = -b.vx * 0.42;
          b.vy = (random() - 0.5) * 280;
          b.vz = 110 + random() * 90;
          b.passTarget = null;
          state.crowdExcite = Math.max(state.crowdExcite, 0.35);
          return EVENT_SAVE;
        }
        // A goal for the team attacking this end.
        const scorer = side === 1 ? 0 : 1;
        return doGoal(scorer, lineX, side);
      }
      if (inMouth) {
        // Off the crossbar: back into play.
        b.x = lineX;
        b.vx = -b.vx * 0.5;
        b.vz = Math.abs(b.vz) * 0.4 + 60;
        continue;
      }
      // Behind the goal, outside the mouth: a goal kick for the defending side
      // (the right-hand goal belongs to the away side, the left-hand one to home).
      goalKick(side === 1 ? 1 : 0);
      return 0;
    }

    // Trapping: the intended receiver first, then anyone close to a slow, low ball.
    if (b.z < 16) {
      if (b.passTarget) {
        const t = b.passTarget;
        if (dist(b.x, b.y, t.x, t.y) < 26 && speed < 760) {
          b.owner = t; b.passTarget = null; b.vx = 0; b.vy = 0;
          return 0;
        }
        if (speed < 60) b.passTarget = null;
      }
      let best = null; let bestD = Infinity;
      for (const p of players) {
        const d = dist(b.x, b.y, p.x, p.y);
        if (d < bestD) { bestD = d; best = p; }
      }
      if (best && bestD < PLAYER.trapRadius && speed < 520) {
        b.owner = best; b.passTarget = null; b.vx = 0; b.vy = 0;
        return 0;
      }
      // A fast ball can still be intercepted by an opponent in its path.
      if (best && best.team !== b.passTeam && bestD < 16 && b.blockCd <= 0 && random() < 2.5 * dt) {
        b.owner = best; b.passTarget = null; b.vx = 0; b.vy = 0;
        return 0;
      }
    }
    return events;
  }

  function step(dt, ctrl) {
    let events = 0;
    state.elapsed += dt;
    // Confetti always falls.
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const pt = particles[i];
      pt.life -= dt;
      pt.vy += 300 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }
    state.crowdExcite = Math.max(0, state.crowdExcite - 0.1 * dt);

    if (state.phase === 'goal') {
      state.goalTimer -= dt;
      // Players jog back toward their spots during the celebration; the ball rests
      // in the net and is not simulated again until the next kickoff.
      for (const p of players) movePlayer(p, p.homeX, p.homeY, dt, false);
      if (state.goalTimer <= 0) {
        if (state.timeLeft <= 0) {
          state.phase = 'fulltime';
          events |= EVENT_FULLTIME;
        } else {
          events |= kickoff(1 - state.goalScorer);
        }
      }
      return events;
    }
    if (state.phase !== 'play') return events;

    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      state.phase = 'fulltime';
      return EVENT_FULLTIME;
    }

    // The controlled player answers the input; everyone else answers the AI.
    const me = state.controlled;
    const ctrlTarget = {
      x: me.x + ctrl.dx * 60,
      y: me.y + ctrl.dy * 60,
    };
    if (ctrl.dx !== 0 || ctrl.dy !== 0) {
      me.faceX = ctrl.dx; me.faceY = ctrl.dy;
    }
    movePlayer(me, ctrlTarget.x, ctrlTarget.y, dt, ctrl.sprint && me.stamina > 0);

    for (const p of players) {
      if (p === me) continue;
      const t = aiTarget(p);
      movePlayer(p, t.x, t.y, dt, t.sprint);
      if (t.dribble) events |= aiDecide(p, dt);
    }
    // The controlled player may also be the ball carrier: their pass and shot.
    if (ball.owner === me) {
      if (ctrl.pass) events |= passBall(me, ctrl.pass.x, ctrl.pass.y);
      else if (ctrl.shoot) events |= shootBall(me);
    } else if (ball.owner && ball.owner.team === 0 && ball.owner !== me) {
      // A teammate AI with the ball still makes its own decisions.
      events |= aiDecide(ball.owner, dt);
    }

    events |= tryTackles(dt);
    events |= stepBall(dt);
    separatePlayers();

    state.switchTimer -= dt;
    if (state.switchTimer <= 0) {
      maybeSwitchControl();
      state.switchTimer = 0.5;
    }
    return events;
  }

  return {
    state,
    reset,
    kickoff,
    step,
    passBall,
    shootBall,
    teamOf,
    goalXFor,
  };
}
