const CFG = {
  TILE: 32,
  CHUNK: 512,
  METER: 10,
  WORLD_HALF_W: 9000,
  WORLD_DEPTH: 34000,
  SUB_RADIUS: 22,
  STATION: { x: 0, y: 420, dockX: 178, dockY: 468, radius: 175 },
  ORIGIN: { x: 0, y: 32600, radius: 140 },
  SAVE_KEY: 'vista-abyss.save.v1',
  RESPAWN_TIME: 180,
  SIM_STEP: 1 / 60,
};

const PALETTE = {
  abyss: '#070F20', deep: '#0C283A', navy: '#142C48',
  teal: '#176C80', cyan: '#79D9E4', ice: '#E1FAFF',
};

const BIOMES = [
  {
    id: 'elysium', name: 'Elysium', from: 0, to: 100,
    top: '#1d6f8e', bottom: '#0e3a56', rock: '#1c4a5e', rim: '#3f8ba0', sand: '#2a5a6a',
    darkness: 0.06, drone: 110, richness: 3,
    resources: { titanium: 5, copper: 3, biomass: 4, quartz: 1 },
    lore: 'Águas cristalinas mornas. A expedição chamou este lugar de Elysium — o último trecho do oceano que ainda parece um paraíso.',
  },
  {
    id: 'viridian', name: 'Viridian', from: 100, to: 350,
    top: '#0e3a56', bottom: '#0a2a3c', rock: '#14384a', rim: '#2e6b74', sand: '#1d4450',
    darkness: 0.3, drone: 82, richness: 4,
    resources: { titanium: 3, quartz: 4, biomass: 3, copper: 2 },
    lore: 'Florestas submarinas densas e cavernas que respiram com as marés. Algo se move entre as folhas há mais tempo do que a expedição existe.',
  },
  {
    id: 'atlantis', name: 'Atlantis', from: 350, to: 800,
    top: '#0a2a3c', bottom: '#081e30', rock: '#122c40', rim: '#2a5a78', sand: '#16324a',
    darkness: 0.52, drone: 65, richness: 4,
    resources: { tech: 5, copper: 3, quartz: 2, artifact: 1 },
    lore: 'Ruínas de uma civilização que dominou a pressão antes de nós. As estruturas ainda emitem pulsos fracos, como um coração que se recusa a parar.',
  },
  {
    id: 'lumina', name: 'Lumina', from: 800, to: 1500,
    top: '#081e30', bottom: '#060f22', rock: '#0e2236', rim: '#1f4a66', sand: '#122a40',
    darkness: 0.72, drone: 55, richness: 4,
    resources: { energy: 5, quartz: 3, biomass: 2 },
    lore: 'A escuridão seria total se não fossem os cristais. Eles crescem como memória viva da luz que um dia chegou até aqui.',
  },
  {
    id: 'void', name: 'Silent Void', from: 1500, to: 3000,
    top: '#060f22', bottom: '#04081a', rock: '#0a1626', rim: '#16304a', sand: '#0d1c30',
    darkness: 0.88, drone: 41, richness: 3,
    resources: { energy: 3, titanium: 2, tech: 2 },
    lore: 'Nenhum som natural deveria existir aqui. Ainda assim, o hidrofone registra algo vasto se movendo — paciente, antigo, acordado.',
  },
  {
    id: 'origin', name: 'Origin', from: 3000, to: 3400,
    top: '#04081a', bottom: '#030614', rock: '#0c1830', rim: '#2a4a7a', sand: '#101f3a',
    darkness: 0.93, drone: 33, richness: 3,
    resources: { artifact: 3, energy: 2, tech: 2 },
    lore: 'A origem do sinal. Não é uma ruína. Não é um organismo. É uma pergunta que o oceano fez a si mesmo, e que agora espera resposta.',
  },
];

