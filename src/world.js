class WorldGenerator {
  constructor(seed) {
    this.seed = seed >>> 0;
  }

  halfWidthAt(depthM) {
    if (depthM < 1500) return 8600;
    if (depthM < 3000) return lerp(8600, 2400, (depthM - 1500) / 1500);
    return lerp(2400, 1900, clamp((depthM - 3000) / 400, 0, 1));
  }

  tileType(tx, ty) {
    const wx = tx * CFG.TILE + CFG.TILE / 2;
    const wy = ty * CFG.TILE + CFG.TILE / 2;
    if (ty < 0) return 1;
    if (wy > CFG.WORLD_DEPTH - 220) return 1;
    const depthM = wy / CFG.METER;
    const s = this.seed;

    const wall = this.halfWidthAt(depthM) + (noise2(wy * 0.002, 3.7, s + 5) - 0.5) * 320;
    if (Math.abs(wx) > wall) return 1;

    if (dist2(wx, wy, CFG.STATION.x, CFG.STATION.y) < 430 * 430) return 0;
    if (depthM > 2950 && dist2(wx, wy, CFG.ORIGIN.x, CFG.ORIGIN.y) < 560 * 560) return 0;

    const biome = biomeAt(depthM);
    if (biome.id === 'elysium') {
      if (depthM > 18 && fbm2(wx * 0.004, wy * 0.004, s) > 0.72) return 1;
      return 0;
    }
    if (biome.id === 'viridian') {
      if (fbm2(wx * 0.0028, wy * 0.0028, s + 11) > 0.63) return 1;
      return 0;
    }
    if (biome.id === 'atlantis') {
      const row = ((ty % 10) + 10) % 10;
      const roomX = Math.floor(tx / 6), roomY = Math.floor(ty / 10);
      if (row < 2 && hash2(roomX, roomY, s + 23) > 0.32) return 3;
      if (((tx % 8) + 8) % 8 === 0 && row >= 2 && hash2(Math.floor(tx / 8), roomY, s + 29) > 0.55) return 3;
      if (fbm2(wx * 0.005, wy * 0.005, s + 31) > 0.8) return 1;
      return 0;
    }
    if (biome.id === 'lumina') {
      if (fbm2(wx * 0.006 + 31, wy * 0.006, s + 37) > 0.8) return 2;
      if (fbm2(wx * 0.003, wy * 0.003, s + 41) > 0.74) return 1;
      return 0;
    }
    if (biome.id === 'void') {
      if (noise2(wy * 0.001, 7.7, s + 43) > 0.72 && fbm2(wx * 0.002, wy * 0.005, s + 47) > 0.6) return 1;
      if (fbm2(wx * 0.0026, wy * 0.0026, s + 53) > 0.77) return 1;
      return 0;
    }
    for (const k of [-2, -1, 1, 2]) {
      if (Math.abs(wx - k * 700) < 55 && wy > 31200 && wy < 33100) return 3;
    }
    return 0;
  }

  chunkData(cx, cy) {
    const T = CFG.TILE, N = CFG.CHUNK / T;
    const tiles = new Uint8Array(N * N);
    const decor = [];
    const glows = [];
    const rng = mulberry32((hash2(cx, cy, this.seed) * 4294967296) >>> 0);
    const depthM = (cy * CFG.CHUNK + CFG.CHUNK / 2) / CFG.METER;
    const biome = biomeAt(depthM);

    for (let ly = 0; ly < N; ly++) {
      for (let lx = 0; lx < N; lx++) {
        const tx = cx * N + lx, ty = cy * N + ly;
        const t = this.tileType(tx, ty);
        tiles[ly * N + lx] = t;
        if (!t) continue;
        const wx = tx * T + T / 2, wy = ty * T + T / 2;
        const above = ly > 0 ? tiles[(ly - 1) * N + lx] : this.tileType(tx, ty - 1);
        if (above === 0) {
          if (biome.id === 'viridian' && rng() < 0.4) {
            decor.push({ kind: 'kelp', x: wx + (rng() - 0.5) * 18, y: wy - T / 2, h: 50 + rng() * 90, phase: rng() * TAU, w: 3 + rng() * 3 });
          } else if (biome.id === 'elysium' && rng() < 0.3) {
            decor.push({ kind: 'coral', x: wx + (rng() - 0.5) * 16, y: wy - T / 2, h: 16 + rng() * 26, phase: rng() * TAU, hue: rng() });
          } else if (biome.id === 'lumina' && rng() < 0.25) {
            decor.push({ kind: 'anemone', x: wx + (rng() - 0.5) * 16, y: wy - T / 2, h: 14 + rng() * 18, phase: rng() * TAU });
          }
        }
        if (t === 2) glows.push({ x: wx, y: wy, r: 70 + rng() * 50, color: 'rgba(121,217,228,0.5)' });
      }
    }

    const resources = this.spawnResources(cx, cy, tiles, biome, rng);
    const creatures = this.spawnCreatures(cx, cy, tiles, biome, rng);
    return { cx, cy, tiles, decor, glows, resources, creatures, canvas: null, lastUse: 0 };
  }

  spawnResources(cx, cy, tiles, biome, rng) {
    const N = CFG.CHUNK / CFG.TILE, T = CFG.TILE;
    const out = [];
    const weights = biome.resources;
    const total = Object.values(weights).reduce((a, b) => a + b, 0);
    const count = Math.floor(rng() * biome.richness) + (rng() < 0.5 ? 1 : 0);
    let placed = 0;
    for (let attempt = 0; attempt < 24 && placed < count; attempt++) {
      const lx = Math.floor(rng() * N), ly = Math.floor(rng() * N);
      if (tiles[ly * N + lx] !== 0) continue;
      const wx = cx * CFG.CHUNK + lx * T + T / 2 + (rng() - 0.5) * 14;
      const wy = cy * CFG.CHUNK + ly * T + T / 2 + (rng() - 0.5) * 14;
      if (dist2(wx, wy, CFG.STATION.x, CFG.STATION.y) < 480 * 480) continue;
      if (dist2(wx, wy, CFG.ORIGIN.x, CFG.ORIGIN.y) < 400 * 400) continue;
      const nearSolid =
        (lx > 0 && tiles[ly * N + lx - 1]) || (lx < N - 1 && tiles[ly * N + lx + 1]) ||
        (ly > 0 && tiles[(ly - 1) * N + lx]) || (ly < N - 1 && tiles[(ly + 1) * N + lx]);
      let roll = rng() * total, type = null;
      for (const [k, w] of Object.entries(weights)) { roll -= w; if (roll <= 0) { type = k; break; } }
      if (!type) type = Object.keys(weights)[0];
      const floating = type === 'biomass';
      if (!nearSolid && !floating) continue;
      if (type === 'artifact' && rng() < 0.5) continue;
      out.push({
        id: `${cx}:${cy}:${placed}`,
        x: wx, y: wy, type,
        amount: type === 'artifact' ? 1 : (rng() < 0.3 ? 2 : 1),
        phase: rng() * TAU,
      });
      placed++;
    }
    return out;
  }

  spawnCreatures(cx, cy, tiles, biome, rng) {
    const out = [];
    const depthM = (cy * CFG.CHUNK) / CFG.METER;
    const findOpen = () => {
      for (let i = 0; i < 12; i++) {
        const lx = Math.floor(rng() * 16), ly = Math.floor(rng() * 16);
        if (tiles[ly * 16 + lx] === 0) {
          return { x: cx * CFG.CHUNK + lx * CFG.TILE + 16, y: cy * CFG.CHUNK + ly * CFG.TILE + 16 };
        }
      }
      return null;
    };
    const add = (species, chance, extra = {}) => {
      if (rng() >= chance) return;
      const p = findOpen();
      if (!p) return;
      if (dist2(p.x, p.y, CFG.STATION.x, CFG.STATION.y) < 600 * 600) return;
      out.push({ species, x: p.x, y: p.y, seed: Math.floor(rng() * 1e9), ...extra });
    };
    if (biome.id === 'elysium') {
      add('glowfish', 0.55, { count: 5 + Math.floor(rng() * 4) });
      add('manta', 0.14);
    } else if (biome.id === 'viridian') {
      add('glowfish', 0.35, { count: 4 + Math.floor(rng() * 4) });
      add('jelly', 0.22);
      add('moray', 0.2);
    } else if (biome.id === 'atlantis') {
      add('sentinel', 0.3);
      add('jelly', 0.1);
    } else if (biome.id === 'lumina') {
      add('jelly', 0.25);
      add('angler', 0.14);
    } else if (biome.id === 'void') {
      add('angler', 0.12);
    }
    if (depthM < 0) out.length = 0;
    return out;
  }
}

