// FARLANES III — keyboard and mouse, read by the loop every frame. Presses are queued as
// actions (taken once, then gone); holds are read live (thrust, brake, mine, cannon).
// The left mouse button mines, the right button fires the cannon, Shift is the afterburner.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MAP = 4;
export const ACTION_CODEX = 8;
export const ACTION_HELP = 16;
export const ACTION_TAB = 32;
export const ACTION_ACCEPT = 64;
export const ACTION_SELL = 128;
export const ACTION_REFUEL = 256;
export const ACTION_REPAIR = 512;
export const ACTION_UNDOCK = 1024;
export const ACTION_INTERACT_PRESS = 2048;
export const ACTION_BURST = 4096;
export const ACTION_JUMP = 8192;
export const ACTION_BUYSHIP = 16384;

const KEY_ACTIONS = {
  Space: ACTION_CONFIRM,
  Enter: ACTION_ACCEPT,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  KeyM: ACTION_MAP,
  KeyC: ACTION_CODEX,
  KeyH: ACTION_HELP,
  Tab: ACTION_TAB,
  KeyS: ACTION_SELL,
  KeyF: ACTION_REFUEL,
  KeyR: ACTION_REPAIR,
  KeyU: ACTION_UNDOCK,
  KeyE: ACTION_INTERACT_PRESS,
  KeyQ: ACTION_BURST,
  KeyJ: ACTION_JUMP,
  KeyB: ACTION_BUYSHIP,
};

export function createInput(canvas) {
  const down = new Set();
  let queued = 0;
  let digit = 0;
  let selectUp = 0;
  let selectDown = 0;
  const clicks = [];
  const mouse = { x: 0, y: 0, left: false, right: false };

  function onKeyDown(event) {
    const code = event.code;
    if (code === 'Space' || code === 'Tab' || code.startsWith('Arrow')) event.preventDefault();
    if (event.repeat) return;
    down.add(code);
    const action = KEY_ACTIONS[code];
    if (action) queued |= action;
    if (code === 'Enter') queued |= ACTION_CONFIRM;
    if (code.startsWith('Digit')) {
      const n = Number(code.slice(5));
      digit = n === 0 ? 10 : n;
    }
    if (code === 'ArrowUp') selectUp += 1;
    if (code === 'ArrowDown') selectDown += 1;
  }
  function onKeyUp(event) {
    down.delete(event.code);
  }
  function canvasPos(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }
  function onMouseDown(event) {
    const p = canvasPos(event);
    mouse.x = p.x;
    mouse.y = p.y;
    if (event.button === 0) mouse.left = true;
    if (event.button === 2) mouse.right = true;
    clicks.push({ x: p.x, y: p.y, button: event.button });
  }
  function onMouseUp(event) {
    if (event.button === 0) mouse.left = false;
    if (event.button === 2) mouse.right = false;
  }
  function onMouseMove(event) {
    const p = canvasPos(event);
    mouse.x = p.x;
    mouse.y = p.y;
  }
  function onContextMenu(event) {
    event.preventDefault();
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('contextmenu', onContextMenu);

  return {
    /** Press-actions since the last call, as a bitmask; taking them clears the queue. */
    takeActions() {
      const out = queued;
      queued = 0;
      return out;
    },
    /** A digit key (1-9, 0 = 10) pressed since the last call, or 0. */
    takeDigit() {
      const out = digit;
      digit = 0;
      return out;
    },
    /** Arrow-key selection presses since the last call. */
    takeSelect() {
      const out = { up: selectUp, down: selectDown };
      selectUp = 0;
      selectDown = 0;
      return out;
    },
    /** Mouse clicks since the last call, in canvas pixels; taking them clears the queue. */
    takeClicks() {
      return clicks.splice(0, clicks.length);
    },
    /** The mouse position in canvas pixels (the aim point). */
    aim() {
      return { x: mouse.x, y: mouse.y };
    },
    /** Turn: -1 left, 0 none, +1 right (A/D or the arrow keys). */
    direction() {
      const left = down.has('KeyA') || down.has('ArrowLeft');
      const right = down.has('KeyD') || down.has('ArrowRight');
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    /** W or Up held: thrust. */
    thrusting() {
      return down.has('KeyW') || down.has('ArrowUp');
    },
    /** S or Down held: brake. */
    braking() {
      return down.has('KeyS') || down.has('ArrowDown');
    },
    /** Shift held: afterburner. */
    afterburner() {
      return down.has('ShiftLeft') || down.has('ShiftRight');
    },
    /** E held: scan, dock, search, tow. */
    interacting() {
      return down.has('KeyE');
    },
    /** Left mouse button held: the mining laser. */
    mining() {
      return mouse.left;
    },
    /** Right mouse button held: the pulse cannon. */
    cannon() {
      return mouse.right;
    },
  };
}
