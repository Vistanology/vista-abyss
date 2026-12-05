class PerformanceManager {
  constructor(game) {
    this.game = game;
    this.resScale = 1;
    this.samples = [];
    this.cooldown = 0;
    this.frames = 0;
  }

  update(dt) {
    this.samples.push(dt);
    if (this.samples.length > 90) this.samples.shift();
    this.cooldown -= dt;
    this.frames++;
    if (this.frames % 60 !== 0 || this.cooldown > 0 || this.samples.length < 60) return;
    const avg = this.samples.reduce((a, b) => a + b, 0) / this.samples.length;
    if (avg > 0.024 && this.resScale > 0.6) {
      this.resScale = Math.max(0.6, this.resScale * 0.85);
      this.game.renderer.resize();
      this.cooldown = 3;
    } else if (avg < 0.015 && this.resScale < 1) {
      this.resScale = Math.min(1, this.resScale * 1.12);
      this.game.renderer.resize();
      this.cooldown = 3;
    }
  }
}

class GameEngine {
  constructor() {
    this.state = 'title';
    this.settings = { quality: 'balanced', music: 0.7, sfx: 0.8 };
    this.seed = Math.floor(Math.random() * 1e9);
    this.time = 0;
    this.playtime = 0;
    this.autosaveAcc = 0;
    this.accumulator = 0;
    this.lastTs = 0;
    this.pressureOver = false;
    this.collected = new Map();
    this.upgrades = this.freshUpgrades();
    this.cargo = {};
    this.storage = {};
    this.missionIndex = 0;
    this.flags = { originReached: false, won: false };
    this.counters = this.freshCounters();
    this.discoveries = { biomes: [], species: [], artifacts: [] };
    this.stats = {};

    this.save = new SaveSystem();
    this.audio = new AudioEngine();
    this.perf = new PerformanceManager(this);
    this.input = new InputManager(this);
    this.chunks = new ChunkManager(this);
    this.physics = new PhysicsSystem(this);
    this.entities = new EntityManager(this);
    this.particles = new ParticleSystem(this);
    this.lighting = new LightingSystem(this);
    this.camera = new CameraSystem();
    this.renderer = new Renderer(this);
    this.ui = new UIManager(this);
    this.inventory = new InventorySystem(this);
    this.crafting = new CraftingSystem(this);
    this.missions = new MissionSystem(this);
    this.progression = new ProgressionSystem(this);
    this.recalcStats();
  }

  freshCounters() {
    return { moved: 0, maxDepth: 0, titanium: 0, quartz: 0, scans: 0, artifacts: 0, docks: 0, crafted: 0 };
  }