const RESOURCES = {
  titanium: { name: 'Titânio', color: '#9fb8c8', glow: null },
  quartz: { name: 'Quartzo', color: '#dff6ff', glow: 'rgba(223,246,255,0.5)' },
  copper: { name: 'Cobre', color: '#e8a06a', glow: null },
  energy: { name: 'Cristal de energia', color: '#79d9e4', glow: 'rgba(121,217,228,0.65)' },
  biomass: { name: 'Biomassa', color: '#8fe3a0', glow: 'rgba(143,227,160,0.35)' },
  tech: { name: 'Fragmento tecnológico', color: '#7fd4ff', glow: 'rgba(127,212,255,0.5)' },
  artifact: { name: 'Artefato antigo', color: '#ffd98a', glow: 'rgba(255,217,138,0.55)' },
};

const ARTIFACT_LORE = [
  'Registro I — "Chegamos ao fundo e o fundo nos respondeu. A pressão não é um inimigo. É uma linguagem."',
  'Registro II — "Construímos a cidade para ouvir melhor. Cada torre é uma orelha voltada para o mesmo ponto: abaixo."',
  'Registro III — "O sinal não vem de uma máquina. Vem de algo que dorme. E o nosso ruído o está acordando."',
  'Registro IV — "Selamos o portal com o que tínhamos de mais precioso: silêncio. Que ninguém o quebre por curiosidade."',
  'Registro V — "Se estás a ler isto, o silêncio já foi quebrado. Desce até Origin. Não como conquistador. Como resposta."',
];

const UPGRADES = [
  {
    id: 'hull', name: 'Casco reforçado', desc: 'Integridade máxima e limite de pressão.',
    costs: [{ titanium: 4, copper: 2 }, { titanium: 8, quartz: 4 }, { titanium: 12, tech: 4 }],
    effect: (l) => `${100 + 30 * l} HP · ${200 + [0, 400, 1200, 2400][l]} m`,
  },
  {
    id: 'battery', name: 'Bateria expandida', desc: 'Capacidade máxima de energia.',
    costs: [{ copper: 4, energy: 1 }, { copper: 6, energy: 3 }, { energy: 6, tech: 3 }],
    effect: (l) => `${100 + 40 * l} energia`,
  },
  {
    id: 'thruster', name: 'Propulsor avançado', desc: 'Aceleração e velocidade máxima.',
    costs: [{ titanium: 3, copper: 3 }, { titanium: 6, energy: 2 }, { titanium: 9, tech: 3 }],
    effect: (l) => `+${Math.round(l * 18)}% velocidade`,
  },
  {
    id: 'sonar', name: 'Sonar de longo alcance', desc: 'Alcance do pulso e recarga mais rápida.',
    costs: [{ quartz: 3, copper: 2 }, { quartz: 5, tech: 2 }, { tech: 5, energy: 3 }],
    effect: (l) => `${(600 + 250 * l) / CFG.METER} m · ${6 - l}s recarga`,
  },
  {
    id: 'lights', name: 'Faróis avançados', desc: 'Alcance e abertura do cone de luz.',
    costs: [{ quartz: 2, copper: 2 }, { quartz: 4, energy: 2 }, { energy: 4, tech: 2 }],
    effect: (l) => `${(420 + 160 * l) / CFG.METER} m de alcance`,
  },
  {
    id: 'collector', name: 'Braço coletor aprimorado', desc: 'Raio e velocidade de coleta.',
    costs: [{ titanium: 2, copper: 2 }, { titanium: 4, quartz: 3 }, { tech: 3, quartz: 4 }],
    effect: (l) => `${70 + 25 * l} px · ${(0.6 - 0.12 * l).toFixed(2)}s`,
  },
  {
    id: 'storage', name: 'Armazenamento expandido', desc: 'Capacidade do porão de carga.',
    costs: [{ titanium: 3, biomass: 2 }, { titanium: 6, biomass: 4 }, { titanium: 9, tech: 2 }],
    effect: (l) => `${20 + 12 * l} unidades`,
  },
  {
    id: 'o2', name: 'Eficiência de oxigênio', desc: 'Reserva maior e consumo reduzido.',
    costs: [{ biomass: 4, quartz: 2 }, { biomass: 6, energy: 2 }, { biomass: 8, tech: 3 }],
    effect: (l) => `${100 + 15 * l} O₂ · -${Math.round(l * 18)}% consumo`,
  },
  {
    id: 'dampener', name: 'Proteção contra pressão', desc: 'Compensadores que elevam o limite de profundidade.',
    costs: [{ titanium: 5, quartz: 3 }, { titanium: 8, energy: 3 }, { titanium: 12, tech: 5 }],
    effect: (l) => `+${[0, 400, 900, 1600][l]} m · -${l * 25}% dano`,
  },
];

