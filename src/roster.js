// Extensible Fighter Roster & Weight Class Configuration
// To add a new character later:
// 1. Run tools/build_atlases.py to generate assets/sprites/<id>.png + .json and assets/portraits/<id>.png
// 2. Add a new entry to RAW_ROSTER below with weightClass: 'light' | 'medium' | 'heavy'!

export const FIGHTER_CLASS_ORDER = ['light', 'medium', 'heavy'];

export const FIGHTER_CLASSES = {
  light: {
    id: 'light',
    label: 'LIGHT',
    ptLabel: 'Leve',
    tag: 'Leve · Ágil',
    icon: '⚡',
    color: '#34d399',
    bgTint: 'rgba(52, 211, 153, 0.16)',
    border: 'rgba(52, 211, 153, 0.55)',
    description: 'Mais rápidos e ágeis no chão e no ar, com menor vida e dano base mais contido.',
    defaults: {
      maxHp: 900,
      walkSpeed: 252,
      dashSpeed: 508,
      jumpForce: 718,
      throwDamage: 85,
      moveDamage: {
        light: 31,
        heavy: 64,
        kick: 58,
        jump_kick: 55,
        special1: 94,
        special2: 105,
        super: 230,
      },
    },
  },
  medium: {
    id: 'medium',
    label: 'MEDIUM',
    ptLabel: 'Médio',
    tag: 'Médio · Equilibrado',
    icon: '⚖',
    color: '#facc15',
    bgTint: 'rgba(250, 204, 21, 0.16)',
    border: 'rgba(250, 204, 21, 0.55)',
    description: 'Equilíbrio sólido entre vida, velocidade e poder de ataque — versátil em qualquer luta.',
    defaults: {
      maxHp: 1000,
      walkSpeed: 232,
      dashSpeed: 472,
      jumpForce: 690,
      throwDamage: 95,
      moveDamage: {
        light: 34,
        heavy: 71,
        kick: 65,
        jump_kick: 62,
        special1: 108,
        special2: 116,
        super: 252,
      },
    },
  },
  heavy: {
    id: 'heavy',
    label: 'HEAVY',
    ptLabel: 'Pesado',
    tag: 'Pesado · Tanque',
    icon: '🛡',
    color: '#f97316',
    bgTint: 'rgba(249, 115, 22, 0.18)',
    border: 'rgba(249, 115, 22, 0.60)',
    description: 'Maior vida e golpes devastadores com especiais fortíssimos, mas movimentação mais pesada.',
    defaults: {
      maxHp: 1120,
      walkSpeed: 198,
      dashSpeed: 418,
      jumpForce: 648,
      throwDamage: 110,
      moveDamage: {
        light: 37,
        heavy: 77,
        kick: 76,
        jump_kick: 71,
        special1: 124,
        special2: 128,
        super: 275,
      },
    },
  },
};

export function getFighterClass(charOrId) {
  const id = typeof charOrId === 'string' ? charOrId : charOrId?.weightClass;
  return FIGHTER_CLASSES[id] || FIGHTER_CLASSES.medium;
}

function clampStatPct(value) {
  return Math.max(25, Math.min(100, Math.round(value)));
}

export function getFighterRatings(char) {
  const m = char?.moves || {};
  const dmgScore =
    (m.light?.damage || 0) +
    (m.heavy?.damage || 0) +
    (m.kick?.damage || 0) +
    (m.jump_kick?.damage || 0) +
    (m.special2?.damage || 0) +
    (m.super?.damage || 0) * 0.45;
  const spdScore = (char.walkSpeed || 230) + (char.dashSpeed || 470) * 0.5 + (char.jumpForce || 690) * 0.15;
  return {
    health: clampStatPct(((char.maxHp - 650) / 470) * 100),
    damage: clampStatPct(((dmgScore - 280) / 240) * 100),
    speed: clampStatPct(((spdScore - 410) / 215) * 100),
  };
}

