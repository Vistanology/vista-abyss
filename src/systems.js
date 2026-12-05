class InventorySystem {
  constructor(game) {
    this.game = game;
  }

  count() {
    return Object.values(this.game.cargo).reduce((a, b) => a + b, 0);
  }

  free() {
    return this.game.stats.capacity - this.count();
  }

  add(type, n) {
    const space = this.free();
    const added = Math.min(space, n);
    if (added <= 0) return 0;
    this.game.cargo[type] = (this.game.cargo[type] || 0) + added;
    return added;
  }

  deposit(type, n) {
    const g = this.game;
    const have = g.cargo[type] || 0;
    const moved = Math.min(have, n);
    if (moved <= 0) return 0;
    g.cargo[type] = have - moved;
    if (!g.cargo[type]) delete g.cargo[type];
    g.storage[type] = (g.storage[type] || 0) + moved;
    return moved;
  }

  withdraw(type, n) {
    const g = this.game;
    const have = g.storage[type] || 0;
    const moved = Math.min(have, n, this.free());
    if (moved <= 0) return 0;
    g.storage[type] = have - moved;
    if (!g.storage[type]) delete g.storage[type];
    g.cargo[type] = (g.cargo[type] || 0) + moved;
    return moved;
  }

  depositAll() {
    let total = 0;
    for (const type of Object.keys(this.game.cargo)) total += this.deposit(type, Infinity);
    return total;
  }
}

class CraftingSystem {
  constructor(game) {
    this.game = game;
  }

  level(id) { return this.game.upgrades[id] || 0; }

  canCraft(id) {
    const g = this.game;
    const def = UPGRADES.find((u) => u.id === id);
    const lvl = this.level(id);
    if (lvl >= 3) return false;
    const cost = def.costs[lvl];
    return Object.entries(cost).every(([res, n]) => (g.storage[res] || 0) >= n);
  }

  craft(id) {
    const g = this.game;
    const def = UPGRADES.find((u) => u.id === id);
    const lvl = this.level(id);
    if (lvl >= 3 || !this.canCraft(id)) { g.audio.denied(); return false; }
    const cost = def.costs[lvl];
    for (const [res, n] of Object.entries(cost)) {
      g.storage[res] -= n;
      if (!g.storage[res]) delete g.storage[res];
    }
    g.upgrades[id] = lvl + 1;
    g.recalcStats();
    g.counters.crafted++;
    g.audio.craft();
    g.ui.notify(`${def.name} Mk${lvl + 1} instalado.`, 'success');
    g.ui.buildCraft();
    g.ui.buildStationTab();
    g.saveGame();
    return true;
  }

  repair() {
    const g = this.game;
    if ((g.storage.titanium || 0) < 2) { g.audio.denied(); g.ui.notify('Reparo requer 2 titânios no armazenamento.', 'warning'); return; }
    if (g.physics.player.hull >= g.stats.maxHull) return;
    g.storage.titanium -= 2;
    if (!g.storage.titanium) delete g.storage.titanium;
    g.physics.player.hull = g.stats.maxHull;
    g.audio.craft();
    g.ui.notify('Casco reparado.', 'success');
    g.ui.buildStationTab();
  }
}

class MissionSystem {
  constructor(game) {
    this.game = game;
  }

  current() {
    return MISSIONS[this.game.missionIndex] || null;
  }

  update() {
    const g = this.game;
    const m = this.current();
    if (!m || !m.check(g)) return;
    for (const [res, n] of Object.entries(m.reward || {})) {
      const added = g.inventory.add(res, n);
      if (added < n) g.storage[res] = (g.storage[res] || 0) + (n - added);
    }
    g.missionIndex++;
    g.audio.mission();
    g.ui.notify(`Objetivo concluído: ${m.title}.`, 'success');
    const rewardText = Object.entries(m.reward || {}).map(([r, n]) => `+${n} ${RESOURCES[r].name}`).join(', ');
    if (rewardText) g.ui.notify(`Recompensa: ${rewardText}.`, 'info');
    g.saveGame();
    if (g.missionIndex >= MISSIONS.length) g.onVictory();
  }

  progressText() {
    const m = this.current();
    return m ? m.progress(this.game) : '';
  }
}

class ProgressionSystem {
  constructor(game) {
    this.game = game;
  }

  checkBiome(depthM) {
    const g = this.game;
    const b = biomeAt(depthM);
    if (!g.discoveries.biomes.includes(b.id)) {
      g.discoveries.biomes.push(b.id);
      g.ui.notify(`${b.name} descoberto — ${LORE_BIOME_UNLOCK}`, 'lore');
      g.ui.notify(b.lore, 'lore');
      g.audio.mission();
    }
  }

  registerArtifact() {
    const g = this.game;
    const idx = Math.min(g.counters.artifacts - 1, ARTIFACT_LORE.length - 1);
    if (!g.discoveries.artifacts.includes(idx)) {
      g.discoveries.artifacts.push(idx);
      g.ui.notify(ARTIFACT_LORE[idx], 'lore');
    }
  }
}