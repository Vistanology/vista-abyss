class ParticleSystem {
  constructor(game) {
    this.game = game;
    this.pool = [];
    this.cursor = 0;
    this.snowAcc = 0;
    this.resize();
  }

  resize() {
    const max = QUALITY[this.game.settings.quality].particles;
    while (this.pool.length < max) {
      this.pool.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, type: 'snow', color: '#fff', phase: 0 });
    }
    if (this.pool.length > max) this.pool.length = max;
  }

  spawn(type, x, y, vx, vy, life, size, color) {
    const p = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % this.pool.length;
    p.active = true;
    p.type = type; p.x = x; p.y = y; p.vx = vx; p.vy = vy;
    p.life = life; p.maxLife = life; p.size = size; p.color = color;
    p.phase = Math.random() * TAU;
    return p;
  }

  bubble(x, y, n) {
    for (let i = 0; i < n; i++) {
      this.spawn('bubble', x + (Math.random() - 0.5) * 10, y + (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 16, -24 - Math.random() * 30, 1.6 + Math.random() * 1.6, 1.5 + Math.random() * 2.5, 'rgba(225,250,255,0.5)');
    }
  }

  thruster(x, y, face, turbo) {
    const a = face + Math.PI + (Math.random() - 0.5) * 0.5;
    const sp = (turbo ? 130 : 70) + Math.random() * 40;
    this.spawn('thruster', x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.35 + Math.random() * 0.25,
      turbo ? 3.5 : 2.2, turbo ? 'rgba(121,217,228,0.7)' : 'rgba(160,220,235,0.45)');
  }

  impact(x, y) {
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * TAU, sp = 40 + Math.random() * 110;
      this.spawn('spark', x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.3 + Math.random() * 0.3, 1.5 + Math.random() * 2, 'rgba(255,200,150,0.8)');
    }
  }

  collect(x, y, color) {
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * TAU, sp = 20 + Math.random() * 70;
      this.spawn('spark', x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.5 + Math.random() * 0.4, 1.5 + Math.random() * 2.5, color);
    }
  }

  ambientSnow(dt, cam, vw, vh, biome) {
    const q = QUALITY[this.game.settings.quality];
    this.snowAcc += dt * 10 * q.snow;
    while (this.snowAcc >= 1) {
      this.snowAcc -= 1;
      const x = cam.x + (Math.random() - 0.5) * (vw + 120);
      const y = cam.y + (Math.random() - 0.5) * (vh + 120);
      const glowing = (biome.id === 'lumina' || biome.id === 'void') && Math.random() < 0.3;
      this.spawn(glowing ? 'mote' : 'snow', x, y, (Math.random() - 0.5) * 6, 6 + Math.random() * 12,
        6 + Math.random() * 6, glowing ? 1.8 : 0.8 + Math.random() * 1.4,
        glowing ? 'rgba(121,217,228,0.7)' : 'rgba(225,250,255,0.28)');
    }
  }

  update(dt) {
    for (const p of this.pool) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      if (p.type === 'bubble') {
        p.vy -= 26 * dt;
        p.x += Math.sin(p.phase + p.life * 5) * 12 * dt;
      }
      if (p.type === 'snow' || p.type === 'mote') {
        p.x += Math.sin(p.phase + p.life * 0.7) * 5 * dt;
      }
      if (p.type === 'spark' || p.type === 'thruster') {
        p.vx *= Math.exp(-3 * dt);
        p.vy *= Math.exp(-3 * dt);
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  render(ctx, cam, vw, vh) {
    const x0 = cam.x - vw / 2 - 20, x1 = cam.x + vw / 2 + 20;
    const y0 = cam.y - vh / 2 - 20, y1 = cam.y + vh / 2 + 20;
    for (const p of this.pool) {
      if (!p.active || p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) continue;
      const t = p.life / p.maxLife;
      const sx = p.x - cam.x + vw / 2, sy = p.y - cam.y + vh / 2;
      ctx.globalAlpha = clamp(t * 1.4, 0, 1);
      if (p.type === 'bubble') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(sx, sy, p.size, 0, TAU);
        ctx.stroke();
      } else if (p.type === 'mote') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(sx, sy, p.size * (0.7 + 0.3 * Math.sin(p.phase + p.life * 3)), 0, TAU);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(sx, sy, p.size * (p.type === 'thruster' ? t : 1), 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}

class LightingSystem {
  constructor(game) {
    this.game = game;
    this.canvas = document.createElement('canvas');
    this.lctx = this.canvas.getContext('2d');
  }

  resize(w, h) {
    this.canvas.width = w;
    this.canvas.height = h;
  }

  darknessAt(depthM) {
    const { a, b, t } = biomeBlend(depthM);
    return lerp(a.darkness, b.darkness, t);
  }

  render(ctx, cam, vw, vh, scale) {
    const g = this.game, lc = this.lctx;
    const p = g.physics.player;
    const depthM = cam.y / CFG.METER;
    const dark = this.darknessAt(depthM);
    if (dark < 0.02) return;

    lc.setTransform(scale, 0, 0, scale, 0, 0);
    lc.globalCompositeOperation = 'source-over';
    lc.clearRect(0, 0, vw, vh);
    lc.fillStyle = `rgba(2,6,16,${dark})`;
    lc.fillRect(0, 0, vw, vh);
    lc.globalCompositeOperation = 'destination-out';

    const toScreen = (wx, wy) => [wx - cam.x + vw / 2, wy - cam.y + vh / 2];

    const punch = (wx, wy, r, strength) => {
      const [sx, sy] = toScreen(wx, wy);
      if (sx < -r || sx > vw + r || sy < -r || sy > vh + r) return;
      const grad = lc.createRadialGradient(sx, sy, 0, sx, sy, r);
      grad.addColorStop(0, `rgba(0,0,0,${strength})`);
      grad.addColorStop(0.55, `rgba(0,0,0,${strength * 0.5})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      lc.fillStyle = grad;
      lc.beginPath();
      lc.arc(sx, sy, r, 0, TAU);
      lc.fill();
    };

    if (g.state !== 'title' && p) {
      punch(p.x, p.y, 175, 0.85);
      if (p.lightsOn) {
        const range = g.stats.lightRange;
        const [sx, sy] = toScreen(p.x, p.y);
        const spread = 0.4 + g.upgrades.lights * 0.05;
        const grad = lc.createRadialGradient(sx, sy, 10, sx, sy, range);
        grad.addColorStop(0, 'rgba(0,0,0,0.95)');
        grad.addColorStop(0.7, 'rgba(0,0,0,0.55)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        lc.fillStyle = grad;
        lc.beginPath();
        lc.moveTo(sx, sy);
        lc.arc(sx, sy, range, p.face - spread, p.face + spread);
        lc.closePath();
        lc.fill();
      }
      if (p.pulse) {
        const [sx, sy] = toScreen(p.pulse.x, p.pulse.y);
        lc.strokeStyle = 'rgba(0,0,0,0.5)';
        lc.lineWidth = 70;
        lc.beginPath();
        lc.arc(sx, sy, p.pulse.r, 0, TAU);
        lc.stroke();
      }
    }

    punch(CFG.STATION.x, CFG.STATION.y, 300, 0.9);
    if (depthM > 2700) {
      const pulse = 0.75 + 0.2 * Math.sin(g.time * 1.4);
      punch(CFG.ORIGIN.x, CFG.ORIGIN.y, 420, pulse);
    }

    g.chunks.forEachVisible(cam, vw, vh, 0, (c) => {
      for (const gl of c.glows) punch(gl.x, gl.y, gl.r, 0.7);
    });

    for (const e of g.entities.active) {
      const def = SPECIES[e.species];
      if (def.glow) punch(e.x, e.y, def.size * 3.2, 0.6);
    }

    lc.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.canvas, 0, 0);
    ctx.restore();

    if (g.state !== 'title' && p && p.lightsOn && dark > 0.15) {
      const range = g.stats.lightRange;
      const [sx, sy] = toScreen(p.x, p.y);
      const spread = 0.4 + g.upgrades.lights * 0.05;
      const a = 0.09 + 0.04 * g.upgrades.lights;
      ctx.save();
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      const beam = ctx.createRadialGradient(sx, sy, 26, sx, sy, range);
      beam.addColorStop(0, 'rgba(190,240,255,0)');
      beam.addColorStop(0.3, `rgba(190,240,255,${a})`);
      beam.addColorStop(0.7, `rgba(120,200,230,${a * 0.45})`);
      beam.addColorStop(1, 'rgba(120,200,230,0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.arc(sx, sy, range, p.face - spread, p.face + spread);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
}