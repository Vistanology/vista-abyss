class CameraSystem {
  constructor() {
    this.x = 0;
    this.y = 300;
    this.shake = 0;
    this.ox = 0;
    this.oy = 0;
  }

  follow(p, dt, vw, vh) {
    const tx = p.x + p.vx * 0.22;
    const ty = p.y + p.vy * 0.22;
    const k = 1 - Math.exp(-5 * dt);
    this.x = lerp(this.x, tx, k);
    this.y = lerp(this.y, ty, k);
    this.x = clamp(this.x, -CFG.WORLD_HALF_W, CFG.WORLD_HALF_W);
    this.y = clamp(this.y, 40, CFG.WORLD_DEPTH - 40);
    this.updateShake(dt);
  }

  drift(t, vw, vh) {
    this.x = Math.sin(t * 0.05) * 420;
    this.y = 380 + Math.sin(t * 0.033) * 160;
    this.updateShake(1 / 60);
  }

  addShake(v) { this.shake = Math.min(18, this.shake + v); }

  updateShake(dt) {
    this.shake = Math.max(0, this.shake - dt * 26);
    this.ox = (Math.random() - 0.5) * this.shake;
    this.oy = (Math.random() - 0.5) * this.shake;
  }

  get sx() { return this.x + this.ox; }
  get sy() { return this.y + this.oy; }
}

class PhysicsSystem {
  constructor(game) {
    this.game = game;
    this.player = null;
  }

  createPlayer(x, y) {
    this.player = {
      x, y, vx: 0, vy: 0,
      tilt: 0, face: 0,
      energy: 100, o2: 100, hull: 100,
      lightsOn: false, turboOn: false, throttle: 0,
      sonarCd: 0, pulse: null,
      collectTarget: null, collectProgress: 0,
      invuln: 0, armAnim: 0,
    };
    return this.player;
  }

  update(dt) {
    const g = this.game, p = this.player, s = g.stats;
    const input = g.input;
    const axis = input.axis();
    const wantsTurbo = input.held.turbo && p.energy > 1;
    p.turboOn = wantsTurbo && (axis.x !== 0 || axis.y !== 0);

    const power = p.energy > 0 ? 1 : 0.3;
    const accel = s.accel * power * (p.turboOn ? 1.75 : 1);
    p.vx += axis.x * accel * dt;
    p.vy += axis.y * accel * dt;

    const drag = Math.exp(-1.7 * dt);
    p.vx *= drag;
    p.vy *= drag;
    const maxV = s.maxSpeed * (p.turboOn ? 1.75 : 1) * power;
    const v = Math.hypot(p.vx, p.vy);
    if (v > maxV) { p.vx = (p.vx / v) * maxV; p.vy = (p.vy / v) * maxV; }

    const prevX = p.x, prevY = p.y;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    g.counters.moved += Math.hypot(p.x - prevX, p.y - prevY);

    this.collide(p);

    p.x = clamp(p.x, -CFG.WORLD_HALF_W + 30, CFG.WORLD_HALF_W - 30);
    p.y = clamp(p.y, 30, CFG.WORLD_DEPTH - 60);

    const tiltTarget = clamp(p.vx * 0.0016, -0.38, 0.38);
    p.tilt = lerp(p.tilt, tiltTarget, 1 - Math.exp(-8 * dt));
    if (v > 30) p.face = angleLerp(p.face, Math.atan2(p.vy, p.vx), 1 - Math.exp(-6 * dt));

    p.throttle = clamp(v / s.maxSpeed, 0, 1.6);
    g.audio.setThrottle(g.state === 'playing' ? p.throttle : 0);

    const thrustDrain = (axis.x || axis.y ? 0.55 * p.throttle : 0.03) + (p.turboOn ? 2.2 : 0) + (p.lightsOn ? 0.4 : 0);
    p.energy = clamp(p.energy - thrustDrain * dt, 0, s.maxEnergy);
    if (p.energy <= 0 && p.lightsOn) { p.lightsOn = false; g.ui.notify('Energia esgotada — faróis desligados.', 'warning'); }

    p.o2 = clamp(p.o2 - s.o2Drain * dt, 0, s.maxO2);

    const depthM = p.y / CFG.METER;
    g.counters.maxDepth = Math.max(g.counters.maxDepth, depthM);
    g.pressureOver = depthM > s.pressureRating;
    if (g.pressureOver) {
      const dmg = ((depthM - s.pressureRating) / 100) * 2.2 * s.pressureDmgMult * dt;
      this.damage(dmg, null, true);
      g.audio.alarm();
    }

    if (p.sonarCd > 0) p.sonarCd = Math.max(0, p.sonarCd - dt);
    if (p.pulse) {
      p.pulse.r += 1000 * dt;
      if (p.pulse.r > p.pulse.max) p.pulse = null;
    }
    if (p.invuln > 0) p.invuln -= dt;
    p.armAnim = Math.max(0, p.armAnim - dt * 2);

    this.updateCollect(dt);

    if (p.hull <= 0) g.onDeath('hull');
    else if (p.o2 <= 0) g.onDeath('o2');

    if (v > 60 && Math.random() < dt * 6) {
      g.particles.bubble(p.x - Math.cos(p.face) * 26, p.y - Math.sin(p.face) * 26, 1);
    }
    if (p.throttle > 0.25) {
      g.particles.thruster(p.x - Math.cos(p.face) * 28, p.y - Math.sin(p.face) * 28, p.face, p.turboOn);
    }
  }