class ChunkManager {
  constructor(game) {
    this.game = game;
    this.chunks = new Map();
    this.gen = null;
  }

  reset(seed) {
    this.gen = new WorldGenerator(seed);
    this.chunks.clear();
  }

  key(cx, cy) { return cx + ',' + cy; }

  get(cx, cy) {
    const k = this.key(cx, cy);
    let c = this.chunks.get(k);
    if (!c) {
      c = this.gen.chunkData(cx, cy);
      this.chunks.set(k, c);
      this.evict();
    }
    c.lastUse = performance.now();
    return c;
  }

  evict() {
    const limit = QUALITY[this.game.settings.quality].chunkCache;
    if (this.chunks.size <= limit) return;
    const sorted = [...this.chunks.entries()].sort((a, b) => a[1].lastUse - b[1].lastUse);
    const drop = this.chunks.size - limit;
    for (let i = 0; i < drop; i++) this.chunks.delete(sorted[i][0]);
  }

  tileAtWorld(wx, wy) {
    const tx = Math.floor(wx / CFG.TILE), ty = Math.floor(wy / CFG.TILE);
    const cx = Math.floor(tx / 16), cy = Math.floor(ty / 16);
    const c = this.get(cx, cy);
    const lx = ((tx % 16) + 16) % 16, ly = ((ty % 16) + 16) % 16;
    return c.tiles[ly * 16 + lx];
  }

  isSolid(wx, wy) { return this.tileAtWorld(wx, wy) !== 0; }

  forEachVisible(cam, w, h, margin, fn) {
    const x0 = Math.floor((cam.x - w / 2 - margin) / CFG.CHUNK);
    const x1 = Math.floor((cam.x + w / 2 + margin) / CFG.CHUNK);
    const y0 = Math.floor((cam.y - h / 2 - margin) / CFG.CHUNK);
    const y1 = Math.floor((cam.y + h / 2 + margin) / CFG.CHUNK);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) fn(this.get(cx, cy));
    }
  }
}