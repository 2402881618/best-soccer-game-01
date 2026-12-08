// Canvas drawing only: the stands and their crowd, the pitch, the players and the ball
// (a shot in the air casts its shadow on the grass below it), the scoreboard and clock,
// and the title, goal, pause and full-time screens. draw() takes the world state, the
// screen to show and a clock for the crowd's bounce, so a screenshot can freeze it.
import {
  FIELD, FONT, GOAL, GOAL_CY, MATCH_SECONDS, PALETTE, PITCH, PLAYER, TEAM_AWAY, TEAM_HOME,
} from './config.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function fmtClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const W = FIELD.width;
  const H = FIELD.height;
  const BALL_RADIUS = 8;
  canvas.width = W;
  canvas.height = H;

  function drawCrowd(state, now) {
    const excite = state.crowdExcite;
    for (const dot of state.crowd) {
      const bounce = excite > 0.03 ? Math.abs(Math.sin(now * 9 + dot.phase)) * (2 + 30 * excite) : 0;
      ctx.fillStyle = dot.color;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - bounce, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPitch() {
    // Stripes.
    const stripes = 8;
    const sw = (PITCH.x1 - PITCH.x0) / stripes;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      ctx.fillRect(PITCH.x0 + i * sw, PITCH.y0, sw + 1, PITCH.y1 - PITCH.y0);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    // Boundary.
    ctx.strokeRect(PITCH.x0, PITCH.y0, PITCH.x1 - PITCH.x0, PITCH.y1 - PITCH.y0);
    // Halfway line and centre circle.
    const cx = (PITCH.x0 + PITCH.x1) / 2;
    ctx.beginPath();
    ctx.moveTo(cx, PITCH.y0);
    ctx.lineTo(cx, PITCH.y1);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, GOAL_CY, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(cx, GOAL_CY, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, goal boxes and arcs, both ends.
    for (const side of [1, -1]) {
      const gx = side === 1 ? PITCH.x1 : PITCH.x0;
      const dir = -side;
      ctx.strokeRect(gx + dir * 150 - (side === 1 ? 150 : 0), GOAL_CY - 150, 150, 300);
      ctx.strokeRect(gx + dir * 64 - (side === 1 ? 64 : 0), GOAL_CY - 100, 64, 200);
      ctx.beginPath();
      ctx.arc(gx + dir * 108, GOAL_CY, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(gx + dir * 108, GOAL_CY, 62, side === 1 ? Math.PI * 0.62 : -Math.PI * 0.38, side === 1 ? Math.PI * 1.38 : Math.PI * 0.38);
      ctx.stroke();
    }
    // Corner arcs.
    for (const [x, y, a0, a1] of [
      [PITCH.x0, PITCH.y0, 0, Math.PI / 2],
      [PITCH.x1, PITCH.y0, Math.PI / 2, Math.PI],
      [PITCH.x1, PITCH.y1, Math.PI, Math.PI * 1.5],
      [PITCH.x0, PITCH.y1, Math.PI * 1.5, Math.PI * 2],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, 14, a0, a1);
      ctx.stroke();
    }
  }

  function drawGoals() {
    for (const side of [1, -1]) {
      const gx = side === 1 ? PITCH.x1 : PITCH.x0;
      const nx0 = side === 1 ? gx : gx - GOAL.depth;
      // Net.
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(nx0, GOAL_CY - GOAL.mouth / 2, GOAL.depth, GOAL.mouth);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i += 1) {
        const y = GOAL_CY - GOAL.mouth / 2 + (GOAL.mouth / 4) * i;
        ctx.beginPath(); ctx.moveTo(nx0, y); ctx.lineTo(nx0 + GOAL.depth, y); ctx.stroke();
      }
      for (let i = 1; i < 3; i += 1) {
        const x = nx0 + (GOAL.depth / 3) * i;
        ctx.beginPath(); ctx.moveTo(x, GOAL_CY - GOAL.mouth / 2); ctx.lineTo(x, GOAL_CY + GOAL.mouth / 2); ctx.stroke();
      }
      // Posts and crossbar.
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(gx - 3, GOAL_CY - GOAL.mouth / 2 - 3, 6, 8);
      ctx.fillRect(gx - 3, GOAL_CY + GOAL.mouth / 2 - 5, 6, 8);
      ctx.fillRect(gx - 3, GOAL_CY - GOAL.mouth / 2 - 3, 6, GOAL.mouth + 6);
    }
  }

  function drawPlayers(state) {
    const me = state.controlled;
    // Ball carrier's team-mates and the ball itself draw after the players.
    for (const p of state.players) {
      const team = p.team === 0 ? TEAM_HOME : TEAM_AWAY;
      // Shadow.
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + PLAYER.radius * 0.75, PLAYER.radius, PLAYER.radius * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();
      // Body.
      ctx.fillStyle = team.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = team.dark;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      // Facing tick.
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + p.faceX * (PLAYER.radius + 4), p.y + p.faceY * (PLAYER.radius + 4));
      ctx.stroke();
      // Number.
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 12px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(p.number), p.x, p.y + 0.5);
      // The controlled player gets a gold ring and a YOU tag.
      if (p === me) {
        ctx.strokeStyle = PALETTE.gold;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, PLAYER.radius + 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = PALETTE.gold;
        ctx.font = `bold 11px ${FONT}`;
        ctx.fillText('YOU', p.x, p.y - PLAYER.radius - 12);
      }
    }
  }

  function drawBall(state) {
    const b = state.ball;
    const lift = b.z * 0.55;
    const scale = 1 + b.z * 0.0011;
    // Shadow stays on the grass.
    const shR = Math.max(3, BALL_RADIUS * (1 - b.z * 0.0012));
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(b.x, b.y + 4, shR, shR * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    // Motion streak when it flies.
    const speed = Math.hypot(b.vx, b.vy);
    if (speed > 420) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(b.x - (b.vx / speed) * 26, b.y - lift - (b.vy / speed) * 26);
      ctx.lineTo(b.x, b.y - lift);
      ctx.stroke();
    }
    const r = BALL_RADIUS * scale;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(b.x, b.y - lift, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#212529';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#212529';
    ctx.beginPath();
    ctx.arc(b.x, b.y - lift, r * 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(b.x - r * 0.55, b.y - lift - r * 0.4, r * 0.18, 0, Math.PI * 2);
    ctx.arc(b.x + r * 0.55, b.y - lift + r * 0.35, r * 0.18, 0, Math.PI * 2);
    ctx.fill();
  }
  function drawParticles(state) {
    for (const pt of state.particles) {
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size * 0.6);
    }
    ctx.globalAlpha = 1;
  }

  function drawScoreboard(state) {
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(0, 0, W, 68);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 68);
    ctx.lineTo(W, 68);
    ctx.stroke();
    // Home chip + score, clock in the middle, away chip + score.
    const cy = 34;
    ctx.textBaseline = 'middle';
    // Team names flank the score; the clock sits under it.
    ctx.textAlign = 'right';
    ctx.fillStyle = TEAM_HOME.color;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText(TEAM_HOME.name.toUpperCase(), 472, 26);
    ctx.fillStyle = TEAM_HOME.trim;
    ctx.font = `bold 13px ${FONT}`;
    ctx.fillText('YOU ARE THE FOXES', 472, 52);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText(`${state.score[0]}  –  ${state.score[1]}`, 640, 26);
    ctx.font = `bold 18px ${FONT}`;
    ctx.fillStyle = state.timeLeft <= 10 && state.phase === 'play' ? '#ff6b6b' : PALETTE.muted;
    ctx.fillText(`${fmtClock(state.timeLeft)}  ·  2:00 MATCH`, 640, 54);
    ctx.textAlign = 'left';
    ctx.fillStyle = TEAM_AWAY.color;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText(TEAM_AWAY.name.toUpperCase(), 808, 26);
    ctx.fillStyle = TEAM_AWAY.trim;
    ctx.font = `bold 13px ${FONT}`;
    ctx.fillText('AWAY', 808, 52);
  }

  function drawHud(state) {
    const me = state.controlled;
    // Stamina, bottom left.
    ctx.fillStyle = 'rgba(16,24,40,0.85)';
    ctx.fillRect(16, H - 52, 220, 36);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(16, H - 52, 220, 36);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('STAMINA', 26, H - 34);
    const frac = me.stamina / 100;
    ctx.fillStyle = frac < 0.22 ? '#ff6b6b' : frac < 0.5 ? '#ffd43b' : '#69db7c';
    ctx.fillRect(92, H - 40, 128 * frac, 12);
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.strokeRect(92, H - 40, 128, 12);
    if (me.stamina < 22) {
      ctx.fillStyle = '#ff6b6b';
      ctx.font = `bold 11px ${FONT}`;
      ctx.fillText('TIRED — ease off sprint', 26, H - 58);
    }
    // Controls hint, bottom right.
    ctx.fillStyle = 'rgba(16,24,40,0.85)';
    ctx.fillRect(W - 436, H - 52, 420, 36);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect(W - 436, H - 52, 420, 36);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('WASD move  ·  SHIFT sprint  ·  CLICK pass  ·  SPACE shoot  ·  P pause  ·  M mute', W - 226, H - 34);
  }

  function dim(alpha) {
    ctx.fillStyle = `rgba(8,12,22,${alpha})`;
    ctx.fillRect(0, 0, W, H);
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(16,24,40,0.94)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
  }

  function drawTitle(state, best) {
    dim(0.62);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 76px ${FONT}`;
    ctx.fillText('EMBER CUP', 640, 210);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText('Ember Foxes  vs  Azure Herons', 640, 278);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `19px ${FONT}`;
    ctx.fillText('A 2-minute arcade soccer match. Pass, press, sprint — and mind your stamina.', 640, 322);
    ctx.fillText('First to the final whistle wins. You are the gold-ringed Fox.', 640, 350);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 17px ${FONT}`;
    ctx.fillText('WASD / arrows — move      SHIFT — sprint      CLICK — pass to a team-mate', 640, 420);
    ctx.fillText('SPACE or right-click — shoot at goal      P — pause      M — mute', 640, 448);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillText('PRESS SPACE OR CLICK TO KICK OFF', 640, 522);
    if (best) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `16px ${FONT}`;
      ctx.fillText(`Best result here: ${best}`, 640, 566);
    }
  }

  function drawGoalBanner(state) {
    const team = state.goalScorer === 0 ? TEAM_HOME : TEAM_AWAY;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(8,12,22,0.45)';
    ctx.fillRect(0, 150, W, 190);
    ctx.fillStyle = team.color;
    ctx.font = `bold 84px ${FONT}`;
    ctx.fillText('GOAL!', 640, 215);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 32px ${FONT}`;
    ctx.fillText(`${team.name} score — ${state.score[0]} : ${state.score[1]}`, 640, 285);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `18px ${FONT}`;
    ctx.fillText('The crowd is on its feet', 640, 322);
  }

  function drawPaused() {
    dim(0.6);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 56px ${FONT}`;
    ctx.fillText('PAUSED', 640, 380);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `20px ${FONT}`;
    ctx.fillText('Press P or click to carry on', 640, 440);
  }

  function drawFullTime(state, best) {
    dim(0.66);
    const w = 620; const h = 400;
    panel(640 - w / 2, 190, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 52px ${FONT}`;
    ctx.fillText('FULL TIME', 640, 252);
    const homeWon = state.score[0] > state.score[1];
    const draw = state.score[0] === state.score[1];
    const result = draw ? 'A hard-fought draw.' : homeWon ? 'The Foxes take it!' : 'The Herons take it.';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 40px ${FONT}`;
    ctx.fillText(`${state.score[0]}  –  ${state.score[1]}`, 640, 322);
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillStyle = homeWon ? TEAM_HOME.color : draw ? PALETTE.text : TEAM_AWAY.color;
    ctx.fillText(result, 640, 368);
    // Stats.
    const possTotal = state.stats.possession[0] + state.stats.possession[1];
    const possHome = possTotal > 0 ? Math.round((state.stats.possession[0] / possTotal) * 100) : 50;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `18px ${FONT}`;
    ctx.fillText(`Shots   ${state.stats.shots[0]}  –  ${state.stats.shots[1]}`, 640, 420);
    ctx.fillText(`Possession   ${possHome}%  –  ${100 - possHome}%`, 640, 450);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText('PRESS R OR CLICK TO PLAY AGAIN', 640, 540);
    if (best) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `15px ${FONT}`;
      ctx.fillText(`Best result here: ${best}`, 640, 570);
    }
  }

  function draw(state, screen, now, best) {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, W, H);
    drawCrowd(state, now);
    drawPitch();
    drawGoals();
    drawPlayers(state);
    drawBall(state);
    drawParticles(state);
    drawScoreboard(state);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHud(state);
    if (state.phase === 'goal' && screen === SCREEN_PLAY) drawGoalBanner(state);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawFullTime(state, best);
  }

  return { draw };
}
