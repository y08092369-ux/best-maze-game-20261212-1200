// All drawing: the hedge grove under the lantern, the side panel with
// the counters and the filling map, and the title / clear / end cards.
// The canvas is a fixed 1280x720 stage; the maze view is the left
// 864x668 and the panel the right 340, so every screenshot carries the
// maze, the map, the exit marker, the timer and the step count together.
import { SCREEN, exploredShare, formatTime } from './game.js';
import { cellCentre } from './maze.js';
import { drawMinimap, roundRect } from './minimap.js';
import { tileHash } from './rng.js';
import { isMuted } from './audio.js';

export const VIEW = { x: 26, y: 26, w: 864, h: 668 };
export const TILE = 56;
const PANEL_X = 914;
const INK = '#f3e9d2';
const DIM = '#9fc4b2';
const AMBER = '#ffb45e';
const CORAL = '#ff6b4a';
const MINT = '#7ef0c1';

export function draw(ctx, state) {
  ctx.fillStyle = '#071d23';
  ctx.fillRect(0, 0, 1280, 720);
  drawGrove(ctx, state);
  drawPanel(ctx, state);
  if (state.screen === SCREEN.TITLE) drawTitle(ctx, state);
  if (state.screen === SCREEN.CLEAR) drawClear(ctx, state, false);
  if (state.screen === SCREEN.VICTORY) drawClear(ctx, state, true);
  if (state.screen === SCREEN.OVER) drawOver(ctx, state);
  if (state.paused && state.screen === SCREEN.PLAY) drawPaused(ctx);
}

/** Clickable buttons for the current screen, in canvas coordinates. */
export function buttons(state) {
  if (state.screen === SCREEN.TITLE) return [{ id: 'confirm', x: 300, y: 548, w: 316, h: 64, label: '▶  LIGHT THE LANTERN' }];
  if (state.screen === SCREEN.CLEAR) return [{ id: 'confirm', x: 330, y: 566, w: 256, h: 58, label: 'NEXT GROVE  ▶' }];
  if (state.screen === SCREEN.OVER) return [{ id: 'confirm', x: 330, y: 500, w: 256, h: 58, label: 'RELIGHT & RETRY' }];
  if (state.screen === SCREEN.VICTORY) return [{ id: 'confirm', x: 330, y: 586, w: 256, h: 58, label: 'WALK IT AGAIN' }];
  return [];
}

// ---------------------------------------------------------------- grove
function cameraOrigin(state) {
  const { maze } = state;
  const viewW = VIEW.w / TILE; const viewH = VIEW.h / TILE;
  const clamp = (v, max) => (max <= 0 ? max / 2 : Math.max(0, Math.min(max, v)));
  return {
    x: clamp(state.camera.x - viewW / 2, maze.tw - viewW),
    y: clamp(state.camera.y - viewH / 2, maze.th - viewH),
  };
}

/** Screen position of a tile-space point (also used for click-to-walk). */
export function toScreen(state, x, y) {
  const cam = cameraOrigin(state);
  return { x: VIEW.x + (x - cam.x) * TILE, y: VIEW.y + (y - cam.y) * TILE };
}
export function toTile(state, px, py) {
  const cam = cameraOrigin(state);
  return { x: Math.floor(cam.x + (px - VIEW.x) / TILE), y: Math.floor(cam.y + (py - VIEW.y) / TILE) };
}