function resolveFighter(raw) {
  const cls = getFighterClass(raw.weightClass);
  const d = cls.defaults;
  const moves = {};
  for (const [key, mv] of Object.entries(raw.moves)) {
    const resolvedDamage = mv.damage ?? d.moveDamage[key] ?? 50;
    const resolved = { ...mv, damage: resolvedDamage };
    if (mv.projectile) {
      resolved.projectile = {
        ...mv.projectile,
        damage: mv.projectile.damage ?? resolvedDamage,
      };
    }
    moves[key] = resolved;
  }
  return {
    ...raw,
    weightClass: cls.id,
    maxHp: raw.maxHp ?? d.maxHp,
    walkSpeed: raw.walkSpeed ?? d.walkSpeed,
    dashSpeed: raw.dashSpeed ?? d.dashSpeed,
    jumpForce: raw.jumpForce ?? d.jumpForce,
    throwDamage: raw.throwDamage ?? d.throwDamage,
    moves,
  };
}

const RAW_ROSTER = [
  {
    id: 'stinky',
    name: 'PANO DE PIA',
    subtitle: 'Mecânico da Oficina',
    weightClass: 'light',
    accent: '#f97316',
    accentDark: '#7c2d12',
    scale: 2.35,
    maxHp: 900,
    walkSpeed: 248,
    dashSpeed: 500,
    jumpForce: 712,
    throwDamage: 85,
    archetype: 'brawler',
    moves: {
      light:    { name: 'Jab de Graxa',            damage: 32,  chip: 0,  startup: 0.07, active: 0.11, recovery: 0.14, range: 98,  height: 70, knockback: 130, hitstun: 0.22, powerGain: 10, type: 'mid' },
      heavy:    { name: 'Direto de Oficina',       damage: 65,  chip: 4,  startup: 0.13, active: 0.14, recovery: 0.22, range: 118, height: 75, knockback: 230, hitstun: 0.32, powerGain: 16, type: 'mid' },
      kick:     { name: 'Chute de Botina',         damage: 58,  chip: 3,  startup: 0.10, active: 0.13, recovery: 0.19, range: 112, height: 85, knockback: 185, hitstun: 0.28, powerGain: 14, type: 'mid' },
      jump_kick:{ name: 'Voadora Mecânica',        damage: 56,  chip: 0,  startup: 0.07, active: 0.22, recovery: 0.12, range: 96,  height: 75, knockback: 165, hitstun: 0.26, powerGain: 12, type: 'high' },
      special1: { name: 'Arremesso de Ferramenta', damage: 95,  chip: 16, startup: 0.14, active: 0.14, recovery: 0.30, range: 95, height: 80, knockback: 250, hitstun: 0.28, powerGain: 18, type: 'special', fxColor: '#f97316', projectile: { anim: 'tools', randomFrame: true, spin: 14, speed: 560, w: 54, h: 54, scale: 1.85, damage: 95, chip: 16, knockback: 250, color: '#f97316' } },
      special2: { name: 'Gancho de Fuligem',       damage: 106, chip: 15, startup: 0.09, active: 0.20, recovery: 0.30, range: 115, height: 155, knockback: 220, launchY: -470, hitstun: 0.42, powerGain: 22, type: 'special', fxColor: '#f97316', dashX: 140, dashY: -360 },
      super:    { name: 'CHUVA DE FERRAMENTAS',    damage: 230, chip: 36, startup: 0.20, active: 0.32, recovery: 0.30, range: 180, height: 130, knockback: 340, launchY: -320, hitstun: 0.56, powerCost: 100, type: 'super', fxColor: '#fb923c', projectile: { anim: 'tools', randomFrame: true, spin: 18, volley: 5, speed: 630, w: 54, h: 54, scale: 1.9, damage: 58, chip: 10, knockback: 210, launchY: -220, color: '#fb923c', isSuper: true } },
    }
  },
  {
    id: 'kazan',
    name: 'KAZAN-SAMA',
    subtitle: 'Tanque da Bola Giratória',
    weightClass: 'heavy',
    accent: '#f59e0b',
    accentDark: '#92400e',
    scale: 2.08,
    hurtboxW: 88,
    hurtboxH: 162,
    crouchHurtboxH: 122,
    maxHp: 1120,
    walkSpeed: 195,
    dashSpeed: 410,
    jumpForce: 640,
    throwDamage: 110,
    archetype: 'heavy',
    moves: {
      light:    { name: 'Direto do Kazan-sama',  damage: 35,  chip: 0,  startup: 0.07, active: 0.12, recovery: 0.14, range: 124, height: 82,  hitboxOffsetX: 14,  hitboxOffsetY: 76, knockback: 165, hitstun: 0.24, powerGain: 11, type: 'mid', dashX: 120, fxColor: '#fde68a', swingArc: true },
      heavy:    { name: 'Gancho Brutal',    damage: 75,  chip: 8,  startup: 0.12, active: 0.16, recovery: 0.22, range: 158, height: 138, hitboxOffsetX: 16,  hitboxOffsetY: 20, knockback: 260, launchY: -220, hitstun: 0.36, powerGain: 18, type: 'mid', dashX: 170, fxColor: '#fbbf24', swingArc: true },
      kick:     { name: 'Pisão Esmagador',  damage: 80,  chip: 6,  startup: 0.11, active: 0.16, recovery: 0.21, range: 102, height: 82,  hitboxOffsetX: 4,   hitboxOffsetY: 4,  knockback: 235, hitstun: 0.32, powerGain: 16, type: 'low', fxColor: '#f59e0b', groundWave: true },
      jump_kick:{ name: 'Mergulho Pesado',  damage: 72,  chip: 0,  startup: 0.08, active: 0.24, recovery: 0.14, range: 130, height: 100, hitboxOffsetX: -28, hitboxOffsetY: 16, knockback: 195, hitstun: 0.30, powerGain: 14, type: 'high', fxColor: '#fbbf24' },
      special1: { name: 'Bola Giratória',   damage: 130, chip: 22, startup: 0.09, active: 0.54, recovery: 0.22, range: 156, height: 126, hitboxOffsetX: -62, hitboxOffsetY: 12, knockback: 340, launchY: -240, hitstun: 0.44, powerGain: 24, type: 'special', fxColor: '#fbbf24', sustainDashX: 620, bounceOnHit: true },
      special2: { name: 'Salto Sísmico',    damage: 128, chip: 22, startup: 0.14, active: 0.26, recovery: 0.28, range: 146, height: 130, hitboxOffsetX: -42, hitboxOffsetY: 8,  knockback: 270, launchY: -440, hitstun: 0.44, powerGain: 22, type: 'special', fxColor: '#f59e0b', dashX: 220, dashY: -420, groundWave: true, slamOnLand: true },
      super:    { name: 'BARRIGADA SUPREMA',damage: 275, chip: 46, startup: 0.18, active: 0.48, recovery: 0.32, range: 176, height: 118, hitboxOffsetX: -56, hitboxOffsetY: 8,  knockback: 440, launchY: -420, hitstun: 0.62, powerCost: 100, type: 'super', fxColor: '#f97316', sustainDashX: 560, dashY: -310, groundWave: true, slamOnLand: true },
    }
  },
  {
    id: 'ratmaster',
    name: 'O DOMADOR DE RATOS',
    subtitle: 'Invocador do Rato Espiritual',
    weightClass: 'light',
    accent: '#22d3ee',
    accentDark: '#0e7490',
    scale: 2.25,
    maxHp: 900,
    walkSpeed: 256,
    dashSpeed: 515,
    jumpForce: 725,
    throwDamage: 85,
    archetype: 'zoner',
    moves: {
      light:    { name: 'Jab Rápido',       damage: 30,  chip: 0,  startup: 0.06, active: 0.10, recovery: 0.12, range: 96,  height: 70, knockback: 120, hitstun: 0.21, powerGain: 10, type: 'mid' },
      heavy:    { name: 'Soco do Rato',     damage: 62,  chip: 4,  startup: 0.12, active: 0.14, recovery: 0.20, range: 122, height: 75, knockback: 220, hitstun: 0.30, powerGain: 15, type: 'mid' },
      kick:     { name: 'Chute Relâmpago',  damage: 56,  chip: 3,  startup: 0.09, active: 0.13, recovery: 0.17, range: 114, height: 85, knockback: 180, hitstun: 0.27, powerGain: 13, type: 'mid' },
      jump_kick:{ name: 'Chute Aéreo',      damage: 54,  chip: 0,  startup: 0.06, active: 0.22, recovery: 0.11, range: 98,  height: 75, knockback: 160, hitstun: 0.25, powerGain: 12, type: 'high' },
      special1: { name: 'Rato Espiritual',  damage: 90,  chip: 14, startup: 0.15, active: 0.12, recovery: 0.30, range: 80,  height: 70, knockback: 220, hitstun: 0.28, powerGain: 18, type: 'special', fxColor: '#22d3ee', projectile: { anim: 'projectile', speed: 560, w: 95, h: 52, damage: 90, chip: 14, knockback: 230, scale: 1.55, color: '#22d3ee' } },
      special2: { name: 'Gancho Espiritual',damage: 102, chip: 14, startup: 0.08, active: 0.20, recovery: 0.28, range: 112, height: 160, knockback: 205, launchY: -490, hitstun: 0.40, powerGain: 20, type: 'special', fxColor: '#38bdf8', dashX: 150, dashY: -390 },
      super:    { name: 'FERA RATO GIGANTE',damage: 225, chip: 36, startup: 0.20, active: 0.18, recovery: 0.30, range: 120, height: 120, knockback: 380, launchY: -380, hitstun: 0.56, powerCost: 100, type: 'super', fxColor: '#67e8f9', projectile: { anim: 'super_proj', speed: 620, w: 220, h: 145, damage: 225, chip: 36, knockback: 400, launchY: -360, scale: 1.45, color: '#22d3ee', piercing: true } },
    }
  },
  {
    id: 'longneck',
    name: 'REFLUXO-MAN',
    subtitle: 'Mestre do Pescoço Elástico',
    weightClass: 'light',
    accent: '#38bdf8',
    accentDark: '#0369a1',
    scale: 2.25,
    hurtboxW: 62,
    hurtboxH: 162,
    crouchHurtboxH: 110,
    maxHp: 900,
    walkSpeed: 250,
    dashSpeed: 505,
    jumpForce: 718,
    throwDamage: 85,
    archetype: 'footsie',
    moves: {
      light:    { name: 'Jab Veloz',        damage: 31,  chip: 0,  startup: 0.06, active: 0.10, recovery: 0.12, range: 84,  height: 68,  hitboxOffsetX: 10,  hitboxOffsetY: 82, knockback: 125, hitstun: 0.21, powerGain: 10, type: 'mid' },
      heavy:    { name: 'Direto Longo',     damage: 64,  chip: 4,  startup: 0.12, active: 0.14, recovery: 0.20, range: 102, height: 88,  hitboxOffsetX: 10,  hitboxOffsetY: 84, knockback: 225, hitstun: 0.31, powerGain: 15, type: 'mid' },
      kick:     { name: 'Vômito Vaginal',   damage: 62,  chip: 4,  startup: 0.10, active: 0.18, recovery: 0.19, range: 110, height: 112, hitboxOffsetX: 12,  hitboxOffsetY: 6,  knockback: 210, hitstun: 0.30, powerGain: 15, type: 'low', fxColor: '#bef264' },
      jump_kick:{ name: 'Voadora Seca',     damage: 55,  chip: 0,  startup: 0.06, active: 0.22, recovery: 0.11, range: 80,  height: 72,  hitboxOffsetX: 0,   hitboxOffsetY: 36, knockback: 165, hitstun: 0.25, powerGain: 12, type: 'high' },
      special1: { name: 'Pescoçada Elástica',damage: 98, chip: 16, startup: 0.14, active: 0.24, recovery: 0.30, range: 380, height: 85,  hitboxOffsetX: 16,  hitboxOffsetY: 95, knockback: 270, hitstun: 0.28, powerGain: 20, type: 'special', fxColor: '#38bdf8' },
      special2: { name: 'Cabeçada Celeste', damage: 105, chip: 15, startup: 0.08, active: 0.24, recovery: 0.26, range: 104, height: 205, hitboxOffsetX: -36, hitboxOffsetY: 30, knockback: 215, launchY: -500, hitstun: 0.42, powerGain: 21, type: 'special', fxColor: '#7dd3fc', dashX: 135, dashY: -400 },
      super:    { name: 'FÚRIA DO PESCOÇO', damage: 235, chip: 36, startup: 0.24, active: 0.44, recovery: 0.26, range: 170, height: 135, hitboxOffsetX: -10, hitboxOffsetY: 45, knockback: 410, launchY: -390, hitstun: 0.60, powerCost: 100, type: 'super', fxColor: '#fde047' },
    }
  },
  {
    id: 'jobson',
    name: 'O TRICOLOR-JUDAICO',
    subtitle: 'Craque do Basquete Tricolor',
    weightClass: 'heavy',
    accent: '#0ea5e9',
    accentDark: '#0369a1',
    scale: 2.35,
    maxHp: 1120,
    walkSpeed: 202,
    dashSpeed: 425,
    jumpForce: 655,
    throwDamage: 110,
    archetype: 'zoner',
    moves: {
      light:    { name: 'Jab Tricolor',           damage: 38,  chip: 0,  startup: 0.06, active: 0.10, recovery: 0.13, range: 98,  height: 70, knockback: 128, hitstun: 0.22, powerGain: 10, type: 'mid' },
      heavy:    { name: 'Direto de Craque',       damage: 78,  chip: 8,  startup: 0.12, active: 0.14, recovery: 0.21, range: 120, height: 75, knockback: 225, hitstun: 0.31, powerGain: 15, type: 'mid' },
      kick:     { name: 'Chute do Imortal',       damage: 72,  chip: 6,  startup: 0.09, active: 0.14, recovery: 0.18, range: 112, height: 85, knockback: 185, hitstun: 0.28, powerGain: 14, type: 'mid' },
      jump_kick:{ name: 'Voadora Tricolor',       damage: 70,  chip: 0,  startup: 0.06, active: 0.22, recovery: 0.11, range: 98,  height: 75, knockback: 165, hitstun: 0.25, powerGain: 12, type: 'high' },
      special1: { name: 'Arremesso de Basquete',  damage: 118, chip: 22, startup: 0.16, active: 0.14, recovery: 0.30, range: 90,  height: 75, knockback: 245, hitstun: 0.28, powerGain: 18, type: 'special', fxColor: '#f97316', projectile: { anim: 'projectile', speed: 580, w: 96, h: 50, scale: 1.75, damage: 118, chip: 22, knockback: 245, color: '#f97316' } },
      special2: { name: 'Enterrada Ascendente',   damage: 128, chip: 20, startup: 0.08, active: 0.20, recovery: 0.28, range: 114, height: 160, knockback: 215, launchY: -490, hitstun: 0.42, powerGain: 21, type: 'special', fxColor: '#38bdf8', dashX: 145, dashY: -390 },
      super:    { name: 'ESTRELA DE DAVI GIGANTE',damage: 275, chip: 46, startup: 0.22, active: 0.20, recovery: 0.30, range: 120, height: 130, knockback: 400, launchY: -380, hitstun: 0.58, powerCost: 100, type: 'super', fxColor: '#fde047', projectile: { anim: 'super_proj', speed: 540, w: 160, h: 155, scale: 1.6, damage: 275, chip: 46, knockback: 400, launchY: -380, color: '#fde047', piercing: true, spin: 3.5 } },
    }
  },
  {
    id: 'superautista',
    name: 'SUPER AUTISTA',
    subtitle: 'Guardião do Hiperfoco',
    weightClass: 'medium',
    accent: '#facc15',
    accentDark: '#a16207',
    scale: 2.25,
    maxHp: 1000,
    walkSpeed: 232,
    dashSpeed: 475,
    jumpForce: 690,
    throwDamage: 95,
    archetype: 'brawler',
    moves: {
      light:    { name: 'Soco Rápido',        damage: 34,  chip: 0,  startup: 0.06, active: 0.10, recovery: 0.13, range: 100, height: 72, knockback: 130, hitstun: 0.22, powerGain: 10, type: 'mid' },
      heavy:    { name: 'Soco Forte',         damage: 72,  chip: 5,  startup: 0.12, active: 0.15, recovery: 0.21, range: 124, height: 78, knockback: 235, hitstun: 0.32, powerGain: 16, type: 'mid', dashX: 110 },
      kick:     { name: 'Chute do Espectro',  damage: 64,  chip: 4,  startup: 0.09, active: 0.14, recovery: 0.18, range: 118, height: 86, knockback: 190, hitstun: 0.28, powerGain: 14, type: 'mid' },
      jump_kick:{ name: 'Voadora Foco Total', damage: 62,  chip: 0,  startup: 0.06, active: 0.22, recovery: 0.11, range: 100, height: 75, knockback: 165, hitstun: 0.25, powerGain: 12, type: 'high' },
      special1: { name: 'Cordão Bumerangue',  damage: 66,  chip: 15, startup: 0.15, active: 0.14, recovery: 0.30, range: 90,  height: 75, knockback: 185, hitstun: 0.28, powerGain: 16, type: 'special', fxColor: '#facc15', projectile: { anim: 'projectile', boomerang: true, decel: 1180, spin: 18, speed: 620, w: 72, h: 52, scale: 1.75, damage: 66, chip: 15, knockback: 185, color: '#facc15' } },
      special2: { name: 'Uppercut Sensorial', damage: 116, chip: 16, startup: 0.08, active: 0.20, recovery: 0.28, range: 116, height: 165, knockback: 215, launchY: -500, hitstun: 0.42, powerGain: 22, type: 'special', fxColor: '#38bdf8', dashX: 150, dashY: -400 },
      super:    { name: 'IMPULSO SENSORIAL',  damage: 250, chip: 40, startup: 0.26, active: 0.46, recovery: 0.28, range: 155, height: 125, knockback: 430, launchY: -390, hitstun: 0.60, powerCost: 100, type: 'super', fxColor: '#facc15', sustainDashX: 760 },
    }
  },
  {
    id: 'kadu',
    name: 'CARL BIGHOUSE',
    subtitle: 'Fúria do Estresse',
    weightClass: 'medium',
    accent: '#ef4444',
    accentDark: '#7f1d1d',
    scale: 2.25,
    maxHp: 1000,
    walkSpeed: 230,
    dashSpeed: 470,
    jumpForce: 690,
    throwDamage: 95,
    archetype: 'brawler',
    moves: {
      light:    { name: 'Soco Impaciente',     damage: 34,  chip: 0,  startup: 0.06, active: 0.10, recovery: 0.13, range: 100, height: 72, knockback: 130, hitstun: 0.22, powerGain: 10, type: 'mid' },
      heavy:    { name: 'Soco Estressado',     damage: 70,  chip: 5,  startup: 0.12, active: 0.15, recovery: 0.21, range: 126, height: 78, knockback: 235, hitstun: 0.32, powerGain: 16, type: 'mid', dashX: 100 },
      kick:     { name: 'Cruzado Nervoso',     damage: 66,  chip: 4,  startup: 0.09, active: 0.14, recovery: 0.18, range: 120, height: 84, knockback: 195, hitstun: 0.28, powerGain: 14, type: 'mid', fxColor: '#ef4444' },
      jump_kick:{ name: 'Voadora do Surto',    damage: 62,  chip: 0,  startup: 0.06, active: 0.22, recovery: 0.11, range: 100, height: 75, knockback: 165, hitstun: 0.25, powerGain: 12, type: 'high' },
      special1: { name: 'Xingo Explosivo',     damage: 108, chip: 18, startup: 0.17, active: 0.18, recovery: 0.30, range: 90,  height: 75, knockback: 255, hitstun: 0.28, powerGain: 18, type: 'special', fxColor: '#ef4444', projectile: { anim: 'projectile', speed: 590, w: 112, h: 72, scale: 1.35, damage: 108, chip: 18, knockback: 255, color: '#ef4444' } },
      special2: { name: 'Uppercut Preocupado', damage: 115, chip: 16, startup: 0.08, active: 0.22, recovery: 0.27, range: 118, height: 170, knockback: 215, launchY: -500, hitstun: 0.42, powerGain: 21, type: 'special', fxColor: '#f87171', dashX: 140, dashY: -400 },
      super:    { name: 'SURTO TOTAL',         damage: 255, chip: 40, startup: 0.18, active: 0.46, recovery: 0.30, range: 230, height: 135, knockback: 440, launchY: -410, hitstun: 0.62, powerCost: 100, type: 'super', fxColor: '#ef4444', sustainDashX: 400, dashY: -360, groundWave: true, slamOnLand: true },
    }
  }
];

export const ROSTER = RAW_ROSTER.map(resolveFighter);