const MISSIONS = [
  { id: 'm0', title: 'Primeiros sistemas', desc: 'Mova o submarino para calibrar os propulsores.', hint: 'WASD / setas ou joystick', check: (g) => g.counters.moved >= 120, progress: (g) => `${Math.min(120, Math.round(g.counters.moved))} / 120`, reward: { copper: 2 } },
  { id: 'm1', title: 'Superfície familiar', desc: 'Desça até 60 metros.', hint: 'Segure S / seta para baixo', check: (g) => g.counters.maxDepth >= 60, progress: (g) => `${Math.min(60, Math.round(g.counters.maxDepth))} / 60 m`, reward: { titanium: 2 } },
  { id: 'm2', title: 'Matéria-prima', desc: 'Colete 3 unidades de titânio.', hint: 'Aproxime-se e segure E', check: (g) => g.counters.titanium >= 3, progress: (g) => `${Math.min(3, g.counters.titanium)} / 3`, reward: { copper: 2 } },
  { id: 'm3', title: 'Retorno à estação', desc: 'Atraque na Estação VISTA-1.', hint: 'E junto ao porto de atracação', check: (g) => g.counters.docks >= 1, progress: (g) => `${Math.min(1, g.counters.docks)} / 1`, reward: { titanium: 2 } },
  { id: 'm4', title: 'Engenharia', desc: 'Fabrique qualquer melhoria na estação.', hint: 'Aba Fabricação', check: (g) => g.counters.crafted >= 1, progress: (g) => `${Math.min(1, g.counters.crafted)} / 1`, reward: { quartz: 2 } },
  { id: 'm5', title: 'Descida ao Viridian', desc: 'Alcance 160 metros de profundidade.', hint: 'Casco Mk1 suporta 600 m', check: (g) => g.counters.maxDepth >= 160, progress: (g) => `${Math.min(160, Math.round(g.counters.maxDepth))} / 160 m`, reward: { biomass: 3 } },
  { id: 'm6', title: 'Vasculhar a vida', desc: 'Escaneie 3 criaturas com o sonar.', hint: 'Q emite o pulso', check: (g) => g.counters.scans >= 3, progress: (g) => `${Math.min(3, g.counters.scans)} / 3`, reward: { quartz: 3 } },
  { id: 'm7', title: 'Quartzo para óptica', desc: 'Colete 4 unidades de quartzo.', hint: 'Comum no Viridian', check: (g) => g.counters.quartz >= 4, progress: (g) => `${Math.min(4, g.counters.quartz)} / 4`, reward: { copper: 3 } },
  { id: 'm8', title: 'Ruínas de Atlantis', desc: 'Alcance 420 metros.', hint: 'Casco Mk2 suporta 1.400 m', check: (g) => g.counters.maxDepth >= 420, progress: (g) => `${Math.min(420, Math.round(g.counters.maxDepth))} / 420 m`, reward: { titanium: 4 } },
  { id: 'm9', title: 'Ecos de uma civilização', desc: 'Recupere um artefato antigo nas ruínas.', hint: 'Brilho dourado entre os destroços', check: (g) => g.counters.artifacts >= 1, progress: (g) => `${Math.min(1, g.counters.artifacts)} / 1`, reward: { energy: 2 } },
  { id: 'm10', title: 'Luz na escuridão', desc: 'Alcance 900 metros — o bioma Lumina.', hint: 'Compensadores ajudam na pressão', check: (g) => g.counters.maxDepth >= 900, progress: (g) => `${Math.min(900, Math.round(g.counters.maxDepth))} / 900 m`, reward: { energy: 3 } },
  { id: 'm11', title: 'Preparar o abismo', desc: 'Fabrique Casco Mk2 e Bateria Mk1.', hint: 'O Vazio não perdoa improvisos', check: (g) => g.upgrades.hull >= 2 && g.upgrades.battery >= 1, progress: (g) => `Casco ${g.upgrades.hull}/2 · Bateria ${g.upgrades.battery}/1`, reward: { tech: 3 } },
  { id: 'm12', title: 'O Vazio Silencioso', desc: 'Alcance 1.700 metros.', hint: 'Casco Mk2 + compensadores Mk1', check: (g) => g.counters.maxDepth >= 1700, progress: (g) => `${Math.min(1700, Math.round(g.counters.maxDepth))} / 1.700 m`, reward: { titanium: 6 } },
  { id: 'm13', title: 'O Arauto', desc: 'Sobreviva à zona do leviatã e alcance 2.400 metros.', hint: 'Evite o contorno colossal no sonar', check: (g) => g.counters.maxDepth >= 2400, progress: (g) => `${Math.min(2400, Math.round(g.counters.maxDepth))} / 2.400 m`, reward: { energy: 4 } },
  { id: 'm14', title: 'Origin', desc: 'Alcance 3.100 metros.', hint: 'Casco Mk3 + compensadores Mk2', check: (g) => g.counters.maxDepth >= 3100, progress: (g) => `${Math.min(3100, Math.round(g.counters.maxDepth))} / 3.100 m`, reward: { tech: 4 } },
  { id: 'm15', title: 'A origem do sinal', desc: 'Interaja com o núcleo de Origin.', hint: 'E junto ao núcleo', check: (g) => g.flags.originReached, progress: () => '', reward: {} },
];

