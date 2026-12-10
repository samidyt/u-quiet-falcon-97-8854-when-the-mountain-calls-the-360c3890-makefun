// Keyboard input for a turn-based game: each press is one turn, so presses are
// queued and taken one at a time by the loop — a press between two frames is
// never lost and never counted twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;

const MOVES = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
  KeyY: [-1, -1], KeyU: [1, -1], KeyB: [-1, 1], KeyN: [1, 1],
};
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);
const WAIT = new Set(['KeyZ', 'Period']);
const USE_RATION = new Set(['KeyQ']);
const USE_SALVE = new Set(['KeyE']);
const STANCES = { Digit1: 'bold', Digit2: 'guard', Digit3: 'normal' };
const SEED_DOWN = new Set(['BracketLeft']);
const SEED_UP = new Set(['BracketRight']);

export function createInput() {
  let queue = [];
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (MOVES[event.code]) {
      if (!event.repeat) queue.push({ type: 'move', dx: MOVES[event.code][0], dy: MOVES[event.code][1] });
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else if (WAIT.has(event.code)) {
      if (!event.repeat) queue.push({ type: 'wait' });
    } else if (USE_RATION.has(event.code)) {
      if (!event.repeat) queue.push({ type: 'use', kind: 'ration' });
    } else if (USE_SALVE.has(event.code)) {
      if (!event.repeat) queue.push({ type: 'use', kind: 'salve' });
    } else if (STANCES[event.code]) {
      if (!event.repeat) queue.push({ type: 'stance', stance: STANCES[event.code] });
    } else if (SEED_DOWN.has(event.code)) {
      if (!event.repeat) queue.push({ type: 'seed', delta: -1 });
    } else if (SEED_UP.has(event.code)) {
      if (!event.repeat) queue.push({ type: 'seed', delta: 1 });
    } else {
      return;
    }
    event.preventDefault();
  });

  return {
    /** The next queued turn action, or null. */
    takeTurn() {
      return queue.length > 0 ? queue.shift() : null;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
