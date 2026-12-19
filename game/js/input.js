'use strict';
/* input.js — keyboard + mouse flight controls.
   Arrows pitch/roll, Shift/Ctrl or W/S throttle, A/D rudder, F flaps,
   G gear, Space boost, C camera, P pause, M mute, H help, Enter takeoff.
   Mouse: hold and drag (or just move with button down) to steer;
   wheel trims throttle. Discrete presses are queued as actions. */
window.AR = window.AR || {};

AR.Input = {
  keys: {},
  actions: [],
  mouse: { down: false, x: 0, y: 0, dx: 0, dy: 0, wheel: 0 },
  attached: false,

  attach: function (canvas) {
    if (this.attached) return;
    this.attached = true;
    const self = this;
    window.addEventListener('keydown', function (ev) {
      const k = ev.key;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].indexOf(k) >= 0) ev.preventDefault();
      if (!ev.repeat) {
        const lower = k.toLowerCase();
        if (lower === 'f') self.actions.push('flaps');
        else if (lower === 'g') self.actions.push('gear');
        else if (lower === 'c') self.actions.push('camera');
        else if (lower === 'p' || k === 'Escape') self.actions.push('pause');
        else if (lower === 'm') self.actions.push('mute');
        else if (lower === 'h') self.actions.push('help');
        else if (k === 'Enter') self.actions.push('confirm');
        else if (lower === 'r') self.actions.push('restart');
      }
      self.keys[k] = true;
      self.keys[k.toLowerCase()] = true;
    });
    window.addEventListener('keyup', function (ev) {
      self.keys[ev.key] = false;
      self.keys[ev.key.toLowerCase()] = false;
    });
    window.addEventListener('blur', function () { self.keys = {}; self.mouse.down = false; });

    canvas.addEventListener('pointerdown', function (ev) {
      self.mouse.down = true;
      self.mouse.x = ev.clientX; self.mouse.y = ev.clientY;
      self.mouse.dx = 0; self.mouse.dy = 0;
      canvas.setPointerCapture(ev.pointerId);
    });
    canvas.addEventListener('pointermove', function (ev) {
      if (!self.mouse.down) return;
      self.mouse.dx = AR.clamp((ev.clientX - self.mouse.x) / 190, -1, 1);
      self.mouse.dy = AR.clamp((ev.clientY - self.mouse.y) / 170, -1, 1);
    });
    const release = function () { self.mouse.down = false; self.mouse.dx = 0; self.mouse.dy = 0; };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('wheel', function (ev) {
      ev.preventDefault();
      self.mouse.wheel += ev.deltaY < 0 ? 0.09 : -0.09;
    }, { passive: false });
    // touch: left half = roll, right half vertical = pitch (simple, forgiving)
    canvas.addEventListener('touchmove', function (ev) {
      if (ev.touches.length === 1) {
        const t = ev.touches[0];
        self.mouse.down = true;
        self.mouse.dx = AR.clamp((t.clientX / window.innerWidth - 0.5) * 2.2, -1, 1);
        self.mouse.dy = AR.clamp((t.clientY / window.innerHeight - 0.5) * 2.2, -1, 1);
      }
    }, { passive: true });
    canvas.addEventListener('touchend', release);
  },

  drainActions: function () {
    const out = this.actions;
    this.actions = [];
    return out;
  },

  /* Continuous flight input for this frame. */
  sample: function () {
    const k = this.keys;
    let pitch = 0, roll = 0, rudder = 0, throttleDelta = 0;
    if (k['ArrowUp']) pitch += 1;        // pull back = climb
    if (k['ArrowDown']) pitch -= 1;
    if (k['ArrowRight']) roll += 1;
    if (k['ArrowLeft']) roll -= 1;
    if (k['a']) rudder -= 1;
    if (k['d']) rudder += 1;
    if (k['Shift'] || k['w']) throttleDelta += 1;
    if (k['Control'] || k['s']) throttleDelta -= 1;
    if (this.mouse.down) {
      roll += this.mouse.dx;
      pitch += -this.mouse.dy;           // drag up = climb
    }
    if (this.mouse.wheel) {
      throttleDelta += this.mouse.wheel * 6;
      this.mouse.wheel = 0;
    }
    return {
      pitch: AR.clamp(pitch, -1, 1),
      roll: AR.clamp(roll, -1, 1),
      rudder: AR.clamp(rudder, -1, 1),
      throttleDelta: AR.clamp(throttleDelta, -1.4, 1.4),
      boostHeld: !!k[' '],
    };
  },
};
