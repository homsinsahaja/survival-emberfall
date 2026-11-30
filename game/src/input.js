// Emberfall Vale — keyboard and mouse input. Each frame the game reads one
// plain object from here: a move vector, edge-triggered actions (gather, eat,
// shout, place) and the selected build. Edge triggers fire once per press,
// so holding E does not machine-gun the gather action.
import { KEYS } from './config.js';

function matches(list, code) {
  return list.includes(code);
}

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.held = new Set();
    this.pressed = new Set();
    this.mouse = { x: 0, y: 0, clicked: false, worldX: 0, worldY: 0 };
    this.anyKey = false;
    this.onFirstGesture = null;

    window.addEventListener('keydown', (event) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
      if (!event.repeat) {
        this.pressed.add(event.code);
        this.anyKey = true;
      }
      this.held.add(event.code);
      if (this.onFirstGesture) this.onFirstGesture();
    });
    window.addEventListener('keyup', (event) => {
      this.held.delete(event.code);
    });
    canvas.addEventListener('pointerdown', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = event.clientX - rect.left;
      this.mouse.y = event.clientY - rect.top;
      this.mouse.clicked = true;
      if (this.onFirstGesture) this.onFirstGesture();
    });
    canvas.addEventListener('pointermove', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = event.clientX - rect.left;
      this.mouse.y = event.clientY - rect.top;
    });
    window.addEventListener('blur', () => {
      this.held.clear();
    });
  }

  /** Read this frame's controls. `camera` converts screen pixels to world pixels. */
  frame(camera) {
    const held = (list) => list.some((code) => this.held.has(code));
    const pressed = (list) => list.some((code) => this.pressed.has(code));
    const move = {
      x: (held(KEYS.right) ? 1 : 0) - (held(KEYS.left) ? 1 : 0),
      y: (held(KEYS.down) ? 1 : 0) - (held(KEYS.up) ? 1 : 0),
    };
    const result = {
      move,
      gather: pressed(KEYS.gather),
      eat: pressed(KEYS.eat),
      // Shout lives on F, kept out of KEYS so the config stays about the core verbs.
      shout: this.pressed.has('KeyF'),
      start: pressed(KEYS.start),
      restart: pressed(KEYS.restart),
      mute: pressed(KEYS.mute),
      cancel: pressed(KEYS.cancel),
      place: pressed(KEYS.place),
      clicked: this.mouse.clicked,
      mouse: { x: this.mouse.x, y: this.mouse.y },
      mouseWorld: {
        x: this.mouse.x + camera.x,
        y: this.mouse.y + camera.y,
      },
      selectBuild: undefined,
    };
    // Shout lives on F, handled above.
    if (pressed(KEYS.buildCampfire)) result.selectBuild = 'campfire';
    if (pressed(KEYS.buildWall)) result.selectBuild = 'wall';
    this.pressed.clear();
    this.mouse.clicked = false;
    return result;
  }
}