function drawGrove(ctx, state) {
  const { maze } = state;
  const cam = cameraOrigin(state);
  ctx.save();
  roundRect(ctx, VIEW.x, VIEW.y, VIEW.w, VIEW.h, 16);
  ctx.clip();
  ctx.fillStyle = '#0b2a30';
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  const x0 = Math.max(0, Math.floor(cam.x)); const y0 = Math.max(0, Math.floor(cam.y));
  const x1 = Math.min(maze.tw - 1, Math.ceil(cam.x + VIEW.w / TILE));
  const y1 = Math.min(maze.th - 1, Math.ceil(cam.y + VIEW.h / TILE));
  for (let ty = y0; ty <= y1; ty += 1) {
    for (let tx = x0; tx <= x1; tx += 1) {
      const sx = VIEW.x + (tx - cam.x) * TILE;
      const sy = VIEW.y + (ty - cam.y) * TILE;
      if (maze.tiles[ty * maze.tw + tx] === 1) drawHedge(ctx, tx, ty, sx, sy);
      else drawStone(ctx, state, tx, ty, sx, sy);
    }
  }
  drawChalk(ctx, state);
  drawGate(ctx, state);
  for (const item of state.pickups) if (!item.taken) drawPickup(ctx, state, item);
  for (const wisp of state.wisps) drawWisp(ctx, state, wisp);
  drawKeeper(ctx, state);
  drawParticles(ctx, state);
  drawDarkness(ctx, state);
  drawFloaters(ctx, state);
  ctx.restore();
  roundRect(ctx, VIEW.x, VIEW.y, VIEW.w, VIEW.h, 16);
  ctx.strokeStyle = 'rgba(255,190,110,.5)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Objective ribbon across the top of the grove.
  const objective = state.hasKey ? 'Reach the EXIT GATE' : 'Find the BRASS KEY, then the gate';
  ctx.font = 'bold 21px Georgia, serif';
  const w = ctx.measureText(objective).width + 44;
  roundRect(ctx, VIEW.x + 16, VIEW.y + 14, w, 40, 20);
  ctx.fillStyle = 'rgba(6,26,30,.82)';
  ctx.fill();
  ctx.strokeStyle = state.hasKey ? CORAL : '#ffd166';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = state.hasKey ? '#ffb59d' : '#ffe1a1';
  ctx.textAlign = 'left';
  ctx.fillText(objective, VIEW.x + 38, VIEW.y + 42);
}

