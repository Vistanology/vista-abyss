class InputManager {
  constructor(game) {
    this.game = game;
    this.keys = new Set();
    this.edges = new Set();
    this.held = { interact: false, turbo: false };
    this.joy = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0 };
    this.isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    this.bindKeyboard();
    this.bindTouch();
    if (this.isTouch) document.body.classList.add('touch');
  }

  bindKeyboard() {
    const gameKeys = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyQ', 'KeyF', 'KeyI', 'ShiftLeft', 'ShiftRight', 'Escape', 'Enter']);
    window.addEventListener('keydown', (e) => {
      this.game.audio.unlock();
      if (gameKeys.has(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      const map = { KeyE: 'interact', Space: 'interact', KeyQ: 'sonar', KeyF: 'lights', KeyI: 'inventory', Tab: 'inventory', Escape: 'pause', Enter: 'confirm' };
      if (map[e.code]) this.edges.add(map[e.code]);
      if (e.code === 'KeyE' || e.code === 'Space') this.held.interact = true;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.held.turbo = true;
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'KeyE' || e.code === 'Space') this.held.interact = false;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.held.turbo = false;
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.held.interact = false;
      this.held.turbo = false;
      this.resetJoy();
    });
  }

  bindTouch() {
    const zone = document.getElementById('joy-zone');
    const base = document.getElementById('joy-base');
    const knob = document.getElementById('joy-knob');
    this.joyBase = base;
    this.joyKnob = knob;

    zone.addEventListener('pointerdown', (e) => {
      this.game.audio.unlock();
      if (this.joy.active) return;
      e.preventDefault();
      this.joy.active = true;
      this.joy.id = e.pointerId;
      const r = zone.getBoundingClientRect();
      this.joy.ox = clamp(e.clientX, r.left + 60, r.right - 60);
      this.joy.oy = clamp(e.clientY, r.top + 60, r.bottom - 60);
      base.style.left = `${this.joy.ox}px`;
      base.style.top = `${this.joy.oy}px`;
      base.classList.add('on');
      zone.setPointerCapture(e.pointerId);
      this.updateJoy(e.clientX, e.clientY);
    });
    zone.addEventListener('pointermove', (e) => {
      if (!this.joy.active || e.pointerId !== this.joy.id) return;
      e.preventDefault();
      this.updateJoy(e.clientX, e.clientY);
    });
    const end = (e) => {
      if (e.pointerId !== this.joy.id) return;
      this.resetJoy();
    };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);

    document.querySelectorAll('.tbtn').forEach((btn) => {
      const action = btn.dataset.action;
      btn.addEventListener('pointerdown', (e) => {
        this.game.audio.unlock();
        e.preventDefault();
        btn.setPointerCapture(e.pointerId);
        btn.classList.add('pressed');
        if (action === 'interact' || action === 'turbo') this.held[action] = true;
        if (action !== 'turbo') this.edges.add(action);
      });
      const release = (e) => {
        btn.classList.remove('pressed');
        if (action === 'interact' || action === 'turbo') this.held[action] = false;
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
    });

    document.addEventListener('touchmove', (e) => {
      if (e.target.closest('.screen, .panel, .tab-body')) return;
      e.preventDefault();
    }, { passive: false });
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault());
  }

  updateJoy(px, py) {
    const max = 52;
    let dx = px - this.joy.ox, dy = py - this.joy.oy;
    const len = Math.hypot(dx, dy);
    if (len > max) { dx = (dx / len) * max; dy = (dy / len) * max; }
    this.joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    const dead = 0.18;
    const nx = dx / max, ny = dy / max;
    const mag = Math.hypot(nx, ny);
    if (mag < dead) { this.joy.x = 0; this.joy.y = 0; return; }
    const scaled = Math.min(1, (mag - dead) / (1 - dead));
    this.joy.x = (nx / mag) * scaled;
    this.joy.y = (ny / mag) * scaled;
  }

  resetJoy() {
    this.joy.active = false;
    this.joy.id = null;
    this.joy.x = 0;
    this.joy.y = 0;
    this.joyBase.classList.remove('on');
    this.joyKnob.style.transform = 'translate(-50%, -50%)';
  }

  axis() {
    let x = 0, y = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;
    if (x || y) {
      const len = Math.hypot(x, y);
      return { x: x / len, y: y / len };
    }
    return { x: this.joy.x, y: this.joy.y };
  }

  consume(action) {
    if (this.edges.has(action)) { this.edges.delete(action); return true; }
    return false;
  }

  endFrame() { this.edges.clear(); }
}