const SPECIES = {
  glowfish: { name: 'Peixe-luz', biomes: ['elysium', 'viridian'], size: 9, speed: 90, damage: 0, glow: 'rgba(121,217,228,0.5)', lore: 'Cardumes pequenos que confundem predadores pulsando em sincronia.' },
  manta: { name: 'Manta curiosa', biomes: ['elysium'], size: 30, speed: 70, damage: 0, glow: null, lore: 'Aproxima-se de qualquer coisa nova. Não morde — observa, e lembra.' },
  jelly: { name: 'Medusa fotofóbica', biomes: ['viridian', 'lumina'], size: 20, speed: 30, damage: 4, glow: 'rgba(180,140,255,0.45)', lore: 'Foge da luz artificial. O toque dos tentáculos queima como frio.' },
  moray: { name: 'Guardião das cavernas', biomes: ['viridian'], size: 26, speed: 150, damage: 12, glow: null, lore: 'Territorial. Avisa antes de atacar — o corpo tensiona e a água vibra.' },
  sentinel: { name: 'Sentinela de Atlantis', biomes: ['atlantis'], size: 18, speed: 120, damage: 8, glow: 'rgba(127,212,255,0.6)', lore: 'Máquinas que ainda protegem uma cidade sem habitantes.' },
  angler: { name: 'Caçador abissal', biomes: ['lumina', 'void'], size: 30, speed: 190, damage: 18, glow: 'rgba(121,217,228,0.7)', lore: 'A isca luminosa é um convite. Os dentes são a resposta.' },
  leviathan: { name: 'O Arauto do Vazio', biomes: ['void', 'origin'], size: 90, speed: 150, damage: 35, glow: 'rgba(90,140,255,0.4)', lore: 'Vasto demais para ser predador. Antigo demais para ser animal. O sinal vem dele — ou através dele.' },
};

const QUALITY = {
  eco: { dprCap: 1, particles: 140, parallax: 1, chunkCache: 24, rays: false, snow: 0.5 },
  balanced: { dprCap: 1.5, particles: 320, parallax: 2, chunkCache: 40, rays: true, snow: 1 },
  cinematic: { dprCap: 2, particles: 650, parallax: 3, chunkCache: 64, rays: true, snow: 1.6 },
};

const LORE_BIOME_UNLOCK = 'Novo bioma registrado no diário.';