function drawStone(ctx, state, tx, ty, sx, sy) {
  const seen = state.explored.has(ty * state.maze.tw + tx);
  const grain = tileHash(tx, ty);
  ctx.fillStyle = seen ? (grain > 0.5 ? '#3d5a55' : '#36524d') : '#24403f';
  ctx.fillRect(sx, sy, TILE, TILE);
  ctx.strokeStyle = 'rgba(0,0,0,.18)';
  ctx.lineWidth = 1;
  ctx.strokeRect(sx + 0.5, sy + 0.5, TILE - 1, TILE - 1);
  if (grain > 0.72) { // a fallen leaf or two on the path
    ctx.fillStyle = 'rgba(255,180,94,.35)';
    ctx.beginPath();
    ctx.ellipse(sx + TILE * (0.25 + grain * 0.5), sy + TILE * 0.65, 5, 2.6, grain * 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHedge(ctx, tx, ty, sx, sy) {
  const shade = tileHash(tx, ty, 3);
  ctx.fillStyle = shade > 0.5 ? '#14532d' : '#0f4527';
  ctx.fillRect(sx, sy, TILE, TILE);
  // Leafy crown: overlapping blobs so walls read as hedge, not blocks.
  for (let i = 0; i < 7; i += 1) {
    const hx = tileHash(tx, ty, 10 + i); const hy = tileHash(tx, ty, 30 + i);
    ctx.fillStyle = ['#1c6b3c', '#22804a', '#175c34', '#2a9455'][i % 4];
    ctx.beginPath();
    ctx.arc(sx + 8 + hx * (TILE - 16), sy + 8 + hy * (TILE - 16), 9 + hx * 8, 0, Math.PI * 2);
    ctx.fill();
  }
  if (shade > 0.86) { // the odd ember-berry glinting in the hedge
    ctx.fillStyle = '#ff9d5c';
    ctx.beginPath();
    ctx.arc(sx + TILE * 0.7, sy + TILE * 0.3, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  ctx.fillRect(sx, sy + TILE - 7, TILE, 7);
}

function drawChalk(ctx, state) {
  for (const mark of state.chalkMarks) {
    const s = toScreen(state, mark.x, mark.y);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.strokeStyle = 'rgba(255,255,255,.92)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-10, -10); ctx.lineTo(10, 10);
    ctx.moveTo(10, -10); ctx.lineTo(-10, 10);
    ctx.stroke();
    ctx.restore();
  }
}

function drawGate(ctx, state) {
  const exit = cellCentre(state.maze.exit);
  const s = toScreen(state, exit.x, exit.y);
  if (s.x < VIEW.x - 90 || s.y < VIEW.y - 110 || s.x > VIEW.x + VIEW.w + 90 || s.y > VIEW.y + VIEW.h + 90) return;
  const pulse = 0.75 + Math.sin(state.clock * 3.2) * 0.25;
  const glow = ctx.createRadialGradient(s.x, s.y, 4, s.x, s.y, 96);
  glow.addColorStop(0, `rgba(255,122,69,${0.55 * pulse})`);
  glow.addColorStop(1, 'rgba(255,122,69,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(s.x, s.y, 96, 0, Math.PI * 2); ctx.fill();
  // Stone arch with a warm doorway.
  ctx.fillStyle = '#5b4a3a';
  roundRect(ctx, s.x - 34, s.y - 46, 68, 78, 30);
  ctx.fill();
  const door = ctx.createLinearGradient(s.x, s.y - 40, s.x, s.y + 32);
  door.addColorStop(0, '#ffd98a');
  door.addColorStop(1, '#ff7a45');
  ctx.fillStyle = door;
  roundRect(ctx, s.x - 24, s.y - 36, 48, 68, 22);
  ctx.fill();
  if (!state.hasKey && !state.gateOpen) {
    // Locked: iron bars and a padlock, so the key's job is obvious.
    ctx.strokeStyle = '#2c2118';
    ctx.lineWidth = 5;
    for (const dx of [-14, 0, 14]) {
      ctx.beginPath(); ctx.moveTo(s.x + dx, s.y - 34); ctx.lineTo(s.x + dx, s.y + 30); ctx.stroke();
    }
    ctx.fillStyle = '#ffd166';
    roundRect(ctx, s.x - 11, s.y - 2, 22, 19, 4);
    ctx.fill();
    ctx.strokeStyle = '#8a5a10';
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(s.x, s.y - 2, 8, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#5c3a08';
    ctx.beginPath(); ctx.arc(s.x, s.y + 7, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.font = 'bold 19px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff3d6';
  ctx.strokeStyle = 'rgba(60,20,0,.85)';
  ctx.lineWidth = 4;
  const label = state.hasKey ? 'EXIT — OPEN!' : 'EXIT GATE';
  ctx.strokeText(label, s.x, s.y - 56);
  ctx.fillText(label, s.x, s.y - 56);
}

function drawPickup(ctx, state, item) {
  const s = toScreen(state, item.x, item.y);
  if (s.x < VIEW.x - 50 || s.y < VIEW.y - 50 || s.x > VIEW.x + VIEW.w + 50 || s.y > VIEW.y + VIEW.h + 50) return;
  const bob = Math.sin(state.clock * 3 + item.x * 2 + item.y) * 3.5;
  ctx.save();
  ctx.translate(s.x, s.y + bob);
  if (item.kind === 'key') {
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 44);
    glow.addColorStop(0, 'rgba(255,209,102,.65)');
    glow.addColorStop(1, 'rgba(255,209,102,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, 44, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(-11, 0, 10, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-2, 0); ctx.lineTo(24, 0); ctx.stroke();
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(16, 10); ctx.moveTo(24, 0); ctx.lineTo(24, 13); ctx.stroke();
    ctx.font = 'bold 15px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe1a1';
    ctx.fillText('KEY', 0, -22);
  } else if (item.kind === 'flask') {
    ctx.fillStyle = '#8a4b16';
    roundRect(ctx, -10, -6, 20, 24, 7); ctx.fill();
    ctx.fillStyle = '#ffb45e';
    roundRect(ctx, -7, 2, 14, 13, 5); ctx.fill();
    ctx.fillStyle = '#5c3a08';
    ctx.fillRect(-4, -14, 8, 9);
    ctx.font = 'bold 13px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffcf96';
    ctx.fillText('OIL', 0, -20);
  } else {
    ctx.rotate(Math.sin(state.clock * 2.4 + item.x) * 0.35);
    ctx.fillStyle = MINT;
    ctx.beginPath();
    ctx.moveTo(0, -15); ctx.lineTo(9, 0); ctx.lineTo(0, 15); ctx.lineTo(-9, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    ctx.beginPath();
    ctx.moveTo(0, -15); ctx.lineTo(9, 0); ctx.lineTo(0, 0);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawWisp(ctx, state, wisp) {
  const s = toScreen(state, wisp.x, wisp.y + Math.sin(wisp.phase) * 0.07);
  if (s.x < VIEW.x - 60 || s.y < VIEW.y - 60 || s.x > VIEW.x + VIEW.w + 60 || s.y > VIEW.y + VIEW.h + 60) return;
  const glow = ctx.createRadialGradient(s.x, s.y, 2, s.x, s.y, 52);
  glow.addColorStop(0, 'rgba(120,200,255,.5)');
  glow.addColorStop(1, 'rgba(120,200,255,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(s.x, s.y, 52, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(190,230,255,.92)';
  ctx.beginPath();
  ctx.arc(s.x, s.y - 6, 17, Math.PI, 0);
  ctx.quadraticCurveTo(s.x + 17, s.y + 16, s.x + 8, s.y + 10 + Math.sin(wisp.phase * 2) * 4);
  ctx.quadraticCurveTo(s.x, s.y + 20, s.x - 8, s.y + 10 - Math.sin(wisp.phase * 2) * 4);
  ctx.quadraticCurveTo(s.x - 17, s.y + 16, s.x - 17, s.y - 6);
  ctx.fill();
  ctx.fillStyle = '#0a2a3a';
  ctx.beginPath();
  ctx.arc(s.x - 6, s.y - 6, 3.2, 0, Math.PI * 2);
  ctx.arc(s.x + 6, s.y - 6, 3.2, 0, Math.PI * 2);
  ctx.fill();
}

function drawKeeper(ctx, state) {
  const p = state.player;
  const s = toScreen(state, p.x, p.y);
  const bob = p.moving ? Math.abs(Math.sin(state.clock * 11)) * 3.5 : Math.sin(state.clock * 2.2) * 1.2;
  const hurt = state.clock < state.hurtUntil && Math.floor(state.clock * 14) % 2 === 0;
  ctx.save();
  ctx.translate(s.x, s.y - bob);
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath(); ctx.ellipse(0, 24 + bob, 17, 6, 0, 0, Math.PI * 2); ctx.fill();
  // Cloak.
  ctx.fillStyle = hurt ? '#c94f4f' : '#7a3b2e';
  ctx.beginPath();
  ctx.moveTo(0, -26);
  ctx.quadraticCurveTo(19, -18, 16, 22);
  ctx.quadraticCurveTo(0, 28, -16, 22);
  ctx.quadraticCurveTo(-19, -18, 0, -26);
  ctx.fill();
  ctx.fillStyle = hurt ? '#e06a6a' : '#96503c';
  ctx.beginPath();
  ctx.moveTo(0, -26);
  ctx.quadraticCurveTo(13, -16, 11, 20);
  ctx.quadraticCurveTo(0, 24, -6, 20);
  ctx.quadraticCurveTo(-8, -14, 0, -26);
  ctx.fill();
  // Hood and face in lantern light.
  ctx.fillStyle = '#5c2b20';
  ctx.beginPath(); ctx.arc(0, -22, 14.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath(); ctx.arc(p.face * 2.5, -20, 9.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3a2418';
  ctx.beginPath();
  ctx.arc(p.face * 6, -21, 1.9, 0, Math.PI * 2);
  ctx.arc(p.face * 0.5, -21, 1.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a5a3a';
  ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(p.face * 3, -15.5, 3.4, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  // Scarf.
  ctx.fillStyle = '#ffb45e';
  roundRect(ctx, -11, -12, 22, 7, 3.5); ctx.fill();
  // The lantern, held out toward the facing side.
  const lx = p.face * 24; const ly = 6 + Math.sin(state.clock * 5) * 1.6;
  const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 54);
  glow.addColorStop(0, 'rgba(255,205,110,.8)');
  glow.addColorStop(1, 'rgba(255,205,110,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(lx, ly, 54, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#3a2a18';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(p.face * 10, -2); ctx.lineTo(lx, ly - 12); ctx.stroke();
  ctx.fillStyle = '#2c2118';
  roundRect(ctx, lx - 8, ly - 12, 16, 24, 4); ctx.fill();
  const flame = 0.8 + Math.sin(state.clock * 13) * 0.2;
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath(); ctx.ellipse(lx, ly, 4.6, 7.5 * flame, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff6dd';
  ctx.beginPath(); ctx.ellipse(lx, ly + 2, 2.2, 3.6 * flame, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    const s = toScreen(state, p.x, p.y);
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(s.x, s.y, p.size * TILE, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(ctx, state) {
  ctx.font = 'bold 22px Georgia, serif';
  ctx.textAlign = 'center';
  for (const f of state.floaters) {
    const s = toScreen(state, f.x, f.y);
    ctx.globalAlpha = Math.max(0, 1 - f.age / 1.4);
    ctx.strokeStyle = 'rgba(0,0,0,.7)';
    ctx.lineWidth = 4;
    ctx.strokeText(f.text, s.x, s.y);
    ctx.fillStyle = f.colour;
    ctx.fillText(f.text, s.x, s.y);
  }
  ctx.globalAlpha = 1;
}

/** Night closes in beyond the lantern; a flare pushes it right back. */
function drawDarkness(ctx, state) {
  const s = toScreen(state, state.player.x, state.player.y);
  const flaring = state.clock < state.flareUntil;
  const radius = (flaring ? 8.5 : 4.6 + Math.sin(state.clock * 7) * 0.12) * TILE;
  const shade = ctx.createRadialGradient(s.x, s.y, radius * 0.35, s.x, s.y, radius * 1.9);
  shade.addColorStop(0, 'rgba(3,16,22,0)');
  shade.addColorStop(0.55, 'rgba(3,16,22,.28)');
  shade.addColorStop(1, 'rgba(3,16,22,.78)');
  ctx.fillStyle = shade;
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  if (flaring) {
    ctx.fillStyle = `rgba(255,220,150,${0.16 * (state.flareUntil - state.clock) / 2.2})`;
    ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  }
  // Fireflies drifting in the dark, for depth.
  ctx.fillStyle = 'rgba(255,230,160,.8)';
  for (let i = 0; i < 26; i += 1) {
    const fx = VIEW.x + ((tileHash(i, 7) * VIEW.w + state.clock * (6 + i)) % VIEW.w);
    const fy = VIEW.y + tileHash(i, 13) * VIEW.h + Math.sin(state.clock * 1.4 + i * 2.1) * 14;
    ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(state.clock * 0.9 + i));
    ctx.beginPath(); ctx.arc(fx, fy, 2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- panel
function drawPanel(ctx, state) {
  const x = PANEL_X; const w = 340;
  roundRect(ctx, x, 26, w, 668, 16);
  const bg = ctx.createLinearGradient(x, 26, x, 694);
  bg.addColorStop(0, '#10333b');
  bg.addColorStop(1, '#0a262e');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,110,.5)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 25px Georgia, serif';
  ctx.fillText('EMBERLIGHT', x + 22, 62);
  ctx.fillStyle = INK;
  ctx.font = 'bold 25px Georgia, serif';
  ctx.fillText('LABYRINTH', x + 22, 92);
  ctx.fillStyle = DIM;
  ctx.font = '17px Georgia, serif';
  ctx.fillText(state.def.name, x + 22, 120);
  ctx.fillText(`Grove ${state.levelIndex + 1} of 5`, x + 222, 120);

  // The two counters the run is judged by, big enough to read shrunk.
  statBox(ctx, x + 22, 136, 140, 'TIME', formatTime(state.totalTime), INK);
  statBox(ctx, x + 178, 136, 140, 'STEPS', String(state.totalSteps), INK);
  statBox(ctx, x + 22, 218, 140, 'SCORE', String(state.score), MINT);
  const exit = cellCentre(state.maze.exit);
  const dist = Math.round(Math.hypot(exit.x - state.player.x, exit.y - state.player.y) / 2);
  const arrow = directionArrow(state, exit);
  statBox(ctx, x + 178, 218, 140, 'EXIT', `${arrow} ${dist}`, CORAL);

  // Oil: the clock you can see burning.
  ctx.fillStyle = DIM;
  ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText('LANTERN OIL', x + 22, 322);
  ctx.textAlign = 'right';
  ctx.fillStyle = state.oil < 25 ? CORAL : AMBER;
  ctx.fillText(`${Math.ceil(state.oil)}`, x + 318, 322);
  ctx.textAlign = 'left';
  roundRect(ctx, x + 22, 332, 296, 20, 10);
  ctx.fillStyle = '#071d23';
  ctx.fill();
  const share = Math.max(0, state.oil / state.oilMax);
  if (share > 0) {
    const oilGrad = ctx.createLinearGradient(x + 22, 0, x + 318, 0);
    oilGrad.addColorStop(0, '#ff7a45');
    oilGrad.addColorStop(1, '#ffd166');
    roundRect(ctx, x + 22, 332, Math.max(20, 296 * share), 20, 10);
    ctx.fillStyle = state.oil < 25 && Math.floor(state.clock * 3) % 2 ? CORAL : oilGrad;
    ctx.fill();
  }

  // Key, shards and tools on one readable row each.
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillStyle = state.hasKey ? '#ffd166' : '#5f7d72';
  ctx.fillText(state.hasKey ? '★  BRASS KEY — gate will open' : '★  No key yet', x + 22, 386);
  ctx.fillStyle = MINT;
  ctx.fillText(`◆ Ember shards  ${state.levelShards}`, x + 22, 416);
  ctx.fillStyle = INK;
  ctx.fillText(`✕ Chalk (C)  ${state.chalks}      ✦ Flare (F)  ${state.flares}`, x + 22, 446);

  ctx.fillStyle = DIM;
  ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText(`MAP — ${Math.round(exploredShare(state) * 100)}% charted`, x + 22, 480);
  drawMinimap(ctx, state, { x: x + 22, y: 490, w: 296, h: 154 });

  if (state.message && state.clock < state.messageUntil) {
    ctx.fillStyle = '#ffe9c4';
    ctx.font = 'italic 16.5px Georgia, serif';
    wrapText(ctx, state.message, x + 22, 666, 296, 19, 2);
  }
  if (isMuted()) {
    ctx.fillStyle = DIM;
    ctx.font = '15px Georgia, serif';
    ctx.fillText('muted (M)', x + 252, 62);
  }
}

function statBox(ctx, x, y, w, label, value, colour) {
  roundRect(ctx, x, y, w, 68, 12);
  ctx.fillStyle = 'rgba(4,20,25,.65)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(159,196,178,.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = DIM;
  ctx.font = 'bold 15px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 14, y + 24);
  ctx.fillStyle = colour;
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText(value, x + 14, y + 58);
}

function directionArrow(state, target) {
  const dx = target.x - state.player.x; const dy = target.y - state.player.y;
  const angle = Math.atan2(dy, dx);
  const arrows = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'];
  return arrows[Math.round(((angle + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8];
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(' ');
  let line = ''; let lines = 0;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines += 1;
      if (lines >= maxLines) return;
      line = word;
    } else line = trial;
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
}

// ---------------------------------------------------------------- cards
function card(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(3,14,18,.55)';
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  roundRect(ctx, x, y, w, h, 20);
  const bg = ctx.createLinearGradient(x, y, x, y + h);
  bg.addColorStop(0, '#123a42');
  bg.addColorStop(1, '#0a262e');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 2.5;
  ctx.stroke();
}

function drawButton(ctx, button) {
  roundRect(ctx, button.x, button.y, button.w, button.h, 16);
  const bg = ctx.createLinearGradient(button.x, button.y, button.x, button.y + button.h);
  bg.addColorStop(0, '#ffb45e');
  bg.addColorStop(1, '#ff7a45');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.fillStyle = '#3a1c05';
  ctx.font = 'bold 23px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(button.label, button.x + button.w / 2, button.y + button.h / 2 + 8);
}

function drawTitle(ctx, state) {
  card(ctx, 120, 92, 676, 540);
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 62px Georgia, serif';
  ctx.fillText('EMBERLIGHT', 458, 190);
  ctx.fillStyle = INK;
  ctx.fillText('LABYRINTH', 458, 256);
  ctx.fillStyle = DIM;
  ctx.font = 'italic 21px Georgia, serif';
  ctx.fillText('Five hedge groves. One lantern. Oil for every wrong turn.', 458, 298);
  ctx.textAlign = 'left';
  ctx.font = '21px Georgia, serif';
  const lines = [
    ['★', '#ffd166', 'Find the brass key, then reach the glowing EXIT GATE'],
    ['🗺', MINT, 'Your MAP fills in as the lantern lights new corridors'],
    ['◷', INK, 'TIME and STEPS are counted — oil burns with both'],
    ['✕', INK, 'Chalk your turns (C) · Flare the fog away (F) · Dash (Shift)'],
    ['☾', '#9fd8ff', 'Gloom-wisps drink your oil. Do not let the lantern die'],
  ];
  lines.forEach(([icon, colour, text], i) => {
    ctx.fillStyle = colour;
    ctx.font = '24px Georgia, serif';
    ctx.fillText(icon, 196, 344 + i * 38);
    ctx.fillStyle = INK;
    ctx.font = '20.5px Georgia, serif';
    ctx.fillText(text, 238, 344 + i * 38);
  });
  ctx.fillStyle = DIM;
  ctx.font = '18px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('WASD / arrows to walk · click a corridor to walk there', 458, 568 - 44);
  for (const button of buttons(state)) drawButton(ctx, button);
}

function drawClear(ctx, state, victory) {
  const clear = state.lastClear;
  card(ctx, 170, victory ? 96 : 120, 576, victory ? 556 : 510);
  ctx.textAlign = 'center';
  ctx.fillStyle = victory ? '#ffd166' : MINT;
  ctx.font = 'bold 46px Georgia, serif';
  ctx.fillText(victory ? '✦ THE EMBER IS HOME ✦' : 'GROVE CLEARED!', 458, victory ? 172 : 196);
  ctx.fillStyle = DIM;
  ctx.font = 'italic 20px Georgia, serif';
  ctx.fillText(victory ? 'All five groves crossed, lantern still burning.' : clear.level, 458, victory ? 208 : 232);
  const rows = [
    ['Time', formatTime(clear.time), `+${clear.timeBonus}`],
    ['Steps', `${clear.steps}  (par ${clear.par})`, `+${clear.stepBonus}`],
    ['Oil left', `${clear.oilLeft}`, `+${clear.oilBonus}`],
    ['Ember shards', `${clear.shards}`, ''],
    ['Map charted', `${clear.mapped}%`, ''],
  ];
  if (victory) {
    rows.push(['Whole run', `${formatTime(state.totalTime)} · ${state.totalSteps} steps`, '']);
    if (state.best) rows.push(['Best score', `${state.best.score}`, '']);
  }
  ctx.font = '22px Georgia, serif';
  rows.forEach(([label, value, bonus], i) => {
    const y = (victory ? 262 : 286) + i * 42;
    ctx.textAlign = 'left';
    ctx.fillStyle = DIM;
    ctx.fillText(label, 260, y);
    ctx.fillStyle = INK;
    ctx.fillText(value, 430, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = MINT;
    ctx.fillText(bonus, 660, y);
  });
  const scoreY = (victory ? 262 : 286) + rows.length * 42 + 16;
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText(`SCORE  ${state.score}`, 458, scoreY);
  for (const button of buttons(state)) drawButton(ctx, button);
}

function drawOver(ctx, state) {
  card(ctx, 200, 190, 516, 380);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#9fd8ff';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText('THE LANTERN DIED', 458, 278);
  ctx.fillStyle = INK;
  ctx.font = '21px Georgia, serif';
  wrapText(ctx, 'The oil ran out in the dark. Your map, your key and your score survive — relight and walk the route you charted.', 270, 330, 376, 30, 4);
  ctx.fillStyle = DIM;
  ctx.font = '20px Georgia, serif';
  ctx.fillText(`Time ${formatTime(state.totalTime)}   ·   Steps ${state.totalSteps}   ·   Score ${state.score}`, 458, 452);
  for (const button of buttons(state)) drawButton(ctx, button);
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(3,14,18,.6)';
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  ctx.fillStyle = INK;
  ctx.font = 'bold 52px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', VIEW.x + VIEW.w / 2, 360);
  ctx.font = '21px Georgia, serif';
  ctx.fillStyle = DIM;
  ctx.fillText('Press P to keep walking', VIEW.x + VIEW.w / 2, 400);
}
