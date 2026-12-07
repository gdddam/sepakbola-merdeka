// Keyboard + mouse input, in the canvas's own 1280x800 coordinates.
// The game reads edges once a frame (takeActions / takeClicks / takeEdges),
// so a press is never seen twice and never lost between frames.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SWITCH = 4;
export const ACTION_TACKLE = 8;

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const released = new Set();
  const mouse = { x: 640, y: 400, pitchX: 0, pitchY: 0, inside: false };
  let actions = 0;
  const clicks = []; // {x, y, button} in canvas coordinates, consumed per frame
  let totalClicks = 0;

  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 800,
    };
  }

  // Pitch coordinates of the mouse, for aiming a shot at the goal mouth.
  function updateMouse(event) {
    const p = toCanvas(event);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.pitchX = p.x - 115 - 525;
    mouse.pitchY = p.y - 60 - 340;
    mouse.inside = true;
  }

  function onKeyDown(event) {
    if (event.repeat) return;
    const code = event.code;
    keys.add(code);
    pressed.add(code);
    if (code === 'Space' || code.startsWith('Arrow')) event.preventDefault();
    if (code === 'Enter' || code === 'Space') actions |= ACTION_CONFIRM;
    if (code === 'KeyP' || code === 'Escape') actions |= ACTION_PAUSE;
    if (code === 'Tab') {
      actions |= ACTION_SWITCH;
      event.preventDefault();
    }
    if (code === 'KeyE') actions |= ACTION_TACKLE;
  }

  function onKeyUp(event) {
    keys.delete(event.code);
    released.add(event.code);
  }

  function onMouseMove(event) {
    updateMouse(event);
  }

  function onMouseDown(event) {
    updateMouse(event);
    totalClicks += 1;
    if (event.button === 2) {
      clicks.push({ x: mouse.x, y: mouse.y, button: 2 });
      return;
    }
    if (event.button === 0) clicks.push({ x: mouse.x, y: mouse.y, button: 0 });
  }

  function onContextMenu(event) {
    event.preventDefault();
  }

  function onBlur() {
    keys.clear();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('contextmenu', onContextMenu);

  return {
    keys,
    mouse,
    get totalClicks() {
      return totalClicks;
    },
    // Held movement direction, normalized, from WASD or the arrow keys.
    direction() {
      let x = 0;
      let y = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
      if (x !== 0 && y !== 0) {
        x *= Math.SQRT1_2;
        y *= Math.SQRT1_2;
      }
      return { x, y };
    },
    sprint() {
      return keys.has('ShiftLeft') || keys.has('ShiftRight');
    },
    chargingShoot() {
      return keys.has('Space');
    },
    takeActions() {
      const out = actions;
      actions = 0;
      return out;
    },
    takeClicks() {
      return clicks.splice(0, clicks.length);
    },
    // Edges since the last call: {pressed:Set, released:Set}.
    takeEdges() {
      const out = { pressed: new Set(pressed), released: new Set(released) };
      pressed.clear();
      released.clear();
      return out;
    },
  };
}
