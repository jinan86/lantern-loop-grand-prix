// input.js — keyboard and mouse, folded into one small state the race
// reads each step. WASD or arrows drive, Shift or Space drifts, E or a
// click fires the item, and holding the mouse button steers toward the
// pointer for players who would rather point than tap.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();
    this.mouse = { x: 0, y: 0, down: false, clicked: false };
    this.canvas = canvas;

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!this.keys.has(k)) this.pressed.add(k);
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('pointermove', (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
    });
    canvas.addEventListener('pointerdown', (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      this.mouse.down = true;
      this.mouse.clicked = true;
    });
    window.addEventListener('pointerup', () => { this.mouse.down = false; });
  }

  down(...names) {
    return names.some((n) => this.keys.has(n));
  }

  wasPressed(...names) {
    return names.some((n) => this.pressed.has(n));
  }

  // Driving input for one step. `kartScreen` is where the player's kart
  // sits on screen, so mouse steering can aim relative to it.
  drive(kartScreen) {
    let steer = 0;
    if (this.down('a', 'arrowleft')) steer -= 1;
    if (this.down('d', 'arrowright')) steer += 1;
    if (steer === 0 && this.mouse.down && kartScreen) {
      const dx = this.mouse.x - kartScreen.x;
      if (Math.abs(dx) > 26) steer = Math.max(-1, Math.min(1, dx / 190));
    }
    return {
      throttle: this.down('w', 'arrowup') || (this.mouse.down && kartScreen && this.mouse.y < kartScreen.y - 40),
      brake: this.down('s', 'arrowdown'),
      steer,
      drift: this.down('shift', ' '),
      useItem: this.wasPressed('e', 'enter') || this.mouse.clicked,
    };
  }

  endFrame() {
    this.pressed.clear();
    this.mouse.clicked = false;
  }
}
