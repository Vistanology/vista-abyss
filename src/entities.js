class EntityManager {
  constructor(game) {
    this.game = game;
    this.active = [];
    this.spawnedChunks = new Set();
    this.leviathan = null;
    this.scanTimer = 0;
    this.callTimer = 0;
  }

  reset() {
    this.active = [];
    this.spawnedChunks.clear();
    this.leviathan = null;
  }

  makeCreature(desc) {
    const def = SPECIES[desc.species];
    const rng = mulberry32(desc.seed);
    const e = {
      species: desc.species,
      x: desc.x, y: desc.y, vx: 0, vy: 0,
      homeX: desc.x, homeY: desc.y,
      state: 'patrol', timer: rng() * 3, phase: rng() * TAU,
      attackCd: 0, revealedUntil: 0,
      targetX: desc.x, targetY: desc.y,
      rng, def, trail: [], trailAcc: 0,
      wpIndex: 0,
    };
    if (desc.species === 'glowfish') {
      e.members = [];
      for (let i = 0; i < desc.count; i++) {
        e.members.push({
          x: desc.x + (rng() - 0.5) * 80, y: desc.y + (rng() - 0.5) * 50,
          vx: 0, vy: 0, ox: (rng() - 0.5) * 70, oy: (rng() - 0.5) * 44,
          phase: rng() * TAU,
        });
      }
    }
    return e;
  }

  syncActivation(cam) {
    const g = this.game;
    const R = 1150, DESPAWN = 1750;
    const x0 = Math.floor((cam.x - R) / CFG.CHUNK), x1 = Math.floor((cam.x + R) / CFG.CHUNK);
    const y0 = Math.floor((cam.y - R) / CFG.CHUNK), y1 = Math.floor((cam.y + R) / CFG.CHUNK);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const key = cx + ',' + cy;
        if (this.spawnedChunks.has(key)) continue;
        this.spawnedChunks.add(key);
        const c = g.chunks.get(cx, cy);
        for (const desc of c.creatures) this.active.push(this.makeCreature(desc));
      }
    }
    for (let i = this.active.length - 1; i >= 0; i--) {
      const e = this.active[i];
      if (e.species === 'leviathan') continue;
      if (dist2(e.homeX, e.homeY, cam.x, cam.y) > DESPAWN * DESPAWN) {
        this.spawnedChunks.delete(Math.floor(e.homeX / CFG.CHUNK) + ',' + Math.floor(e.homeY / CFG.CHUNK));
        this.active.splice(i, 1);
      }
    }
    if (this.spawnedChunks.size > 160) {
      for (const key of this.spawnedChunks) {
        const [cx, cy] = key.split(',').map(Number);
        if (dist2(cx * CFG.CHUNK, cy * CFG.CHUNK, cam.x, cam.y) > DESPAWN * DESPAWN) this.spawnedChunks.delete(key);
      }
    }
    this.updateLeviathanSpawn(cam);
  }

  updateLeviathanSpawn(cam) {
    const g = this.game;
    const depthM = cam.y / CFG.METER;
    if (depthM > 1500 && !this.leviathan) {
      const e = this.makeCreature({
        species: 'leviathan',
        x: clamp(cam.x + 1600, -2200, 2200), y: clamp(cam.y - 200, 16000, 31000),
        seed: Math.floor(g.seed * 7 + 13),
      });
      e.waypoints = [{ x: -2000, y: 21500 }, { x: 2000, y: 24500 }, { x: 0, y: 28500 }, { x: -1600, y: 31500 }];
      this.leviathan = e;
      this.active.push(e);
      g.audio.moan();
      g.ui.notify('Algo vasto se move nas profundezas.', 'warning');
    } else if (depthM < 1300 && this.leviathan) {
      const i = this.active.indexOf(this.leviathan);
      if (i >= 0) this.active.splice(i, 1);
      this.leviathan = null;
    }
  }

  update(dt) {
    const g = this.game;
    const threat = g.state === 'playing' ? g.physics.player : null;
    this.scanTimer -= dt;
    if (this.scanTimer <= 0) {
      this.scanTimer = 0.25;
      this.syncActivation(g.camera);
    }
    this.callTimer -= dt;
    for (const e of this.active) {
      e.phase += dt * 3;
      e.attackCd = Math.max(0, e.attackCd - dt);
      this.behavior(e, dt, threat);
      if (threat && e.def.damage > 0) this.contact(e, threat);
      if (e.species === 'leviathan') {
        e.trailAcc += dt;
        if (e.trailAcc > 0.05) {
          e.trailAcc = 0;
          e.trail.push({ x: e.x, y: e.y });
          if (e.trail.length > 46) e.trail.shift();
        }
      }
    }
    if (this.callTimer <= 0 && threat) {
      this.callTimer = 6 + Math.random() * 8;
      if (this.active.some((e) => e.def.damage > 0 && dist2(e.x, e.y, threat.x, threat.y) < 900 * 900)) {
        g.audio.creatureCall();
      }
    }
  }

  behavior(e, dt, threat) {
    const sp = e.def.speed;
    const steer = (tx, ty, speed, rate = 3) => {
      const dx = tx - e.x, dy = ty - e.y;
      const d = Math.hypot(dx, dy) || 1;
      e.vx = lerp(e.vx, (dx / d) * speed, 1 - Math.exp(-rate * dt));
      e.vy = lerp(e.vy, (dy / d) * speed, 1 - Math.exp(-rate * dt));
    };
    const wander = (cx, cy, radius, speed) => {
      e.timer -= dt;
      if (e.timer <= 0) {
        e.timer = 2 + e.rng() * 3;
        const a = e.rng() * TAU;
        e.targetX = cx + Math.cos(a) * radius * e.rng();
        e.targetY = cy + Math.sin(a) * radius * e.rng() * 0.6;
      }
      steer(e.targetX, e.targetY, speed, 1.6);
    };
    const distT = threat ? Math.hypot(threat.x - e.x, threat.y - e.y) : Infinity;
    const move = () => { e.x += e.vx * dt; e.y += e.vy * dt; };

    switch (e.species) {
      case 'glowfish': {
        wander(e.homeX, e.homeY, 220, sp * 0.5);
        if (threat && distT < 150) {
          const a = Math.atan2(e.y - threat.y, e.x - threat.x);
          e.targetX = e.x + Math.cos(a) * 260;
          e.targetY = e.y + Math.sin(a) * 260;
          steer(e.targetX, e.targetY, sp * 1.6, 4);
        }
        move();
        for (const m of e.members) {
          const tx = e.x + m.ox + Math.sin(e.phase + m.phase) * 12;
          const ty = e.y + m.oy + Math.cos(e.phase * 0.8 + m.phase) * 8;
          m.vx = lerp(m.vx, (tx - m.x) * 3.2, 1 - Math.exp(-5 * dt));
          m.vy = lerp(m.vy, (ty - m.y) * 3.2, 1 - Math.exp(-5 * dt));
          m.x += m.vx * dt;
          m.y += m.vy * dt;
        }
        return;
      }
      case 'manta': {
        if (e.state === 'patrol') {
          wander(e.homeX, e.homeY, 300, sp * 0.6);
          if (threat && distT < 420) { e.state = 'approach'; e.timer = 6; }
        } else if (e.state === 'approach') {
          steer(threat.x, threat.y, sp, 1.4);
          if (distT < 140 || e.timer <= 0) { e.state = 'circle'; e.timer = 4; }
          e.timer -= dt;
          if (threat && threat.turboOn) { e.state = 'retreat'; e.timer = 3; }
        } else if (e.state === 'circle') {
          e.timer -= dt;
          const a = Math.atan2(e.y - threat.y, e.x - threat.x) + dt * 0.9;
          steer(threat.x + Math.cos(a) * 150, threat.y + Math.sin(a) * 150, sp, 2);
          if (e.timer <= 0 || threat.turboOn) { e.state = 'retreat'; e.timer = 3; }
        } else {
          e.timer -= dt;
          steer(e.homeX, e.homeY, sp * 1.2, 2);
          if (e.timer <= 0) e.state = 'patrol';
        }
        move();
        return;
      }
      case 'jelly': {
        e.timer -= dt;
        let flee = false;
        if (threat && threat.lightsOn) {
          const aTo = Math.atan2(threat.y - e.y, threat.x - e.x);
          const aFace = threat.face;
          let diff = Math.abs(((aTo - aFace + Math.PI) % TAU) - Math.PI);
          if (distT < this.game.stats.lightRange && diff < 0.55) flee = true;
        }
        if (flee) {
          const a = Math.atan2(e.y - threat.y, e.x - threat.x);
          steer(e.x + Math.cos(a) * 200, e.y + Math.sin(a) * 200, sp * 2.4, 2);
        } else {
          steer(e.homeX + Math.sin(e.phase * 0.3) * 60, e.homeY + Math.sin(e.phase * 0.22) * 90, sp * 0.5, 0.8);
        }
        move();
        return;
      }
      case 'moray': {
        if (e.state === 'patrol') {
          wander(e.homeX, e.homeY, 170, sp * 0.35);
          if (threat && distT < 270) {
            e.state = 'telegraph'; e.timer = 0.7;
            this.game.audio.creatureCall();
          }
        } else if (e.state === 'telegraph') {
          e.timer -= dt;
          e.vx *= 0.8; e.vy *= 0.8;
          if (e.timer <= 0) {
            e.state = 'lunge'; e.timer = 0.65;
            e.targetX = threat.x; e.targetY = threat.y;
          }
        } else if (e.state === 'lunge') {
          e.timer -= dt;
          steer(e.targetX, e.targetY, sp * 2.6, 6);
          if (e.timer <= 0) { e.state = 'return'; e.timer = 2.5; }
        } else {
          e.timer -= dt;
          steer(e.homeX, e.homeY, sp * 0.8, 2);
          if (e.timer <= 0 || distT > 420) e.state = 'patrol';
        }
        move();
        return;
      }
      case 'sentinel': {
        if (e.state === 'patrol') {
          wander(e.homeX, e.homeY, 240, sp * 0.5);
          if (threat && distT < 320) { e.state = 'telegraph'; e.timer = 0.45; }
        } else if (e.state === 'telegraph') {
          e.timer -= dt;
          e.vx *= 0.85; e.vy *= 0.85;
          if (e.timer <= 0) { e.state = 'chase'; e.timer = 4; }
        } else if (e.state === 'chase') {
          e.timer -= dt;
          steer(threat.x, threat.y, sp * 1.3, 2.4);
          if (e.timer <= 0 || distT > 560) { e.state = 'return'; e.timer = 3; }
        } else {
          e.timer -= dt;
          steer(e.homeX, e.homeY, sp, 2);
          if (e.timer <= 0) e.state = 'patrol';
        }
        move();
        return;
      }
      case 'angler': {
        if (e.state === 'patrol') {
          wander(e.homeX, e.homeY, 320, sp * 0.3);
          const detect = threat && (distT < 420 || (threat.lightsOn && distT < 620));
          if (detect) {
            e.state = 'telegraph'; e.timer = 1.0;
            this.game.audio.roar();
          }
        } else if (e.state === 'telegraph') {
          e.timer -= dt;
          e.vx *= 0.86; e.vy *= 0.86;
          if (e.timer <= 0) { e.state = 'chase'; e.timer = 4.5; }
        } else if (e.state === 'chase') {
          e.timer -= dt;
          steer(threat.x, threat.y, sp * 1.4, 2.2);
          if (e.timer <= 0 || distT > 760) { e.state = 'retreat'; e.timer = 3; }
        } else {
          e.timer -= dt;
          steer(e.homeX, e.homeY, sp * 0.7, 1.6);
          if (e.timer <= 0) e.state = 'patrol';
        }
        move();
        return;
      }
      case 'leviathan': {
        if (e.state === 'patrol' || !e.state) {
          const wp = e.waypoints[e.wpIndex];
          steer(wp.x, wp.y, sp * 0.6, 0.8);
          if (dist2(e.x, e.y, wp.x, wp.y) < 300 * 300) e.wpIndex = (e.wpIndex + 1) % e.waypoints.length;
          if (threat && distT < 400) {
            e.state = 'chase'; e.timer = 6;
            this.game.audio.moan();
            this.game.camera.addShake(6);
          }
        } else {
          e.timer -= dt;
          steer(threat.x, threat.y, sp * 1.35, 1.1);
          if (e.timer <= 0 || distT > 900) e.state = 'patrol';
        }
        move();
        if (this.callTimer <= 0 && threat && distT < 1400) this.game.audio.moan();
        return;
      }
    }
  }

  contact(e, p) {
    const g = this.game;
    const rr = e.def.size + CFG.SUB_RADIUS;
    if (e.attackCd > 0 || p.invuln > 0) return;
    if (dist2(e.x, e.y, p.x, p.y) > rr * rr) return;
    e.attackCd = 1.3;
    p.invuln = 0.6;
    g.physics.damage(e.def.damage, 'creature');
    const a = Math.atan2(p.y - e.y, p.x - e.x);
    const kb = e.species === 'leviathan' ? 420 : 220;
    p.vx += Math.cos(a) * kb;
    p.vy += Math.sin(a) * kb;
    g.particles.impact(p.x, p.y);
    if (e.species === 'leviathan') g.ui.notify('O Arauto atingiu o submarino!', 'warning');
  }

  sonarReveal(pulse) {
    const g = this.game;
    let scanned = 0;
    for (const e of this.active) {
      if (dist2(e.x, e.y, pulse.x, pulse.y) < pulse.max * pulse.max) {
        e.revealedUntil = g.time + 5;
        scanned++;
        if (!g.discoveries.species.includes(e.species)) {
          g.discoveries.species.push(e.species);
          g.ui.notify(`Espécie registrada: ${e.def.name}.`, 'success');
        }
      }
    }
    if (scanned > 0) {
      g.counters.scans += scanned;
      g.audio.scan();
    }
  }

  forNodesNear(x, y, r, fn) {
    const g = this.game;
    const x0 = Math.floor((x - r) / CFG.CHUNK), x1 = Math.floor((x + r) / CFG.CHUNK);
    const y0 = Math.floor((y - r) / CFG.CHUNK), y1 = Math.floor((y + r) / CFG.CHUNK);
    const now = g.time;
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const c = g.chunks.get(cx, cy);
        for (const node of c.resources) {
          const respawn = g.collected.get(node.id);
          if (respawn && respawn > now) continue;
          if (dist2(node.x, node.y, x, y) < r * r) fn(node);
        }
      }
    }
  }
}