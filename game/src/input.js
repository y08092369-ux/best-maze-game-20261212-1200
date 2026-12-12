// Keyboard and mouse, gathered into one small object the game loop reads.
// Movement keys are held state; one-shot actions (chalk, flare, pause…)
// queue up so a tap between frames is never lost.
export function createInput(canvas, onPointer) {
  const held = new Set();
  const queued = [];
  const MOVE_KEYS = {
    ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  };
  const ACTION_KEYS = {
    KeyC: 'chalk', Space: 'chalk', KeyF: 'flare', KeyP: 'pause',
    KeyM: 'mute', KeyR: 'restart', Enter: 'confirm', Escape: 'pause',
  };
  window.addEventListener('keydown', (event) => {
    if (MOVE_KEYS[event.code]) { held.add(MOVE_KEYS[event.code]); event.preventDefault(); }
    else if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') held.add('dash');
    else if (ACTION_KEYS[event.code] && !event.repeat) {
      queued.push(ACTION_KEYS[event.code]);
      if (event.code === 'Space') event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    if (MOVE_KEYS[event.code]) held.delete(MOVE_KEYS[event.code]);
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') held.delete('dash');
  });
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (canvas.width / rect.width);
    const y = (event.clientY - rect.top) * (canvas.height / rect.height);
    onPointer(x, y, event.button);
  });
  return {
    /** Current movement wish: dx/dy in -1..1 plus whether dash is held. */
    wish() {
      return {
        dx: (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0),
        dy: (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0),
        dash: held.has('dash'),
      };
    },
    /** Drain the one-shot actions pressed since the last frame. */
    takeActions() {
      return queued.splice(0, queued.length);
    },
  };
}