  collide(p) {
    const g = this.game, r = CFG.SUB_RADIUS, T = CFG.TILE;
    const x0 = Math.floor((p.x - r) / T), x1 = Math.floor((p.x + r) / T);
    const y0 = Math.floor((p.y - r) / T), y1 = Math.floor((p.y + r) / T);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (!g.chunks.isSolid(tx * T + 1, ty * T + 1)) continue;
        const rx = tx * T, ry = ty * T;
        const cx = clamp(p.x, rx, rx + T), cy = clamp(p.y, ry, ry + T);
        let dx = p.x - cx, dy = p.y - cy;
        let d = Math.hypot(dx, dy);
        if (d >= r) continue;
        if (d < 0.001) { dx = 0; dy = -1; d = 1; }
        const nx = dx / d, ny = dy / d;
        const push = r - d;
        p.x += nx * push;
        p.y += ny * push;
        const vn = p.vx * nx + p.vy * ny;
        if (vn < 0) {
          const impact = -vn;
          p.vx -= nx * vn * 1.4;
          p.vy -= ny * vn * 1.4;
          if (impact > 210 && p.invuln <= 0) {
            this.damage((impact - 210) / 14, 'impact');
            p.invuln = 0.45;
            g.camera.addShake(clamp(impact / 60, 3, 12));
            g.particles.impact(p.x - nx * r, p.y - ny * r);
          }
        }
      }
    }
  }

  updateCollect(dt) {
    const g = this.game, p = this.player, s = g.stats;
    let best = null, bestD = s.collectRadius * s.collectRadius;
    g.entities.forNodesNear(p.x, p.y, s.collectRadius + 40, (node) => {
      const d = dist2(p.x, p.y, node.x, node.y);
      if (d < bestD) { bestD = d; best = node; }
    });
    p.collectTarget = best;
    if (best && g.input.held.interact) {
      if (g.inventory.free() <= 0) {
        p.collectProgress = 0;
        g.ui.hint('Porão cheio — retorne à estação', true);
        return;
      }
      p.collectProgress += dt / s.collectTime;
      p.armAnim = 1;
      if (p.collectProgress >= 1) {
        p.collectProgress = 0;
        g.collectNode(best);
      }
    } else {
      p.collectProgress = Math.max(0, p.collectProgress - dt * 3);
    }
  }

  damage(amount, cause, silent = false) {
    const p = this.player;
    p.hull = Math.max(0, p.hull - amount);
    if (!silent && amount > 1) {
      this.game.audio.damage();
      this.game.camera.addShake(clamp(amount * 0.7, 2, 10));
      this.game.ui.flashDamage();
    }
  }

  fireSonar() {
    const g = this.game, p = this.player, s = g.stats;
    if (p.sonarCd > 0 || p.energy < 4) { g.audio.denied(); return; }
    p.energy -= 4;
    p.sonarCd = s.sonarCd;
    p.pulse = { x: p.x, y: p.y, r: 10, max: s.sonarRange };
    g.audio.ping();
    g.entities.sonarReveal(p.pulse);
  }
}