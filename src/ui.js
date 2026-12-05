class UIManager {
  constructor(game) {
    this.game = game;
    this.damageFlash = 0;
    this.hudAcc = 0;
    this.hintText = '';
    this.settingsFrom = 'title';
    this.newConfirm = false;
    this.el = {};
    for (const id of ['hud', 'hud-depth', 'hud-biome', 'hud-mission-title', 'hud-mission-progress',
      'bar-energy', 'bar-o2', 'bar-hull', 'val-energy', 'val-o2', 'val-hull', 'val-pressure',
      'sonar-cd-fill', 'hud-hint', 'hud-warning', 'notifications', 'touch', 'interact-label',
      'screen-title', 'screen-settings', 'screen-pause', 'screen-inventory', 'screen-dock',
      'screen-defeat', 'screen-victory', 'btn-continue', 'inv-grid', 'inv-capacity',
      'tab-station', 'tab-craft', 'tab-missions', 'tab-journal', 'dock-status', 'pause-stats',
      'defeat-cause', 'victory-text', 'victory-stats', 'fatal', 'fatal-msg']) {
      this.el[id] = document.getElementById(id);
    }
  }

  bind() {
    const g = this.game;
    const on = (id, fn) => document.getElementById(id).addEventListener('click', () => { g.audio.unlock(); g.audio.click(); fn(); });

    on('btn-new', () => this.confirmNew());
    on('btn-continue', () => g.continueGame());
    on('btn-settings-title', () => this.openSettings('title'));
    on('btn-settings-pause', () => this.openSettings('pause'));
    on('btn-settings-back', () => this.closeSettings());
    on('btn-resume', () => g.setState('playing'));
    on('btn-quit', () => { g.saveGame(); g.setState('title'); });
    on('btn-inv-close', () => g.setState('playing'));
    on('btn-undock', () => g.undock());
    on('btn-save', () => { g.saveGame(); this.notify('Progresso salvo.', 'success'); });
    on('btn-respawn', () => g.respawn());
    on('btn-freeplay', () => g.setState('playing'));
    on('btn-victory-menu', () => g.setState('title'));

    document.querySelectorAll('#seg-quality button').forEach((b) => {
      b.addEventListener('click', () => {
        g.audio.click();
        g.setQuality(b.dataset.q);
        this.syncQuality();
      });
    });
    const music = document.getElementById('slider-music');
    const sfx = document.getElementById('slider-sfx');
    music.addEventListener('input', () => g.audio.setVolumes(music.value / 100, sfx.value / 100));
    sfx.addEventListener('input', () => g.audio.setVolumes(music.value / 100, sfx.value / 100));
    music.addEventListener('change', () => g.saveSettings());
    sfx.addEventListener('change', () => g.saveSettings());

    document.querySelectorAll('#dock-tabs button').forEach((b) => {
      b.addEventListener('click', () => {
        g.audio.click();
        document.querySelectorAll('#dock-tabs button').forEach((x) => x.classList.toggle('active', x === b));
        for (const t of ['station', 'craft', 'missions', 'journal']) {
          document.getElementById('tab-' + t).classList.toggle('hidden', t !== b.dataset.tab);
        }
        this.buildDockTab(b.dataset.tab);
      });
    });

    this.el['tab-craft'].addEventListener('click', (e) => {
      const btn = e.target.closest('[data-craft]');
      if (btn) g.crafting.craft(btn.dataset.craft);
    });
    this.el['tab-station'].addEventListener('click', (e) => {
      const dep = e.target.closest('[data-deposit]');
      const wit = e.target.closest('[data-withdraw]');
      const act = e.target.closest('[data-station]');
      if (dep) {
        const type = dep.dataset.deposit;
        if (type === 'all') g.inventory.depositAll();
        else g.inventory.deposit(type, g.cargo[type] || 0);
        g.audio.collect();
        this.buildStationTab();
      } else if (wit) {
        g.inventory.withdraw(wit.dataset.withdraw, 1);
        g.audio.collect();
        this.buildStationTab();
      } else if (act) {
        const p = g.physics.player;
        if (act.dataset.station === 'recharge') { p.energy = g.stats.maxEnergy; g.audio.dock(); }
        if (act.dataset.station === 'o2') { p.o2 = g.stats.maxO2; g.audio.dock(); }
        if (act.dataset.station === 'repair') g.crafting.repair();
        this.buildStationTab();
      }
    });
  }

  confirmNew() {
    const g = this.game;
    const btn = document.getElementById('btn-new');
    if (g.save.hasSave() && !this.newConfirm) {
      this.newConfirm = true;
      btn.textContent = 'Apagar save e começar?';
      setTimeout(() => { this.newConfirm = false; btn.textContent = 'Novo jogo'; }, 3500);
      return;
    }
    this.newConfirm = false;
    btn.textContent = 'Novo jogo';
    g.newGame();
  }

  syncScreens(state) {
    const map = {
      title: 'screen-title', paused: 'screen-pause', inventory: 'screen-inventory',
      docked: 'screen-dock', dead: 'screen-defeat', win: 'screen-victory',
    };
    for (const [s, id] of Object.entries(map)) {
      this.el[id].classList.toggle('hidden', s !== state);
    }
    this.el['screen-settings'].classList.add('hidden');
    const inGame = state === 'playing' || state === 'docked';
    this.el.hud.classList.toggle('hidden', !inGame && state !== 'paused' && state !== 'inventory');
    this.el.touch.classList.toggle('hidden', !(this.game.input.isTouch && state === 'playing'));
    if (state === 'title') this.el['btn-continue'].disabled = !this.game.save.hasSave();
    if (state === 'docked') {
      this.buildStationTab();
      document.querySelector('#dock-tabs button[data-tab="station"]').click();
    }
    if (state === 'paused') this.buildPauseStats();
    if (state === 'inventory') this.buildInventory();
  }

  notify(msg, type = 'info') {
    const box = this.el.notifications;
    while (box.children.length >= 3) box.removeChild(box.firstChild);
    const div = document.createElement('div');
    div.className = `note ${type}`;
    div.textContent = msg;
    box.appendChild(div);
    setTimeout(() => {
      div.classList.add('out');
      setTimeout(() => div.remove(), 550);
    }, type === 'lore' ? 6500 : 4000);
  }

  hint(text) {
    if (text === this.hintText) return;
    this.hintText = text;
    this.el['hud-hint'].textContent = text;
    this.el['hud-hint'].classList.toggle('hidden', !text);
  }

  flashDamage() { this.damageFlash = 1; }

  updateHUD(dt) {
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);
    this.hudAcc += dt;
    if (this.hudAcc < 0.1) return;
    this.hudAcc = 0;
    const g = this.game, p = g.physics.player;
    if (!p) return;
    const s = g.stats;
    const depthM = p.y / CFG.METER;
    this.el['hud-depth'].textContent = `${Math.round(depthM)} m`;
    this.el['hud-biome'].textContent = biomeAt(depthM).name;

    const setBar = (id, valId, v, max) => {
      const pct = clamp(v / max, 0, 1);
      const bar = this.el[id];
      bar.style.width = `${pct * 100}%`;
      bar.classList.toggle('low', pct <= 0.35 && pct > 0.15);
      bar.classList.toggle('critical', pct <= 0.15);
      this.el[valId].textContent = Math.round(pct * 100);
    };
    setBar('bar-energy', 'val-energy', p.energy, s.maxEnergy);
    setBar('bar-o2', 'val-o2', p.o2, s.maxO2);
    setBar('bar-hull', 'val-hull', p.hull, s.maxHull);

    const pv = this.el['val-pressure'];
    pv.textContent = `${Math.round(depthM)} / ${s.pressureRating} m`;
    pv.parentElement.classList.toggle('over', g.pressureOver);
    this.el['hud-warning'].classList.toggle('hidden', !g.pressureOver);
    this.el['sonar-cd-fill'].style.width = `${(1 - p.sonarCd / s.sonarCd) * 100}%`;

    const m = g.missions.current();
    this.el['hud-mission-title'].textContent = m ? m.title : 'Exploração livre';
    this.el['hud-mission-progress'].textContent = m ? g.missions.progressText() : '';

    if (g.state === 'docked') {
      this.el['dock-status'].textContent = `Energia ${Math.round(p.energy / s.maxEnergy * 100)}% · O₂ ${Math.round(p.o2 / s.maxO2 * 100)}% · Casco ${Math.round(p.hull / s.maxHull * 100)}%`;
    }
  }

  updateContext() {
    const g = this.game, p = g.physics.player;
    if (g.state !== 'playing' || !p) { this.hint(''); return; }
    const S = CFG.STATION;
    let label = 'E';
    if (dist2(p.x, p.y, S.dockX, S.dockY) < S.radius * S.radius) {
      this.hint('E — Atracar na Estação VISTA-1');
      label = 'Atracar';
    } else if (g.missionIndex === MISSIONS.length - 1 && dist2(p.x, p.y, CFG.ORIGIN.x, CFG.ORIGIN.y) < CFG.ORIGIN.radius * CFG.ORIGIN.radius) {
      this.hint('E — Interagir com o núcleo de Origin');
      label = 'Núcleo';
    } else if (p.collectTarget) {
      const name = RESOURCES[p.collectTarget.type].name;
      this.hint(g.inventory.free() > 0 ? `Segure E — Coletar ${name}` : 'Porão cheio — retorne à estação');
      label = 'Coletar';
    } else {
      this.hint('');
    }
    this.el['interact-label'].textContent = label;
  }

  buildPauseStats() {
    const g = this.game;
    this.el['pause-stats'].innerHTML =
      `<span>Profundidade máxima: ${fmtNum(Math.round(g.counters.maxDepth))} m</span>` +
      `<span>Tempo de expedição: ${fmtTime(g.playtime)}</span>` +
      `<span>Objetivo: ${g.missions.current()?.title || 'Exploração livre'}</span>`;
  }

  buildInventory() {
    const g = this.game;
    this.el['inv-capacity'].textContent = `${g.inventory.count()} / ${g.stats.capacity} unidades`;
    const items = Object.keys(RESOURCES).map((type) => {
      const n = g.cargo[type] || 0;
      const def = RESOURCES[type];
      return `<div class="inv-item ${n ? '' : 'empty'}">
        <div class="inv-swatch" style="background:${def.color}"></div>
        <div><div class="inv-name">${def.name}</div><div class="inv-count">× ${n}</div></div>
      </div>`;
    }).join('');
    this.el['inv-grid'].innerHTML = items;
  }

  buildDockTab(tab) {
    if (tab === 'station') this.buildStationTab();
    if (tab === 'craft') this.buildCraft();
    if (tab === 'missions') this.buildMissions();
    if (tab === 'journal') this.buildJournal();
  }

  buildStationTab() {
    const g = this.game;
    const cargoRows = Object.entries(g.cargo).map(([type, n]) =>
      `<div class="transfer-row"><span class="t-name">${RESOURCES[type].name}</span><span class="t-count">× ${n}</span><button class="btn small" data-deposit="${type}">Depositar</button></div>`).join('');
    const storageRows = Object.entries(g.storage).map(([type, n]) =>
      `<div class="transfer-row"><span class="t-name">${RESOURCES[type].name}</span><span class="t-count">× ${n}</span><button class="btn small ghost" data-withdraw="${type}">Retirar 1</button></div>`).join('');
    this.el['tab-station'].innerHTML = `
      <div class="station-grid">
        <div class="station-row"><div class="info"><b>Recarga de energia</b><span>Reatores da estação restauram a bateria.</span></div><button class="btn small" data-station="recharge">Recarregar</button></div>
        <div class="station-row"><div class="info"><b>Reabastecer oxigênio</b><span>Reserva completa para a próxima expedição.</span></div><button class="btn small" data-station="o2">Reabastecer</button></div>
        <div class="station-row"><div class="info"><b>Reparar casco</b><span>Custa 2 titânios do armazenamento.</span></div><button class="btn small" data-station="repair">Reparar</button></div>
        <div class="station-row"><div class="info"><b>Porão → Armazenamento</b><span>${g.inventory.count()} / ${g.stats.capacity} unidades a bordo.</span></div><button class="btn small primary" data-deposit="all">Depositar tudo</button></div>
        ${cargoRows ? `<div class="transfer-list">${cargoRows}</div>` : '<p class="journal-empty">Porão vazio.</p>'}
        <div class="station-row"><div class="info"><b>Armazenamento da estação</b><span>Materiais disponíveis para fabricação.</span></div></div>
        ${storageRows ? `<div class="transfer-list">${storageRows}</div>` : '<p class="journal-empty">Armazenamento vazio.</p>'}
      </div>`;
  }

  buildCraft() {
    const g = this.game;
    this.el['tab-craft'].innerHTML = UPGRADES.map((u) => {
      const lvl = g.upgrades[u.id] || 0;
      if (lvl >= 3) {
        return `<div class="craft-card"><div class="craft-head"><span class="craft-name">${u.name}</span><span class="craft-level">MK3 · MÁXIMO</span></div>
          <div class="craft-desc">${u.desc}</div><div class="craft-max">${u.effect(3)}</div></div>`;
      }
      const cost = u.costs[lvl];
      const chips = Object.entries(cost).map(([res, n]) => {
        const have = g.storage[res] || 0;
        return `<span class="cost-chip ${have >= n ? 'ok' : 'missing'}">${RESOURCES[res].name} ${have}/${n}</span>`;
      }).join('');
      const can = g.crafting.canCraft(u.id);
      return `<div class="craft-card">
        <div class="craft-head"><span class="craft-name">${u.name}</span><span class="craft-level">MK${lvl} → MK${lvl + 1}</span></div>
        <div class="craft-desc">${u.desc} Atual: ${u.effect(lvl)} · Próximo: ${u.effect(lvl + 1)}</div>
        <div class="craft-cost">${chips}</div>
        <button class="btn small ${can ? 'primary' : ''}" data-craft="${u.id}" ${can ? '' : 'disabled'}>Fabricar Mk${lvl + 1}</button>
      </div>`;
    }).join('');
  }

  buildMissions() {
    const g = this.game;
    this.el['tab-missions'].innerHTML = MISSIONS.map((m, i) => {
      const cls = i < g.missionIndex ? 'done' : i === g.missionIndex ? 'current' : '';
      const prog = i === g.missionIndex ? `<div class="m-progress">${m.progress(g)}</div>` : '';
      const mark = i < g.missionIndex ? '✓ ' : '';
      return `<div class="mission-item ${cls}"><div class="m-title">${mark}${m.title}</div><div class="m-desc">${m.desc}</div>${prog}</div>`;
    }).join('');
  }

  buildJournal() {
    const g = this.game;
    const biomes = BIOMES.filter((b) => g.discoveries.biomes.includes(b.id))
      .map((b) => `<div class="journal-entry"><b>${b.name} · ${b.from}–${b.to} m</b><p>${b.lore}</p></div>`).join('');
    const species = Object.entries(SPECIES).filter(([id]) => g.discoveries.species.includes(id))
      .map(([, s]) => `<div class="journal-entry"><b>${s.name}</b><p>${s.lore}</p></div>`).join('');
    const artifacts = g.discoveries.artifacts.sort((a, b) => a - b)
      .map((i) => `<div class="journal-entry"><p>${ARTIFACT_LORE[i]}</p></div>`).join('');
    this.el['tab-journal'].innerHTML = `
      <div class="journal-section"><h3>Biomas</h3>${biomes || '<p class="journal-empty">Nenhum bioma registrado.</p>'}</div>
      <div class="journal-section"><h3>Espécies</h3>${species || '<p class="journal-empty">Use o sonar para registrar espécies.</p>'}</div>
      <div class="journal-section"><h3>Registros antigos</h3>${artifacts || '<p class="journal-empty">Artefatos guardam os registros de Atlantis.</p>'}</div>
      <div class="journal-section"><h3>Expedição</h3><div class="journal-entry"><p>Profundidade máxima: ${fmtNum(Math.round(g.counters.maxDepth))} m · Tempo: ${fmtTime(g.playtime)} · Descobertas: ${g.discoveries.biomes.length + g.discoveries.species.length + g.discoveries.artifacts.length}</p></div></div>`;
  }

  openSettings(from) {
    this.settingsFrom = from;
    this.el['screen-settings'].classList.remove('hidden');
    this.syncQuality();
    document.getElementById('slider-music').value = Math.round(this.game.audio.musicVol * 100);
    document.getElementById('slider-sfx').value = Math.round(this.game.audio.sfxVol * 100);
  }

  closeSettings() {
    this.el['screen-settings'].classList.add('hidden');
    this.game.saveSettings();
  }

  syncQuality() {
    document.querySelectorAll('#seg-quality button').forEach((b) => {
      b.classList.toggle('active', b.dataset.q === this.game.settings.quality);
    });
  }

  showDefeat(cause) {
    this.el['defeat-cause'].textContent = cause === 'o2'
      ? 'As reservas de oxigênio se esgotaram nas profundezas.'
      : 'A integridade estrutural do submarino chegou a zero.';
  }

  showVictory() {
    const g = this.game;
    this.el['victory-text'].textContent = 'O núcleo responde ao teu toque. O sinal nunca foi um pedido de socorro — era um convite. A civilização não desapareceu: desceu, e deixou a porta aberta para quem tivesse coragem de responder.';
    this.el['victory-stats'].innerHTML =
      `<span>Profundidade máxima: ${fmtNum(Math.round(g.counters.maxDepth))} m</span>` +
      `<span>Tempo de expedição: ${fmtTime(g.playtime)}</span>` +
      `<span>Biomas: ${g.discoveries.biomes.length}/6 · Espécies: ${g.discoveries.species.length}/7 · Registros: ${g.discoveries.artifacts.length}/5</span>`;
  }

  fatal(msg) {
    this.el.fatal.classList.remove('hidden');
    this.el['fatal-msg'].textContent = msg;
  }
}