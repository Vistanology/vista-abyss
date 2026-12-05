class SaveSystem {
  constructor() {
    this.available = this.probe();
    this.corruptRecovered = false;
  }

  probe() {
    try {
      const k = '__vista_probe__';
      localStorage.setItem(k, '1');
      localStorage.removeItem(k);
      return true;
    } catch { return false; }
  }

  hasSave() {
    if (!this.available) return false;
    try { return !!localStorage.getItem(CFG.SAVE_KEY); } catch { return false; }
  }

  load() {
    if (!this.available) return null;
    let raw = null;
    try { raw = localStorage.getItem(CFG.SAVE_KEY); } catch { return null; }
    if (!raw) return null;
    try {
      const data = JSON.parse(raw);
      if (this.validate(data)) return data;
      throw new Error('schema');
    } catch {
      try {
        localStorage.setItem(CFG.SAVE_KEY + '.corrupt', raw);
        localStorage.removeItem(CFG.SAVE_KEY);
      } catch { /* storage may be full; nothing else to do */ }
      this.corruptRecovered = true;
      return null;
    }
  }

  validate(d) {
    if (!d || typeof d !== 'object' || d.version !== 1) return false;
    if (!Number.isFinite(d.seed)) return false;
    if (!d.player || !Number.isFinite(d.player.x) || !Number.isFinite(d.player.y)) return false;
    if (!d.upgrades || typeof d.upgrades !== 'object') return false;
    if (!d.cargo || typeof d.cargo !== 'object') return false;
    if (!d.storage || typeof d.storage !== 'object') return false;
    if (!Number.isInteger(d.missionIndex) || d.missionIndex < 0 || d.missionIndex > MISSIONS.length) return false;
    if (!d.counters || typeof d.counters !== 'object') return false;
    if (!d.discoveries || typeof d.discoveries !== 'object') return false;
    return true;
  }

  sanitize(d) {
    d.player.x = clamp(d.player.x, -CFG.WORLD_HALF_W, CFG.WORLD_HALF_W);
    d.player.y = clamp(d.player.y, 40, CFG.WORLD_DEPTH - 40);
    for (const u of UPGRADES) d.upgrades[u.id] = clamp(Math.floor(d.upgrades[u.id] || 0), 0, 3);
    for (const k of Object.keys(d.cargo)) {
      if (!RESOURCES[k]) { delete d.cargo[k]; continue; }
      d.cargo[k] = clamp(Math.floor(d.cargo[k] || 0), 0, 999);
      if (!d.cargo[k]) delete d.cargo[k];
    }
    for (const k of Object.keys(d.storage)) {
      if (!RESOURCES[k]) { delete d.storage[k]; continue; }
      d.storage[k] = clamp(Math.floor(d.storage[k] || 0), 0, 9999);
      if (!d.storage[k]) delete d.storage[k];
    }
    return d;
  }

  save(data) {
    if (!this.available) return false;
    try {
      localStorage.setItem(CFG.SAVE_KEY, JSON.stringify(data));
      return true;
    } catch { return false; }
  }

  clear() {
    if (!this.available) return;
    try { localStorage.removeItem(CFG.SAVE_KEY); } catch { /* ignore */ }
  }
}