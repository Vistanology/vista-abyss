class Renderer {
  constructor(game) {
    this.game = game;
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    this.vw = 0;
    this.vh = 0;
    this.scale = 1;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 120));
  }

  resize() {
    const q = QUALITY[this.game.settings.quality];
    const dpr = Math.min(window.devicePixelRatio || 1, q.dprCap);
    this.scale = dpr * this.game.perf.resScale;
    this.vw = window.innerWidth;
    this.vh = window.innerHeight;
    this.canvas.width = Math.round(this.vw * this.scale);
    this.canvas.height = Math.round(this.vh * this.scale);
    this.game.lighting.resize(this.canvas.width, this.canvas.height);
  }

  render() {
    const g = this.game, ctx = this.ctx;
    const cam = { x: g.camera.sx, y: g.camera.sy };
    const vw = this.vw, vh = this.vh;
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    this.background(ctx, cam, vw, vh);
    this.parallax(ctx, cam, vw, vh);
    this.terrain(ctx, cam, vw, vh);
    this.decor(ctx, cam, vw, vh);
    this.station(ctx, cam, vw, vh);
    if (cam.y / CFG.METER > 2600) this.origin(ctx, cam, vw, vh);
    this.nodes(ctx, cam, vw, vh);
    this.creatures(ctx, cam, vw, vh);
    if (g.state !== 'title') this.submarine(ctx, cam, vw, vh);
    g.particles.render(ctx, cam, vw, vh);
    this.sonarRing(ctx, cam, vw, vh);
    g.lighting.render(ctx, cam, vw, vh, this.scale);
    this.postFx(ctx, cam, vw, vh);
  }

  background(ctx, cam, vw, vh) {
    const dTop = (cam.y - vh / 2) / CFG.METER;
    const dBot = (cam.y + vh / 2) / CFG.METER;
    const bt = biomeBlend(Math.max(0, dTop)), bb = biomeBlend(Math.max(0, dBot));
    const grad = ctx.createLinearGradient(0, 0, 0, vh);
    grad.addColorStop(0, mixHex(bt.a.top, bt.b.top, bt.t));
    grad.addColorStop(1, mixHex(bb.a.bottom, bb.b.bottom, bb.t));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, vw, vh);

    const depthM = cam.y / CFG.METER;
    const q = QUALITY[this.game.settings.quality];
    if (q.rays && depthM < 320) {
      const strength = clamp(1 - depthM / 320, 0, 1) * 0.07;
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 5; i++) {
        const bx = ((i * 0.23 + 0.08) * vw + Math.sin(this.game.time * 0.12 + i * 1.7) * 60 - cam.x * 0.1) % (vw + 200) - 100;
        const sway = Math.sin(this.game.time * 0.2 + i) * 0.12;
        const grad2 = ctx.createLinearGradient(bx, 0, bx + 140, vh * 0.9);
        grad2.addColorStop(0, `rgba(225,250,255,${strength})`);
        grad2.addColorStop(1, 'rgba(225,250,255,0)');
        ctx.fillStyle = grad2;
        ctx.beginPath();
        ctx.moveTo(bx, -10);
        ctx.lineTo(bx + 70, -10);
        ctx.lineTo(bx + 220 + sway * 300, vh * 0.95);
        ctx.lineTo(bx + 60 + sway * 300, vh * 0.95);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    if (depthM < 130) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(225,250,255,${0.05 * (1 - depthM / 130)})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        const yBase = 30 + i * 26 - (cam.y % 26);
        for (let x = 0; x <= vw; x += 24) {
          const y = yBase + Math.sin(x * 0.02 + this.game.time * 1.2 + i * 2) * 7;
          x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  parallax(ctx, cam, vw, vh) {
    const q = QUALITY[this.game.settings.quality];
    const biome = biomeAt(cam.y / CFG.METER);
    for (let layer = 0; layer < q.parallax; layer++) {
      const f = 0.25 + layer * 0.18;
      const alpha = 0.16 + layer * 0.1;
      const col = mixHex(biome.rock, '#04081a', 0.5 - layer * 0.12);
      ctx.fillStyle = col;
      ctx.globalAlpha = alpha;
      const offX = cam.x * f, offY = cam.y * f;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        const edge = side < 0 ? 0 : vw;
        ctx.moveTo(edge, 0);
        for (let sy = 0; sy <= vh; sy += 32) {
          const wy = (sy + offY) * 0.004;
          const n = fbm2(wy, layer * 7.3 + side * 3, this.game.seed + 91);
          const inset = 30 + n * (130 - layer * 30);
          ctx.lineTo(edge - side * inset, sy);
        }
        ctx.lineTo(edge, vh);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  buildChunkCanvas(c) {
    const cv = document.createElement('canvas');
    cv.width = CFG.CHUNK;
    cv.height = CFG.CHUNK;
    const ctx = cv.getContext('2d');
    const T = CFG.TILE, N = 16;
    const depthM = (c.cy * CFG.CHUNK) / CFG.METER;
    const biome = biomeAt(depthM + 25);
    const s = this.game.seed;
    const at = (lx, ly) => {
      if (lx >= 0 && lx < N && ly >= 0 && ly < N) return c.tiles[ly * N + lx];
      return this.game.chunks.gen.tileType(c.cx * N + lx, c.cy * N + ly);
    };
    const rockBase = mixHex(biome.rock, biome.rim, 0.32);
    for (let ly = 0; ly < N; ly++) {
      for (let lx = 0; lx < N; lx++) {
        const t = c.tiles[ly * N + lx];
        if (!t) continue;
        const x = lx * T, y = ly * T;
        const v = hash2(c.cx * N + lx, c.cy * N + ly, s + 77);
        if (t === 2) {
          const grad = ctx.createLinearGradient(x, y, x + T, y + T);
          grad.addColorStop(0, '#1f5f78');
          grad.addColorStop(0.5, '#79d9e4');
          grad.addColorStop(1, '#173a52');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(x + T * 0.5, y + 2);
          ctx.lineTo(x + T - 3, y + T * 0.42);
          ctx.lineTo(x + T * 0.62, y + T - 2);
          ctx.lineTo(x + 4, y + T * 0.66);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = 'rgba(225,250,255,0.5)';
          ctx.beginPath();
          ctx.moveTo(x + T * 0.5, y + 5);
          ctx.lineTo(x + T * 0.62, y + T * 0.4);
          ctx.lineTo(x + T * 0.45, y + T * 0.55);
          ctx.closePath();
          ctx.fill();
          continue;
        }
        if (t === 3) {
          ctx.fillStyle = mixHex('#1a3a5c', '#0C283A', v);
          ctx.fillRect(x, y, T, T);
          ctx.strokeStyle = 'rgba(121,217,228,0.14)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 3.5, y + 3.5, T - 7, T - 7);
          if (v > 0.6) {
            ctx.fillStyle = 'rgba(121,217,228,0.5)';
            ctx.fillRect(x + T * 0.3, y + T * 0.45, T * 0.4, 2);
          }
          continue;
        }
        ctx.fillStyle = mixHex(rockBase, biome.sand, v * 0.35);
        ctx.fillRect(x, y, T, T);
      }
    }
    ctx.globalCompositeOperation = 'destination-out';
    for (let ly = 0; ly < N; ly++) {
      for (let lx = 0; lx < N; lx++) {
        if (c.tiles[ly * N + lx] !== 1) continue;
        const x = lx * T, y = ly * T;
        const up = at(lx, ly - 1) === 0, dn = at(lx, ly + 1) === 0;
        const lf = at(lx - 1, ly) === 0, rt = at(lx + 1, ly) === 0;
        const r = 11;
        ctx.beginPath();
        if (up && lf) ctx.arc(x, y, r, 0, TAU);
        if (up && rt) ctx.arc(x + T, y, r, 0, TAU);
        if (dn && lf) ctx.arc(x, y + T, r, 0, TAU);
        if (dn && rt) ctx.arc(x + T, y + T, r, 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    for (let ly = 0; ly < N; ly++) {
      for (let lx = 0; lx < N; lx++) {
        if (c.tiles[ly * N + lx] !== 1) continue;
        const x = lx * T, y = ly * T;
        const v = hash2(c.cx * N + lx, c.cy * N + ly, s + 77);
        ctx.fillStyle = mixHex(rockBase, biome.sand, v * 0.35);
        const up = at(lx, ly - 1) === 0, dn = at(lx, ly + 1) === 0;
        const lf = at(lx - 1, ly) === 0, rt = at(lx + 1, ly) === 0;
        ctx.beginPath();
        if (up) ctx.arc(x + T / 2, y, T * 0.34, 0, TAU);
        if (dn) ctx.arc(x + T / 2, y + T, T * 0.34, 0, TAU);
        if (lf) ctx.arc(x, y + T / 2, T * 0.34, 0, TAU);
        if (rt) ctx.arc(x + T, y + T / 2, T * 0.34, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = biome.rim;
        ctx.lineWidth = 2;
        ctx.globalAlpha = up ? 0.6 : 0.28;
        ctx.beginPath();
        if (up) { ctx.moveTo(x + 4, y + 1); ctx.lineTo(x + T - 4, y + 1); }
        if (lf) { ctx.moveTo(x + 1, y + 6); ctx.lineTo(x + 1, y + T - 6); }
        if (rt) { ctx.moveTo(x + T - 1, y + 6); ctx.lineTo(x + T - 1, y + T - 6); }
        ctx.stroke();
        ctx.globalAlpha = 1;
        if (v > 0.72) {
          ctx.fillStyle = 'rgba(4,10,20,0.25)';
          ctx.beginPath();
          ctx.arc(x + T * (0.3 + v * 0.4), y + T * (0.3 + (1 - v) * 0.4), 3 + v * 3, 0, TAU);
          ctx.fill();
        }
      }
    }
    c.canvas = cv;
  }

  terrain(ctx, cam, vw, vh) {
    const ox = vw / 2 - cam.x, oy = vh / 2 - cam.y;
    this.game.chunks.forEachVisible(cam, vw, vh, 0, (c) => {
      if (!c.canvas) this.buildChunkCanvas(c);
      ctx.drawImage(c.canvas, c.cx * CFG.CHUNK + ox, c.cy * CFG.CHUNK + oy);
    });
  }

  decor(ctx, cam, vw, vh) {
    const ox = vw / 2 - cam.x, oy = vh / 2 - cam.y;
    const t = this.game.time;
    this.game.chunks.forEachVisible(cam, vw, vh, 0, (c) => {
      for (const d of c.decor) {
        const sx = d.x + ox, sy = d.y + oy;
        if (sx < -60 || sx > vw + 60 || sy < -140 || sy > vh + 40) continue;
        if (d.kind === 'kelp') {
          const sway = Math.sin(t * 0.9 + d.phase) * 14;
          ctx.strokeStyle = 'rgba(46,107,90,0.75)';
          ctx.lineWidth = d.w;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.quadraticCurveTo(sx + sway * 0.5, sy - d.h * 0.55, sx + sway, sy - d.h);
          ctx.stroke();
          ctx.fillStyle = 'rgba(74,140,106,0.5)';
          for (let i = 1; i <= 3; i++) {
            const fy = sy - d.h * (i / 4);
            const fx = sx + sway * (i / 4) * 0.8;
            ctx.beginPath();
            ctx.ellipse(fx + 6, fy, 7, 2.6, 0.4, 0, TAU);
            ctx.fill();
          }
        } else if (d.kind === 'coral') {
          const hue = d.hue < 0.5 ? 'rgba(200,120,110,0.6)' : 'rgba(210,160,110,0.55)';
          ctx.strokeStyle = hue;
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          for (let i = -1; i <= 1; i++) {
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.quadraticCurveTo(sx + i * 8, sy - d.h * 0.6, sx + i * 12 + Math.sin(t + d.phase) * 2, sy - d.h);
            ctx.stroke();
          }
        } else {
          ctx.globalCompositeOperation = 'lighter';
          for (let i = 0; i < 5; i++) {
            const a = -Math.PI / 2 + (i - 2) * 0.32 + Math.sin(t * 1.3 + d.phase + i) * 0.1;
            ctx.strokeStyle = 'rgba(121,217,228,0.35)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(sx + Math.cos(a) * d.h, sy + Math.sin(a) * d.h);
            ctx.stroke();
          }
          ctx.globalCompositeOperation = 'source-over';
        }
      }
    });
  }

  station(ctx, cam, vw, vh) {
    const S = CFG.STATION;
    const sx = S.x + vw / 2 - cam.x, sy = S.y + vh / 2 - cam.y;
    if (sx < -350 || sx > vw + 350 || sy < -350 || sy > vh + 350) return;
    const t = this.game.time;
    ctx.save();
    ctx.translate(sx, sy);

    ctx.fillStyle = '#0e2236';
    ctx.beginPath();
    ctx.roundRect(-110, 30, 220, 26, 8);
    ctx.fill();
    ctx.fillStyle = '#142C48';
    ctx.beginPath();
    ctx.roundRect(-95, -28, 190, 62, 22);
    ctx.fill();
    ctx.strokeStyle = 'rgba(121,217,228,0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const dome = ctx.createRadialGradient(-20, -34, 4, -20, -30, 46);
    dome.addColorStop(0, 'rgba(225,250,255,0.5)');
    dome.addColorStop(0.5, 'rgba(121,217,228,0.22)');
    dome.addColorStop(1, 'rgba(20,44,72,0.1)');
    ctx.fillStyle = dome;
    ctx.beginPath();
    ctx.arc(-20, -28, 42, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(225,250,255,0.3)';
    ctx.stroke();

    for (let i = 0; i < 4; i++) {
      const wx = -60 + i * 38;
      const glow = 0.5 + 0.3 * Math.sin(t * 0.8 + i * 1.4);
      ctx.fillStyle = `rgba(255,220,160,${glow * 0.7})`;
      ctx.beginPath();
      ctx.roundRect(wx, -8, 16, 12, 4);
      ctx.fill();
    }

    ctx.strokeStyle = '#1f4a66';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-70, 56); ctx.lineTo(-80, 96);
    ctx.moveTo(70, 56); ctx.lineTo(80, 96);
    ctx.stroke();
    ctx.fillStyle = '#0e2236';
    ctx.beginPath();
    ctx.roundRect(-100, 94, 200, 12, 5);
    ctx.fill();

    ctx.strokeStyle = '#1f4a66';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(95, 10);
    ctx.lineTo(S.dockX - S.x - 14, S.dockY - S.y);
    ctx.stroke();
    const dx = S.dockX - S.x, dy = S.dockY - S.y;
    ctx.strokeStyle = 'rgba(121,217,228,0.7)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(dx, dy, 20, 0, TAU);
    ctx.stroke();
    const beacon = (Math.sin(t * 2.4) + 1) / 2;
    ctx.fillStyle = `rgba(143,227,160,${0.35 + beacon * 0.6})`;
    ctx.beginPath();
    ctx.arc(dx, dy - 26, 4, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = '#2a5a78';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(40, -28); ctx.lineTo(40, -66);
    ctx.stroke();
    ctx.fillStyle = `rgba(255,122,122,${0.4 + beacon * 0.5})`;
    ctx.beginPath();
    ctx.arc(40, -68, 3, 0, TAU);
    ctx.fill();

    ctx.fillStyle = 'rgba(225,250,255,0.5)';
    ctx.font = '600 10px -apple-system, Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VISTA-1', 0, 22);
    ctx.restore();

    if (Math.random() < 0.04) this.game.particles.bubble(S.x + 60, S.y - 20, 1);
  }

  origin(ctx, cam, vw, vh) {
    const O = CFG.ORIGIN;
    const sx = O.x + vw / 2 - cam.x, sy = O.y + vh / 2 - cam.y;
    if (sx < -500 || sx > vw + 500 || sy < -500 || sy > vh + 500) return;
    const t = this.game.time;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.strokeStyle = 'rgba(90,140,255,0.5)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(0, 0, 210, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(121,217,228,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const a = t * 0.15 + (i / 8) * TAU;
      ctx.beginPath();
      ctx.arc(0, 0, 185, a, a + 0.5);
      ctx.stroke();
    }
    const pulse = 0.6 + 0.4 * Math.sin(t * 1.4);
    const core = ctx.createRadialGradient(0, 0, 2, 0, 0, 60);
    core.addColorStop(0, `rgba(225,250,255,${0.9 * pulse})`);
    core.addColorStop(0.4, `rgba(121,217,228,${0.5 * pulse})`);
    core.addColorStop(1, 'rgba(90,140,255,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, 60, 0, TAU);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#0c1830';
    ctx.beginPath();
    ctx.roundRect(-40, 210, 80, 130, 8);
    ctx.fill();
    ctx.restore();
  }

  nodes(ctx, cam, vw, vh) {
    const g = this.game;
    const ox = vw / 2 - cam.x, oy = vh / 2 - cam.y;
    const t = g.time;
    const p = g.physics.player;
    g.chunks.forEachVisible(cam, vw, vh, 0, (c) => {
      for (const n of c.resources) {
        const respawn = g.collected.get(n.id);
        if (respawn && respawn > t) continue;
        const sx = n.x + ox, sy = n.y + oy + Math.sin(t * 1.5 + n.phase) * 3;
        if (sx < -30 || sx > vw + 30 || sy < -30 || sy > vh + 30) continue;
        const def = RESOURCES[n.type];
        if (def.glow) {
          ctx.globalCompositeOperation = 'lighter';
          const gl = ctx.createRadialGradient(sx, sy, 1, sx, sy, 22);
          gl.addColorStop(0, def.glow);
          gl.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = gl;
          ctx.beginPath();
          ctx.arc(sx, sy, 22, 0, TAU);
          ctx.fill();
          ctx.globalCompositeOperation = 'source-over';
        }
        this.drawResource(ctx, sx, sy, n.type, t + n.phase);
        if (p && p.collectTarget === n && p.collectProgress > 0) {
          ctx.strokeStyle = 'rgba(225,250,255,0.85)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(sx, sy, 17, -Math.PI / 2, -Math.PI / 2 + p.collectProgress * TAU);
          ctx.stroke();
        }
      }
    });
    for (const e of g.entities.active) {
      if (e.revealedUntil > t) this.revealMarker(ctx, e.x + ox, e.y + oy, e.def.size + 12, 'rgba(121,217,228,0.6)');
    }
  }

  drawResource(ctx, x, y, type, t) {
    ctx.save();
    ctx.translate(x, y);
    if (type === 'titanium') {
      ctx.fillStyle = '#9fb8c8';
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.rotate(i * 0.7 - 0.6);
        ctx.beginPath();
        ctx.roundRect(-7, -3 + i * 3, 14, 5, 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(225,250,255,0.5)';
      ctx.fillRect(-5, -4, 8, 1.5);
    } else if (type === 'quartz') {
      ctx.fillStyle = 'rgba(223,246,255,0.85)';
      ctx.beginPath();
      ctx.moveTo(0, -10); ctx.lineTo(6, -2); ctx.lineTo(3, 9); ctx.lineTo(-4, 8); ctx.lineTo(-6, -3);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath();
      ctx.moveTo(0, -8); ctx.lineTo(3, -2); ctx.lineTo(0, 4);
      ctx.closePath();
      ctx.fill();
    } else if (type === 'copper') {
      ctx.fillStyle = '#e8a06a';
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, TAU);
      ctx.arc(5, 3, 5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,230,200,0.6)';
      ctx.beginPath();
      ctx.arc(-2, -2, 2.5, 0, TAU);
      ctx.fill();
    } else if (type === 'energy') {
      ctx.rotate(Math.sin(t * 0.8) * 0.15);
      ctx.fillStyle = '#79d9e4';
      ctx.beginPath();
      ctx.moveTo(0, -11); ctx.lineTo(7, 0); ctx.lineTo(0, 11); ctx.lineTo(-7, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(225,250,255,0.8)';
      ctx.beginPath();
      ctx.moveTo(0, -7); ctx.lineTo(3.5, 0); ctx.lineTo(0, 7); ctx.lineTo(-3.5, 0);
      ctx.closePath();
      ctx.fill();
    } else if (type === 'biomass') {
      ctx.fillStyle = 'rgba(143,227,160,0.8)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 8, 6, Math.sin(t * 0.6) * 0.2, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(60,140,90,0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-6, 0); ctx.quadraticCurveTo(0, -3, 6, 0);
      ctx.stroke();
    } else if (type === 'tech') {
      ctx.fillStyle = '#142C48';
      ctx.beginPath();
      ctx.roundRect(-8, -6, 16, 12, 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(127,212,255,0.8)';
      ctx.lineWidth = 1;
      ctx.strokeRect(-5, -3, 10, 6);
      ctx.fillStyle = `rgba(127,212,255,${0.5 + 0.4 * Math.sin(t * 2)})`;
      ctx.fillRect(-2, -1, 4, 2);
    } else {
      ctx.rotate(t * 0.3);
      ctx.strokeStyle = '#ffd98a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = '#ffd98a';
      ctx.beginPath();
      ctx.moveTo(0, -5); ctx.lineTo(4.5, 3); ctx.lineTo(-4.5, 3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  revealMarker(ctx, x, y, r, color) {
    const t = this.game.time;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.5 + 0.3 * Math.sin(t * 5);
    ctx.beginPath();
    ctx.arc(x, y, r + Math.sin(t * 3) * 2, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  creatures(ctx, cam, vw, vh) {
    const ox = vw / 2 - cam.x, oy = vh / 2 - cam.y;
    for (const e of this.game.entities.active) {
      const sx = e.x + ox, sy = e.y + oy;
      const m = e.def.size * 4 + 120;
      if (sx < -m || sx > vw + m || sy < -m || sy > vh + m) continue;
      this.drawCreature(ctx, e, sx, sy);
    }
  }

  drawCreature(ctx, e, sx, sy) {
    const t = this.game.time;
    const telegraph = e.state === 'telegraph';
    ctx.save();
    ctx.translate(sx, sy);
    const dir = e.vx >= 0 ? 1 : -1;
    switch (e.species) {
      case 'glowfish': {
        for (const m of e.members) {
          const mx = m.x - e.x + sx, my = m.y - e.y + sy;
          const md = m.vx >= 0 ? 1 : -1;
          ctx.save();
          ctx.translate(mx, my);
          ctx.scale(md, 1);
          ctx.fillStyle = 'rgba(121,217,228,0.75)';
          ctx.beginPath();
          ctx.ellipse(0, 0, 7, 3.2, 0, 0, TAU);
          ctx.fill();
          const tail = Math.sin(t * 9 + m.phase) * 2.5;
          ctx.beginPath();
          ctx.moveTo(-6, 0); ctx.lineTo(-11, -3 + tail); ctx.lineTo(-11, 3 + tail);
          ctx.closePath();
          ctx.fill();
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = 'rgba(225,250,255,0.5)';
          ctx.beginPath();
          ctx.arc(3, -0.5, 1.4, 0, TAU);
          ctx.fill();
          ctx.globalCompositeOperation = 'source-over';
          ctx.restore();
        }
        break;
      }
      case 'manta': {
        ctx.scale(dir, 1);
        const flap = Math.sin(t * 2.2 + e.phase) * 0.35;
        ctx.fillStyle = '#1f4a5e';
        ctx.beginPath();
        ctx.moveTo(18, 0);
        ctx.quadraticCurveTo(0, -26 - flap * 22, -22, -6 - flap * 10);
        ctx.quadraticCurveTo(-8, 0, -22, 6 + flap * 10);
        ctx.quadraticCurveTo(0, 26 + flap * 22, 18, 0);
        ctx.fill();
        ctx.fillStyle = 'rgba(121,217,228,0.35)';
        ctx.beginPath();
        ctx.ellipse(4, 2, 10, 4, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = '#1f4a5e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-20, 0);
        ctx.quadraticCurveTo(-34, Math.sin(t * 2.2 + e.phase) * 6, -42, Math.sin(t * 2.2 + e.phase) * 9);
        ctx.stroke();
        ctx.fillStyle = 'rgba(225,250,255,0.8)';
        ctx.beginPath();
        ctx.arc(12, -3, 1.8, 0, TAU);
        ctx.fill();
        break;
      }
      case 'jelly': {
        const pulse = 1 + Math.sin(t * 1.8 + e.phase) * 0.12;
        ctx.globalCompositeOperation = 'lighter';
        const gl = ctx.createRadialGradient(0, 0, 2, 0, 0, 34);
        gl.addColorStop(0, 'rgba(180,140,255,0.35)');
        gl.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = gl;
        ctx.beginPath();
        ctx.arc(0, 0, 34, 0, TAU);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = 'rgba(180,140,255,0.4)';
        ctx.beginPath();
        ctx.arc(0, 0, 16 * pulse, Math.PI, 0);
        ctx.quadraticCurveTo(16 * pulse, 6, 0, 7);
        ctx.quadraticCurveTo(-16 * pulse, 6, -16 * pulse, 0);
        ctx.fill();
        ctx.strokeStyle = 'rgba(180,140,255,0.35)';
        ctx.lineWidth = 1.4;
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath();
          ctx.moveTo(i * 5, 6);
          ctx.quadraticCurveTo(i * 5 + Math.sin(t * 2 + i + e.phase) * 6, 20, i * 5 + Math.sin(t * 2.4 + i) * 9, 32);
          ctx.stroke();
        }
        break;
      }
      case 'moray': {
        ctx.scale(dir, 1);
        const amp = telegraph ? 7 : 4;
        const col = telegraph ? '#5e3a2a' : '#2a4a3e';
        for (let i = 7; i >= 0; i--) {
          const px = -i * 8;
          const py = Math.sin(t * (telegraph ? 14 : 5) + i * 0.7 + e.phase) * amp * (i / 7 + 0.2);
          const r = 8 - i * 0.7;
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(px, py, Math.max(2, r), 0, TAU);
          ctx.fill();
        }
        ctx.fillStyle = telegraph ? '#7a4a32' : '#3a5e4e';
        ctx.beginPath();
        ctx.ellipse(6, 0, 10, 7, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#ffd98a';
        ctx.beginPath();
        ctx.arc(10, -2, 1.8, 0, TAU);
        ctx.fill();
        if (e.state === 'lunge') {
          ctx.strokeStyle = 'rgba(225,250,255,0.7)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(14, 2); ctx.lineTo(20, 4); ctx.moveTo(14, -1); ctx.lineTo(20, -3);
          ctx.stroke();
        }
        break;
      }
      case 'sentinel': {
        ctx.rotate(Math.sin(t + e.phase) * 0.08);
        ctx.fillStyle = '#142C48';
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU + Math.PI / 6;
          const px = Math.cos(a) * 15, py = Math.sin(a) * 15;
          i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(127,212,255,0.5)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        const eye = telegraph || e.state === 'chase' ? 1 : 0.4 + 0.2 * Math.sin(t * 2 + e.phase);
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = `rgba(127,212,255,${eye})`;
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, TAU);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#1f4a66';
        ctx.fillRect(-22, -3, 8, 6);
        ctx.fillRect(14, -3, 8, 6);
        break;
      }
      case 'angler': {
        ctx.scale(dir, 1);
        const chase = e.state === 'chase';
        ctx.fillStyle = '#16283c';
        ctx.beginPath();
        ctx.ellipse(0, 0, 24, 17, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#0e1c2c';
        ctx.beginPath();
        ctx.moveTo(8, 4);
        ctx.quadraticCurveTo(24, chase ? 16 : 10, 26, chase ? 2 : 6);
        ctx.quadraticCurveTo(20, 14, 8, 12);
        ctx.fill();
        ctx.strokeStyle = 'rgba(225,250,255,0.75)';
        ctx.lineWidth = 1.4;
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.moveTo(12 + i * 3.4, 6);
          ctx.lineTo(13 + i * 3.4, 11);
          ctx.stroke();
        }
        const lureFlash = telegraph ? (Math.sin(t * 22) + 1) / 2 : 0.5 + 0.3 * Math.sin(t * 1.6 + e.phase);
        ctx.strokeStyle = '#2a4a5e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(6, -14);
        ctx.quadraticCurveTo(16, -30, 24, -26);
        ctx.stroke();
        ctx.globalCompositeOperation = 'lighter';
        const lg = ctx.createRadialGradient(24, -26, 1, 24, -26, 16);
        lg.addColorStop(0, `rgba(121,217,228,${0.3 + lureFlash * 0.3})`);
        lg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(24, -26, 16, 0, TAU);
        ctx.fill();
        ctx.fillStyle = `rgba(225,250,255,${0.35 + lureFlash * 0.3})`;
        ctx.beginPath();
        ctx.arc(24, -26, 3.4, 0, TAU);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#ffb37a';
        ctx.beginPath();
        ctx.arc(10, -5, 2.4, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#16283c';
        ctx.beginPath();
        ctx.moveTo(-22, 0); ctx.lineTo(-34, -8 + Math.sin(t * 4 + e.phase) * 3); ctx.lineTo(-34, 8 + Math.sin(t * 4 + e.phase) * 3);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'leviathan': {
        const lox = this.vw / 2 - this.game.camera.sx, loy = this.vh / 2 - this.game.camera.sy;
        const pts = [{ x: sx, y: sy }, ...e.trail.map((p) => ({ x: p.x + lox, y: p.y + loy }))];
        ctx.restore();
        ctx.save();
        for (let i = pts.length - 1; i >= 1; i--) {
          const f = 1 - i / pts.length;
          const r = 12 + f * 34;
          ctx.fillStyle = `rgba(10,20,38,${0.85})`;
          ctx.beginPath();
          ctx.arc(pts[i].x, pts[i].y, r, 0, TAU);
          ctx.fill();
          if (i % 5 === 0) {
            ctx.fillStyle = 'rgba(90,140,255,0.22)';
            const a = Math.atan2(pts[i - 1].y - pts[i].y, pts[i - 1].x - pts[i].x) + Math.PI / 2;
            ctx.beginPath();
            ctx.moveTo(pts[i].x, pts[i].y);
            ctx.lineTo(pts[i].x + Math.cos(a) * r * 2.2, pts[i].y + Math.sin(a) * r * 2.2);
            ctx.lineTo(pts[i].x - Math.cos(a) * r * 0.5, pts[i].y - Math.sin(a) * r * 0.5);
            ctx.closePath();
            ctx.fill();
          }
        }
        const hd = pts[0], nx = pts[1] || hd;
        const ha = Math.atan2(hd.y - nx.y, hd.x - nx.x);
        ctx.save();
        ctx.translate(hd.x, hd.y);
        ctx.rotate(ha);
        ctx.fillStyle = '#0c1830';
        ctx.beginPath();
        ctx.ellipse(14, 0, 46, 30, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#0a1426';
        ctx.beginPath();
        ctx.moveTo(30, 8);
        ctx.quadraticCurveTo(58, 20, 62, 4);
        ctx.quadraticCurveTo(48, 16, 30, 18);
        ctx.fill();
        ctx.globalCompositeOperation = 'lighter';
        for (const ey of [-10, 10]) {
          const eg = ctx.createRadialGradient(34, ey, 1, 34, ey, 12);
          eg.addColorStop(0, 'rgba(121,180,255,0.9)');
          eg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = eg;
          ctx.beginPath();
          ctx.arc(34, ey, 12, 0, TAU);
          ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
        ctx.restore();
        break;
      }
    }
    ctx.restore();
    if (e.revealedUntil > t && e.species !== 'leviathan') {
      this.revealMarker(ctx, sx, sy, e.def.size + 10, 'rgba(121,217,228,0.5)');
    }
    if (e.species === 'leviathan' && e.revealedUntil > t) {
      this.revealMarker(ctx, sx, sy, 70, 'rgba(90,140,255,0.6)');
    }
  }

  submarine(ctx, cam, vw, vh) {
    const g = this.game, p = g.physics.player;
    if (!p) return;
    const sx = p.x + vw / 2 - cam.x, sy = p.y + vh / 2 - cam.y;
    const t = g.time;

    if (p.lightsOn) {
      const range = g.stats.lightRange;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(p.face);
      ctx.globalCompositeOperation = 'lighter';
      const cone = ctx.createLinearGradient(0, 0, range, 0);
      cone.addColorStop(0, 'rgba(225,250,255,0.14)');
      cone.addColorStop(1, 'rgba(225,250,255,0)');
      ctx.fillStyle = cone;
      const spread = 0.4 + g.upgrades.lights * 0.05;
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.arc(14, 0, range, -spread, spread);
      ctx.closePath();
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.restore();
    }

    if (p.armAnim > 0 && p.collectTarget) {
      const tx = p.collectTarget.x + vw / 2 - cam.x, ty = p.collectTarget.y + vh / 2 - cam.y;
      const mx = (sx + tx) / 2, my = (sy + ty) / 2 - 14;
      ctx.strokeStyle = '#3f8ba0';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx, sy + 8);
      ctx.quadraticCurveTo(mx, my, tx, ty);
      ctx.stroke();
      ctx.strokeStyle = '#79d9e4';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tx, ty, 8, 0.3, Math.PI - 0.3);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(p.tilt);
    if (p.invuln > 0 && Math.sin(t * 30) > 0) ctx.globalAlpha = 0.55;

    const hull = ctx.createLinearGradient(0, -14, 0, 14);
    hull.addColorStop(0, '#3f8ba0');
    hull.addColorStop(0.45, '#1f5f78');
    hull.addColorStop(1, '#142C48');
    ctx.fillStyle = hull;
    ctx.beginPath();
    ctx.roundRect(-26, -12, 52, 24, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(225,250,255,0.25)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#1f4a66';
    ctx.beginPath();
    ctx.moveTo(-6, -12); ctx.lineTo(2, -20); ctx.lineTo(8, -12);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(-18, 12, 30, 4, 2);
    ctx.fill();

    const glass = ctx.createRadialGradient(16, -3, 1, 15, 0, 12);
    glass.addColorStop(0, 'rgba(225,250,255,0.85)');
    glass.addColorStop(0.5, 'rgba(121,217,228,0.4)');
    glass.addColorStop(1, 'rgba(20,44,72,0.2)');
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.arc(15, 0, 10, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(225,250,255,0.5)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(15, 0, 7, -2.4, -1.2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,220,160,0.5)';
    ctx.beginPath();
    ctx.arc(13, 2, 2.4, 0, TAU);
    ctx.fill();

    ctx.fillStyle = '#0e2236';
    ctx.beginPath();
    ctx.roundRect(-32, -8, 8, 6, 2);
    ctx.roundRect(-32, 2, 8, 6, 2);
    ctx.fill();
    const thr = clamp(p.throttle, 0, 1.6);
    if (thr > 0.1) {
      ctx.globalCompositeOperation = 'lighter';
      const flame = p.turboOn ? 'rgba(121,217,228,' : 'rgba(160,220,235,';
      const len = 6 + thr * (p.turboOn ? 20 : 11) + Math.random() * 4;
      for (const ny of [-5, 5]) {
        const fg = ctx.createLinearGradient(-32, ny, -32 - len, ny);
        fg.addColorStop(0, flame + '0.8)');
        fg.addColorStop(1, flame + '0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.moveTo(-32, ny - 3);
        ctx.lineTo(-32 - len, ny);
        ctx.lineTo(-32, ny + 3);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    ctx.fillStyle = p.lightsOn ? 'rgba(225,250,255,0.95)' : 'rgba(225,250,255,0.3)';
    ctx.beginPath();
    ctx.arc(25, -4, 2.6, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = 'rgba(121,217,228,0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-14, -6); ctx.lineTo(4, -6);
    ctx.moveTo(-14, 6); ctx.lineTo(4, 6);
    ctx.stroke();
    ctx.restore();
  }

  sonarRing(ctx, cam, vw, vh) {
    const p = this.game.physics.player;
    if (!p || !p.pulse) return;
    const sx = p.pulse.x + vw / 2 - cam.x, sy = p.pulse.y + vh / 2 - cam.y;
    const f = 1 - p.pulse.r / p.pulse.max;
    ctx.strokeStyle = `rgba(121,217,228,${0.55 * f})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(sx, sy, p.pulse.r, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = `rgba(225,250,255,${0.2 * f})`;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(0, p.pulse.r - 8), 0, TAU);
    ctx.stroke();
  }

  postFx(ctx, cam, vw, vh) {
    const vig = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.35, vw / 2, vh / 2, Math.max(vw, vh) * 0.75);
    vig.addColorStop(0, 'rgba(2,6,16,0)');
    vig.addColorStop(1, 'rgba(2,6,16,0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, vw, vh);

    const flash = this.game.ui.damageFlash;
    if (flash > 0) {
      const dg = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.3, vw / 2, vh / 2, Math.max(vw, vh) * 0.7);
      dg.addColorStop(0, 'rgba(255,60,60,0)');
      dg.addColorStop(1, `rgba(255,60,60,${0.35 * flash})`);
      ctx.fillStyle = dg;
      ctx.fillRect(0, 0, vw, vh);
    }
    if (this.game.pressureOver) {
      const pulse = (Math.sin(this.game.time * 4) + 1) / 2;
      ctx.strokeStyle = `rgba(255,122,122,${0.12 + pulse * 0.12})`;
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, vw - 6, vh - 6);
    }
  }
}