  init() {
    this.loadSettings();
    this.audio.setVolumes(this.settings.music, this.settings.sfx);
    this.ui.bind();
    this.chunks.reset(this.seed);
    this.ui.syncScreens('title');
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.audio.suspend();
        if (this.state === 'playing') this.setState('paused');
        this.saveGame();
      } else {
        this.audio.resume();
        this.lastTs = performance.now();
      }
    });
    window.addEventListener('pagehide', () => this.saveGame());
    this.lastTs = performance.now();
    requestAnimationFrame((ts) => this.frame(ts));
  }

  loadSettings() {
    try {
      const raw = localStorage.getItem('vista-abyss.settings');
      if (raw) {
        const s = JSON.parse(raw);
        if (QUALITY[s.quality]) this.settings.quality = s.quality;
        if (Number.isFinite(s.music)) this.settings.music = clamp(s.music, 0, 1);
        if (Number.isFinite(s.sfx)) this.settings.sfx = clamp(s.sfx, 0, 1);
      }
    } catch { /* defaults */ }
  }

  saveSettings() {
    try { localStorage.setItem('vista-abyss.settings', JSON.stringify(this.settings)); } catch { /* ignore */ }
  }

  setQuality(q) {
    if (!QUALITY[q]) return;
    this.settings.quality = q;
    this.renderer.resize();
    this.particles.resize();
    this.saveSettings();
    this.ui.notify(`Qualidade: ${q.toUpperCase()}.`, 'info');
  }

  freshUpgrades() {
    const u = {};
    for (const up of UPGRADES) u[up.id] = 0;
    return u;
  }

  recalcStats() {
    const u = this.upgrades;
    const lvl = (id) => u[id] || 0;
    this.stats = {
      maxHull: 100 + 30 * lvl('hull'),
      maxEnergy: 100 + 40 * lvl('battery'),
      maxO2: 100 + 15 * lvl('o2'),
      accel: 420 * (1 + 0.18 * lvl('thruster')),
      maxSpeed: 240 * (1 + 0.18 * lvl('thruster')),
      sonarRange: 600 + 250 * lvl('sonar'),
      sonarCd: 6 - lvl('sonar'),
      lightRange: 420 + 160 * lvl('lights'),
      collectRadius: 70 + 25 * lvl('collector'),
      collectTime: 0.6 - 0.12 * lvl('collector'),
      capacity: 20 + 12 * lvl('storage'),
      o2Drain: 0.35 * (1 - 0.18 * lvl('o2')),
      pressureRating: 200 + [0, 400, 1200, 2400][lvl('hull')] + [0, 400, 900, 1600][lvl('dampener')],
      pressureDmgMult: 1 - 0.25 * lvl('dampener'),
    };
  }

  setState(s) {
    this.state = s;
    this.ui.syncScreens(s);
    if (s === 'playing') this.audio.resume();
    if (s !== 'playing') this.audio.setThrottle(0);
  }

  newGame() {
    this.seed = Math.floor(Math.random() * 1e9);
    this.upgrades = this.freshUpgrades();
    this.cargo = {};
    this.storage = {};
    this.missionIndex = 0;
    this.flags = { originReached: false, won: false };
    this.counters = this.freshCounters();
    this.discoveries = { biomes: [], species: [], artifacts: [] };
    this.collected.clear();
    this.playtime = 0;
    this.recalcStats();
    this.chunks.reset(this.seed);
    this.entities.reset();
    const p = this.physics.createPlayer(CFG.STATION.dockX + 70, CFG.STATION.dockY);
    p.energy = this.stats.maxEnergy;
    p.o2 = this.stats.maxO2;
    p.hull = this.stats.maxHull;
    this.camera.x = p.x;
    this.camera.y = p.y;
    this.setState('playing');
    this.saveGame();
    this.ui.notify('Expedição iniciada. Calibre os propulsores.', 'info');
    this.ui.notify('Siga o objetivo no canto superior direito.', 'info');
  }

  continueGame() {
    let data = this.save.load();
    if (this.save.corruptRecovered) {
      this.ui.notify('Save corrompido foi isolado. Nova expedição iniciada.', 'warning');
      this.newGame();
      return;
    }
    if (!data) { this.newGame(); return; }
    data = this.save.sanitize(data);
    this.seed = data.seed;
    this.upgrades = { ...this.freshUpgrades(), ...data.upgrades };
    this.cargo = data.cargo;
    this.storage = data.storage;
    this.missionIndex = data.missionIndex;
    this.counters = { ...this.freshCounters(), ...data.counters };
    this.discoveries = { biomes: [], species: [], artifacts: [], ...data.discoveries };
    this.flags = { originReached: false, won: false, ...data.flags };
    this.playtime = Number.isFinite(data.playtime) ? data.playtime : 0;
    this.collected.clear();
    if (Array.isArray(data.collected)) {
      for (const [id, t] of data.collected) {
        if (typeof id === 'string' && Number.isFinite(t)) this.collected.set(id, t);
      }
    }
    this.recalcStats();
    this.chunks.reset(this.seed);
    this.entities.reset();
    const p = this.physics.createPlayer(data.player.x, data.player.y);
    p.energy = clamp(Number(data.player.energy) || this.stats.maxEnergy, 0, this.stats.maxEnergy);
    p.o2 = clamp(Number(data.player.o2) || this.stats.maxO2, 0, this.stats.maxO2);
    p.hull = clamp(Number(data.player.hull) || this.stats.maxHull, 1, this.stats.maxHull);
    p.lightsOn = !!data.player.lightsOn;
    this.camera.x = p.x;
    this.camera.y = p.y;
    this.setState('playing');
    this.ui.notify('Expedição retomada.', 'success');
  }

  saveGame() {
    if (this.state === 'title' || !this.physics.player) return;
    const p = this.physics.player;
    const now = this.time;
    const collected = [];
    for (const [id, t] of this.collected) {
      if (t > now) collected.push([id, t]);
      else this.collected.delete(id);
    }
    const ok = this.save.save({
      version: 1,
      seed: this.seed,
      player: { x: p.x, y: p.y, energy: p.energy, o2: p.o2, hull: p.hull, lightsOn: p.lightsOn },
      upgrades: this.upgrades,
      cargo: this.cargo,
      storage: this.storage,
      missionIndex: this.missionIndex,
      counters: this.counters,
      discoveries: this.discoveries,
      flags: this.flags,
      collected,
      playtime: this.playtime,
      settings: this.settings,
    });
    if (!ok && this.save.available) this.ui.notify('Não foi possível salvar (armazenamento cheio).', 'warning');
  }

  dock() {
    const p = this.physics.player;
    p.x = CFG.STATION.dockX + 30;
    p.y = CFG.STATION.dockY;
    p.vx = 0;
    p.vy = 0;
    this.counters.docks++;
    this.audio.dock();
    this.setState('docked');
    this.saveGame();
  }

  undock() {
    const p = this.physics.player;
    p.x = CFG.STATION.dockX + 70;
    p.vx = 60;
    this.setState('playing');
    this.audio.dock();
  }

  toggleLights() {
    const p = this.physics.player;
    if (!p || this.state !== 'playing') return;
    if (p.energy <= 0) { this.audio.denied(); return; }
    p.lightsOn = !p.lightsOn;
    this.audio.click();
    document.querySelector('.tbtn[data-action="lights"]')?.classList.toggle('latched', p.lightsOn);
  }

  collectNode(node) {
    const added = this.inventory.add(node.type, node.amount);
    if (added <= 0) return;
    this.collected.set(node.id, this.time + CFG.RESPAWN_TIME);
    const p = this.physics.player;
    if (node.type === 'energy') p.energy = clamp(p.energy + 12 * added, 0, this.stats.maxEnergy);
    if (node.type === 'biomass') p.o2 = clamp(p.o2 + 8 * added, 0, this.stats.maxO2);
    if (node.type === 'titanium') this.counters.titanium += added;
    if (node.type === 'quartz') this.counters.quartz += added;
    if (node.type === 'artifact') {
      this.counters.artifacts += added;
      this.progression.registerArtifact();
    }
    this.particles.collect(node.x, node.y, RESOURCES[node.type].glow || RESOURCES[node.type].color);
    this.audio.collect();
  }

  onDeath(cause) {
    if (this.state !== 'playing') return;
    this.audio.damage();
    this.audio.moan();
    this.camera.addShake(14);
    this.ui.showDefeat(cause);
    this.setState('dead');
  }

  respawn() {
    const p = this.physics.player;
    p.x = CFG.STATION.dockX + 30;
    p.y = CFG.STATION.dockY;
    p.vx = 0; p.vy = 0;
    p.hull = this.stats.maxHull * 0.6;
    p.energy = this.stats.maxEnergy;
    p.o2 = this.stats.maxO2;
    p.invuln = 2;
    for (const type of Object.keys(this.cargo)) {
      this.cargo[type] = Math.floor(this.cargo[type] * 0.6);
      if (!this.cargo[type]) delete this.cargo[type];
    }
    this.setState('docked');
    this.ui.notify('Submarino recuperado. 40% da carga foi perdida.', 'warning');
    this.saveGame();
  }

  onVictory() {
    this.flags.won = true;
    this.audio.victory();
    this.ui.showVictory();
    this.setState('win');
    this.saveGame();
  }

  handleEdges() {
    const inp = this.input;
    const settingsOpen = !this.ui.el['screen-settings'].classList.contains('hidden');
    if (inp.consume('pause')) {
      if (settingsOpen) this.ui.closeSettings();
      else if (this.state === 'playing') this.setState('paused');
      else if (this.state === 'paused' || this.state === 'inventory') this.setState('playing');
      else if (this.state === 'docked') this.undock();
    }
    if (settingsOpen) return;
    if (inp.consume('inventory')) {
      if (this.state === 'playing') this.setState('inventory');
      else if (this.state === 'inventory') this.setState('playing');
    }
    if (this.state === 'playing') {
      if (inp.consume('sonar')) this.physics.fireSonar();
      if (inp.consume('lights')) this.toggleLights();
      if (inp.consume('interact')) {
        const p = this.physics.player;
        const S = CFG.STATION;
        if (dist2(p.x, p.y, S.dockX, S.dockY) < S.radius * S.radius) this.dock();
        else if (this.missionIndex === MISSIONS.length - 1 && dist2(p.x, p.y, CFG.ORIGIN.x, CFG.ORIGIN.y) < CFG.ORIGIN.radius * CFG.ORIGIN.radius) {
          this.flags.originReached = true;
        }
      }
    }
    if (this.state === 'title' && inp.consume('confirm')) {
      if (this.save.hasSave()) this.continueGame();
      else this.newGame();
    }
  }

  simStep(dt) {
    this.physics.update(dt);
    if (this.state !== 'playing') return;
    this.entities.update(dt);
    this.missions.update();
    this.progression.checkBiome(this.physics.player.y / CFG.METER);
    this.playtime += dt;
    this.autosaveAcc += dt;
    if (this.autosaveAcc > 30) {
      this.autosaveAcc = 0;
      this.saveGame();
    }
  }

  frame(ts) {
    requestAnimationFrame((t) => this.frame(t));
    const dtRaw = clamp((ts - this.lastTs) / 1000, 0, 0.05);
    this.lastTs = ts;
    if (document.hidden) return;
    this.perf.update(dtRaw);
    this.handleEdges();

    const animate = this.state === 'playing' || this.state === 'title' || this.state === 'docked' || this.state === 'win';
    if (animate) this.time += dtRaw;

    if (this.state === 'playing') {
      this.accumulator += dtRaw;
      let steps = 0;
      while (this.accumulator >= CFG.SIM_STEP && steps < 4) {
        this.simStep(CFG.SIM_STEP);
        this.accumulator -= CFG.SIM_STEP;
        steps++;
        if (this.state !== 'playing') { this.accumulator = 0; break; }
      }
      this.camera.follow(this.physics.player, dtRaw, this.renderer.vw, this.renderer.vh);
    } else if (this.state === 'title') {
      this.camera.drift(this.time, this.renderer.vw, this.renderer.vh);
      this.entities.update(dtRaw);
    } else if (this.state === 'docked') {
      const p = this.physics.player;
      p.energy = clamp(p.energy + 25 * dtRaw, 0, this.stats.maxEnergy);
      p.o2 = clamp(p.o2 + 25 * dtRaw, 0, this.stats.maxO2);
      this.entities.update(dtRaw);
      this.camera.follow(p, dtRaw, this.renderer.vw, this.renderer.vh);
    }

    if (animate) {
      const biome = biomeAt(this.camera.y / CFG.METER);
      this.particles.ambientSnow(dtRaw, this.camera, this.renderer.vw, this.renderer.vh, biome);
      this.particles.update(dtRaw);
      this.audio.setBiome(biome.drone, this.camera.y / CFG.METER);
    }

    this.ui.updateHUD(dtRaw);
    this.ui.updateContext();
    this.renderer.render();
    this.input.endFrame();
  }
}

try {
  const game = new GameEngine();
  game.init();
  window.VISTA = game;
} catch (err) {
  const fatal = document.getElementById('fatal');
  const msg = document.getElementById('fatal-msg');
  if (fatal) {
    fatal.classList.remove('hidden');
    if (msg) msg.textContent = String(err && err.message ? err.message : err);
  }
  console.error(err);
}