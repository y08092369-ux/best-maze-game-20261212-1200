// The map that fills as you go. Only tiles the lantern has actually lit
// are inked in — hedge in deep green, walked stone in warm parchment —
// while the exit gate is always marked, so the way out is never a secret
// even when the route to it still is.
export function drawMinimap(ctx, state, box) {
  const { maze, explored } = state;
  const cell = Math.min(box.w / maze.tw, box.h / maze.th);
  const ox = box.x + (box.w - cell * maze.tw) / 2;
  const oy = box.y + (box.h - cell * maze.th) / 2;
  ctx.save();
  roundRect(ctx, box.x - 6, box.y - 6, box.w + 12, box.h + 12, 12);
  ctx.fillStyle = '#0d2b31';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,110,.45)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Unvisited paper: a faint grid so the unexplored share reads at a glance.
  ctx.fillStyle = '#12333a';
  ctx.fillRect(ox, oy, cell * maze.tw, cell * maze.th);
  for (const idx of explored) {
    const tx = idx % maze.tw; const ty = (idx / maze.tw) | 0;
    ctx.fillStyle = maze.tiles[idx] === 1 ? '#1e5c46' : '#e8cf9e';
    ctx.fillRect(ox + tx * cell, oy + ty * cell, Math.ceil(cell), Math.ceil(cell));
  }
  // Chalk marks the keeper left behind.
  ctx.fillStyle = '#ffffff';
  for (const mark of state.chalkMarks) {
    ctx.beginPath();
    ctx.arc(ox + mark.x * cell, oy + mark.y * cell, Math.max(2, cell * 0.32), 0, Math.PI * 2);
    ctx.fill();
  }
  // The brass key glints on the map until it is carried.
  const key = state.pickups.find((item) => item.kind === 'key');
  if (key && !key.taken) {
    marker(ctx, ox + key.x * cell, oy + key.y * cell, '#ffd166', 'KEY', cell);
  }
  // The way out, always marked.
  const ex = ox + (state.maze.exit.x * 2 + 1.5) * cell;
  const ey = oy + (state.maze.exit.y * 2 + 1.5) * cell;
  const pulse = 1 + Math.sin(state.clock * 4) * 0.18;
  ctx.save();
  ctx.translate(ex, ey);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#ff6b4a';
  ctx.beginPath();
  ctx.moveTo(0, -9); ctx.lineTo(7, 5); ctx.lineTo(-7, 5); ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#fff3d6';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb59d';
  ctx.fillText('EXIT', ex, ey - 13);
  // The keeper: a bright dot with a lantern halo.
  const px = ox + state.player.x * cell;
  const py = oy + state.player.y * cell;
  const halo = ctx.createRadialGradient(px, py, 0, px, py, cell * 3.2);
  halo.addColorStop(0, 'rgba(255,196,96,.75)');
  halo.addColorStop(1, 'rgba(255,196,96,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(px, py, cell * 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff7e0';
  ctx.beginPath(); ctx.arc(px, py, Math.max(3, cell * 0.55), 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#b3541e';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function marker(ctx, x, y, colour, label, cell) {
  ctx.save();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(3.5, cell * 0.6), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#5c3a08';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.font = 'bold 11px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = colour;
  ctx.fillText(label, x, y - 8);
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
