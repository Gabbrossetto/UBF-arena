// Extensible Fighter Roster & Weight Class Configuration
// To add a new character later:
// 1. Run tools/build_atlases.py to generate assets/sprites/<id>.png + .json and assets/portraits/<id>.png
// 2. Add a new entry to RAW_ROSTER below with weightClass: 'light' | 'medium' | 'heavy'!

export const FIGHTER_CLASS_ORDER = ['light', 'medium', 'heavy'];

export const BASE_MOVE_DAMAGE = {
  light: 34,
  heavy: 70,
  kick: 64,
  jump_kick: 60,
  special1: 105,
  special2: 115,
  super: 245,
};

export const BASE_THROW_DAMAGE = 10;

export const SUPREME_MULT_BY_CLASS = {
  light: 2.05,
  medium: 1.95,
  heavy: 1.85,
};

export const FIGHTER_CLASSES = {
  light: {
    id: 'light',
    label: 'LIGHT',
    ptLabel: 'Leve',
    styleLabel: 'Rushdown',
    tag: 'Rushdown · Rápido',
    icon: '⚡',
    color: '#34d399',
    bgTint: 'rgba(52, 211, 153, 0.16)',
    border: 'rgba(52, 211, 153, 0.55)',
    description: 'Leve / Rushdown: dash curto e ágil, chain rápido (Leve→Chute/Forte), pulo 3f e +15% Power, com menos vida e alcance.',
    defaults: {
      maxHp: 915,
      walkSpeed: 281,
      dashSpeed: 572,
      jumpForce: 725,
      hopForce: 515,
      jumpStartupFrames: 3,
      damageMult: 0.93,
      knockbackMult: 0.96,
      frameSpeedMult: 0.88,
      powerGainMult: 1.18,
      hurtboxW: 56,
      hurtboxH: 146,
      crouchHurtboxH: 84,
      speedLabel: 'Rápido',
      hurtboxLabel: 'Menor',
      throwDamage: BASE_THROW_DAMAGE,
    },
  },
  medium: {
    id: 'medium',
    label: 'MEDIUM',
    ptLabel: 'Médio',
    styleLabel: 'All-Rounder',
    tag: 'Equilibrado · Anti-Air',
    icon: '⚖',
    color: '#facc15',
    bgTint: 'rgba(250, 204, 21, 0.16)',
    border: 'rgba(250, 204, 21, 0.55)',
    description: 'Médio / Equilibrado: 1010 HP, anti-air confiável (+12% dano e invuln. estendida no Esp.2) e pressão sólida de média distância.',
    defaults: {
      maxHp: 1010,
      walkSpeed: 232,
      dashSpeed: 472,
      jumpForce: 690,
      hopForce: 495,
      jumpStartupFrames: 4,
      damageMult: 1.02,
      knockbackMult: 1.00,
      frameSpeedMult: 1.00,
      powerGainMult: 1.04,
      hurtboxW: 68,
      hurtboxH: 156,
      crouchHurtboxH: 92,
      speedLabel: 'Padrão',
      hurtboxLabel: 'Padrão',
      throwDamage: BASE_THROW_DAMAGE,
    },
  },
  heavy: {
    id: 'heavy',
    label: 'HEAVY',
    ptLabel: 'Pesado',
    styleLabel: 'Bruiser / Armor',
    tag: 'Pesado · Super Armor',
    icon: '🛡',
    color: '#f97316',
    bgTint: 'rgba(249, 115, 22, 0.18)',
    border: 'rgba(249, 115, 22, 0.60)',
    description: 'Pesado / Armor: 1175 HP, Super Armor (1 golpe) em ataques de arranque, 1.11x dano e knockback forte, com startup mais lento e hurtbox larga.',
    defaults: {
      maxHp: 1175,
      walkSpeed: 188,
      dashSpeed: 392,
      jumpForce: 650,
      hopForce: 465,
      jumpStartupFrames: 5,
      damageMult: 1.11,
      knockbackMult: 1.10,
      frameSpeedMult: 1.14,
      powerGainMult: 1.00,
      hurtboxW: 86,
      hurtboxH: 166,
      crouchHurtboxH: 104,
      speedLabel: 'Pesado',
      hurtboxLabel: 'Largo',
      throwDamage: BASE_THROW_DAMAGE,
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
  const spdScore =
    (char.walkSpeed || 232) +
    (char.dashSpeed || 472) * 0.5 +
    (char.jumpForce || 690) * 0.15 -
    (char.jumpStartupFrames || 4) * 12;
  return {
    health: clampStatPct(((char.maxHp - 600) / 600) * 100),
    damage: clampStatPct(((dmgScore - 260) / 265) * 100),
    speed: clampStatPct(((spdScore - 300) / 330) * 100),
  };
}

function resolveFighter(raw) {
  const cls = getFighterClass(raw.weightClass);
  const d = cls.defaults;
  const jumpStartupFrames = raw.jumpStartupFrames ?? d.jumpStartupFrames;
  const jumpStartup = jumpStartupFrames / 60;
  const moves = {};

  for (const [key, mv] of Object.entries(raw.moves)) {
    const baseDamage = mv.baseDamage ?? BASE_MOVE_DAMAGE[key] ?? 50;
    const damage = mv.fixedDamage !== undefined
      ? mv.fixedDamage
      : key === 'supreme'
        ? Math.round(BASE_MOVE_DAMAGE.super * d.damageMult * (SUPREME_MULT_BY_CLASS[cls.id] || 1.50))
        : Math.round(baseDamage * d.damageMult);
    const chip = mv.chip ? Math.round(mv.chip * d.damageMult) : 0;
    const startup = Math.max(0.045, Math.round((mv.startup || 0.08) * d.frameSpeedMult * 1000) / 1000);
    const recovery = Math.max(0.09, Math.round((mv.recovery || 0.16) * d.frameSpeedMult * 1000) / 1000);

    const resolved = {
      ...mv,
      damage,
      chip,
      startup,
      recovery,
      knockback: Math.round((mv.knockback || 130) * (d.knockbackMult ?? 1.0)),
    };
    if (key === 'supreme') {
      resolved.powerCost = mv.powerCost ?? 300;
      resolved.type = 'supreme';
    }
    delete resolved.baseDamage;
    delete resolved.fixedDamage;

    if (mv.projectile) {
      const projBaseDmg = mv.projectile.baseDamage ?? baseDamage;
      const projDamage = mv.projectile.fixedDamage !== undefined
        ? mv.projectile.fixedDamage
        : Math.round(projBaseDmg * d.damageMult);
      const projChip = mv.projectile.chip ? Math.round(mv.projectile.chip * d.damageMult) : chip;
      const projResolved = { ...mv.projectile, damage: projDamage, chip: projChip };
      if (mv.projectile.returnBaseDamage !== undefined) {
        projResolved.returnDamage = Math.round(mv.projectile.returnBaseDamage * d.damageMult);
        delete projResolved.returnBaseDamage;
      }
      delete projResolved.baseDamage;
      delete projResolved.fixedDamage;
      resolved.projectile = projResolved;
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
    hopForce: raw.hopForce ?? d.hopForce,
    jumpStartupFrames,
    jumpStartup,
    damageMult: raw.damageMult ?? d.damageMult,
    frameSpeedMult: raw.frameSpeedMult ?? d.frameSpeedMult,
    powerGainMult: raw.powerGainMult ?? d.powerGainMult,
    hurtboxW: raw.hurtboxW ?? d.hurtboxW,
    hurtboxH: raw.hurtboxH ?? d.hurtboxH,
    crouchHurtboxH: raw.crouchHurtboxH ?? d.crouchHurtboxH,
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
    archetype: 'brawler',
    moves: {
      light:    { name: 'Jab de Graxa',      chip: 0,  startup: 0.06, active: 0.11, recovery: 0.13, range: 102, height: 72, knockback: 130, hitstun: 0.22, powerGain: 12, type: 'mid' },
      heavy:    { name: 'Pano Envenenado',   baseDamage: 76, chip: 4,  startup: 0.11, active: 0.15, recovery: 0.20, range: 146, height: 80, hitboxOffsetX: 12, hitboxOffsetY: 54, knockback: 230, hitstun: 0.32, powerGain: 18, type: 'mid', fxColor: '#84cc16' },
      kick:     { name: 'Arroto de Oficina', baseDamage: 70, chip: 3,  startup: 0.09, active: 0.14, recovery: 0.17, range: 142, height: 84, hitboxOffsetX: 14, hitboxOffsetY: 58, knockback: 185, hitstun: 0.28, powerGain: 15, type: 'mid', fxColor: '#84cc16' },
      jump_kick:{ name: 'Voadora de Pano',   chip: 0,  startup: 0.06, active: 0.22, recovery: 0.11, range: 100, height: 75, knockback: 165, hitstun: 0.26, powerGain: 13, type: 'high' },
      special1: { name: 'Bateria Aérea',     baseDamage: 112, chip: 16, startup: 0.13, active: 0.14, recovery: 0.28, cooldown: 1.35, range: 95, height: 80, knockback: 250, hitstun: 0.28, powerGain: 20, type: 'special', fxColor: '#facc15', projectile: { anim: 'projectile', boomerang: true, singleHit: true, reboundOnHit: true, decel: 1020, spin: 12, speed: 600, w: 54, h: 32, spawnY: -122, scale: 1.55, chip: 16, knockback: 250, color: '#facc15' } },
      special2: { name: 'Sobras do Almoço',  baseDamage: 122, chip: 15, startup: 0.08, active: 0.20, recovery: 0.34, range: 118, height: 158, hitboxOffsetX: 10, hitboxOffsetY: 46, knockback: 220, launchY: -470, hitstun: 0.42, powerGain: 24, type: 'special', fxColor: '#84cc16', dashX: 145, dashY: -360 },
      super:    { name: 'VAI UMA CHUPETA?',  baseDamage: 250, chip: 38, startup: 0.18, active: 0.38, recovery: 0.35, range: 350, height: 125, hitboxOffsetX: 28, hitboxOffsetY: 32, knockback: 340, launchY: -320, hitstun: 0.62, powerCost: 100, type: 'super', fxColor: '#38bdf8', electricBeam: true, electricShock: true, shockText: 'VAI UMA CHUPETA?' },
      supreme:  { name: 'BOMBA DE PANO ATÔMICA', powerCost: 300, type: 'supreme', fxColor: '#84cc16', supremeStyle: 'stinky_nuke' },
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
    archetype: 'heavy',
    moves: {
      light:    { name: 'Direto do Kazan-sama',  fixedDamage: 32, chip: 0,  startup: 0.08, active: 0.11, recovery: 0.15, range: 118, height: 80,  hitboxOffsetX: 14,  hitboxOffsetY: 76, knockback: 160, hitstun: 0.23, powerGain: 11, type: 'mid', dashX: 105, fxColor: '#fde68a', swingArc: true },
      heavy:    { name: 'Gancho Brutal',         fixedDamage: 66, chip: 6,  startup: 0.14, active: 0.15, recovery: 0.25, range: 148, height: 130, hitboxOffsetX: 14,  hitboxOffsetY: 20, knockback: 250, launchY: -200, hitstun: 0.34, powerGain: 18, type: 'mid', dashX: 145, fxColor: '#fbbf24', swingArc: true, armor: true },
      kick:     { name: 'Pisão Esmagador',       fixedDamage: 70, chip: 5,  startup: 0.12, active: 0.15, recovery: 0.23, range: 100, height: 80,  hitboxOffsetX: 4,   hitboxOffsetY: 4,  knockback: 225, hitstun: 0.31, powerGain: 16, type: 'low', fxColor: '#f59e0b', groundWave: true },
      jump_kick:{ name: 'Mergulho Pesado',       chip: 0,  startup: 0.08, active: 0.22, recovery: 0.15, range: 124, height: 96, hitboxOffsetX: -24, hitboxOffsetY: 16, knockback: 190, hitstun: 0.28, powerGain: 14, type: 'high', fxColor: '#fbbf24' },
      special1: { name: 'Bola Giratória',        baseDamage: 96, chip: 18, startup: 0.15, active: 0.48, recovery: 0.36, hasCooldown: true, cooldown: 1.45, range: 148, height: 120, hitboxOffsetX: -56, hitboxOffsetY: 12, knockback: 320, launchY: -220, hitstun: 0.42, powerGain: 22, type: 'special', fxColor: '#fbbf24', sustainDashX: 575, bounceOnHit: true, bounceOnProjectile: true, armor: true },
      special2: { name: 'Salto Sísmico',         baseDamage: 100, chip: 18, startup: 0.15, active: 0.24, recovery: 0.40, range: 138, height: 124, hitboxOffsetX: -38, hitboxOffsetY: 8,  knockback: 260, launchY: -420, hitstun: 0.42, powerGain: 22, type: 'special', fxColor: '#f59e0b', dashX: 200, dashY: -400, groundWave: true, slamOnLand: true, armor: true },
      super:    { name: 'BARRIGADA SUPREMA',     baseDamage: 225, chip: 36, startup: 0.20, active: 0.46, recovery: 0.40, range: 168, height: 114, hitboxOffsetX: -52, hitboxOffsetY: 8,  knockback: 420, launchY: -400, hitstun: 0.60, powerCost: 100, type: 'super', fxColor: '#f97316', sustainDashX: 540, dashY: -300, groundWave: true, slamOnLand: true },
      supreme:  { name: 'METEORO DO KAZAN',      powerCost: 300, type: 'supreme', fxColor: '#f59e0b', supremeStyle: 'kazan_meteor' },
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
    archetype: 'zoner',
    moves: {
      light:    { name: 'Jab Rápido',       chip: 0,  startup: 0.06, active: 0.10, recovery: 0.12, range: 98,  height: 70, knockback: 120, hitstun: 0.21, powerGain: 11, type: 'mid' },
      heavy:    { name: 'Ratada',           baseDamage: 72, chip: 4,  startup: 0.12, active: 0.14, recovery: 0.20, range: 124, height: 76, knockback: 220, hitstun: 0.30, powerGain: 16, type: 'mid' },
      kick:     { name: 'Rabada',           baseDamage: 66, chip: 3,  startup: 0.09, active: 0.13, recovery: 0.17, range: 116, height: 85, knockback: 180, hitstun: 0.27, powerGain: 14, type: 'mid' },
      jump_kick:{ name: 'Chute Aéreo',      chip: 0,  startup: 0.06, active: 0.22, recovery: 0.11, range: 100, height: 75, knockback: 160, hitstun: 0.25, powerGain: 12, type: 'high' },
      special1: { name: 'Rato Teleguiado',  baseDamage: 104, chip: 16, startup: 0.15, active: 0.12, recovery: 0.30, cooldown: 1.50, range: 80,  height: 70, knockback: 220, hitstun: 0.28, powerGain: 18, type: 'special', fxColor: '#22d3ee', projectile: { anim: 'projectile', boomerang: true, arcReturn: true, flipOnReturn: true, singleHit: true, reboundOnHit: true, decel: 980, speed: 595, arcLift: 115, w: 95, h: 32, spawnY: -122, chip: 16, knockback: 230, scale: 1.55, color: '#22d3ee' } },
      special2: { name: 'Gancho',           baseDamage: 116, chip: 15, startup: 0.08, active: 0.20, recovery: 0.36, range: 114, height: 160, knockback: 205, launchY: -490, hitstun: 0.40, powerGain: 20, type: 'special', fxColor: '#38bdf8', dashX: 150, dashY: -390 },
      super:    { name: 'RATO ESPIRITUAL',  baseDamage: 245, chip: 38, startup: 0.20, active: 0.18, recovery: 0.36, range: 120, height: 120, knockback: 380, launchY: -380, hitstun: 0.56, powerCost: 100, type: 'super', fxColor: '#67e8f9', projectile: { anim: 'super_proj', speed: 625, w: 220, h: 112, spawnY: -64, chip: 38, knockback: 400, launchY: -360, scale: 1.45, color: '#22d3ee', piercing: true } },
      supreme:  { name: 'QUEDA DO RATO CELESTE', powerCost: 300, type: 'supreme', fxColor: '#22d3ee', supremeStyle: 'ratmaster_sky_drop' },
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
    archetype: 'footsie',
    moves: {
      light:    { name: 'Jab Veloz',        chip: 0,  startup: 0.06, active: 0.10, recovery: 0.12, range: 92,  height: 68,  hitboxOffsetX: 10,  hitboxOffsetY: 82, knockback: 125, hitstun: 0.21, powerGain: 10, type: 'mid' },
      heavy:    { name: 'Direto Longo',     chip: 4,  startup: 0.12, active: 0.14, recovery: 0.20, range: 102, height: 88,  hitboxOffsetX: 10,  hitboxOffsetY: 84, knockback: 225, hitstun: 0.31, powerGain: 15, type: 'mid' },
      kick:     { name: 'Vômito Vaginal',   baseDamage: 64, chip: 4, startup: 0.09, active: 0.18, recovery: 0.18, range: 110, height: 112, hitboxOffsetX: 12,  hitboxOffsetY: 6,  knockback: 210, hitstun: 0.30, powerGain: 15, type: 'low', fxColor: '#bef264' },
      jump_kick:{ name: 'Voadora Seca',     chip: 0,  startup: 0.06, active: 0.22, recovery: 0.11, range: 80,  height: 72,  hitboxOffsetX: 0,   hitboxOffsetY: 36, knockback: 165, hitstun: 0.25, powerGain: 12, type: 'high' },
      special1: { name: 'Pescoçada Elástica',baseDamage: 102, chip: 18, startup: 0.15, active: 0.22, recovery: 0.40, range: 256, height: 78,  hitboxOffsetX: 12,  hitboxOffsetY: 108, knockback: 270, hitstun: 0.28, powerGain: 20, type: 'special', fxColor: '#38bdf8' },
      special2: { name: 'Cabeçada Celeste', baseDamage: 112, chip: 15, startup: 0.08, active: 0.24, recovery: 0.36, range: 104, height: 205, hitboxOffsetX: -36, hitboxOffsetY: 30, knockback: 215, launchY: -500, hitstun: 0.42, powerGain: 21, type: 'special', fxColor: '#7dd3fc', dashX: 135, dashY: -400 },
      super:    { name: 'FÚRIA DO PESCOÇO', baseDamage: 240, chip: 38, startup: 0.24, active: 0.44, recovery: 0.38, range: 215, height: 149, hitboxOffsetX: 6,   hitboxOffsetY: 45, knockback: 410, launchY: -390, hitstun: 0.60, powerCost: 100, type: 'super', fxColor: '#fde047' },
      supreme:  { name: 'ESTOURO DA BOIADA', powerCost: 300, type: 'supreme', fxColor: '#facc15', supremeStyle: 'longneck_stampede' },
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
    archetype: 'zoner',
    moves: {
      light:    { name: 'Jab Tricolor',           chip: 0,  startup: 0.06, active: 0.10, recovery: 0.13, range: 98,  height: 70, knockback: 128, hitstun: 0.22, powerGain: 10, type: 'mid' },
      heavy:    { name: 'Direto de Craque',       baseDamage: 68, chip: 6,  startup: 0.12, active: 0.14, recovery: 0.21, range: 120, height: 75, knockback: 225, hitstun: 0.31, powerGain: 15, type: 'mid', armor: true },
      kick:     { name: 'Chute do Imortal',       baseDamage: 64, chip: 5,  startup: 0.09, active: 0.14, recovery: 0.18, range: 112, height: 85, knockback: 185, hitstun: 0.28, powerGain: 14, type: 'mid' },
      jump_kick:{ name: 'Voadora Tricolor',       chip: 0,  startup: 0.06, active: 0.22, recovery: 0.11, range: 98,  height: 75, knockback: 165, hitstun: 0.25, powerGain: 12, type: 'high' },
      special1: { name: 'Arremesso de Basquete',  baseDamage: 96, chip: 17, startup: 0.17, active: 0.14, recovery: 0.33, cooldown: 1.65, range: 90,  height: 75, knockback: 245, hitstun: 0.28, powerGain: 18, type: 'special', fxColor: '#f97316', projectile: { anim: 'projectile', boomerang: true, singleHit: true, reboundOnHit: true, decel: 1020, spin: 14, speed: 575, w: 96, h: 32, spawnY: -122, scale: 1.75, chip: 17, knockback: 245, color: '#f97316' } },
      special2: { name: 'Enterrada Ascendente',   baseDamage: 110, chip: 17, startup: 0.08, active: 0.20, recovery: 0.36, range: 114, height: 160, knockback: 215, launchY: -490, hitstun: 0.42, powerGain: 21, type: 'special', fxColor: '#38bdf8', dashX: 145, dashY: -390, armor: true },
      super:    { name: 'ESTRELA DE DAVI GIGANTE',baseDamage: 238, chip: 34, startup: 0.25, active: 0.20, recovery: 0.36, range: 120, height: 130, knockback: 400, launchY: -380, hitstun: 0.58, powerCost: 100, type: 'super', fxColor: '#fde047', projectile: { anim: 'super_proj', speed: 540, w: 160, h: 112, spawnY: -64, scale: 1.6, chip: 34, knockback: 400, launchY: -380, color: '#fde047', piercing: true, spin: 3.5 } },
      supreme:  { name: 'ENTERRADA DO MENORÁ',    powerCost: 300, type: 'supreme', fxColor: '#38bdf8', supremeStyle: 'jobson_menorah' },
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
    archetype: 'brawler',
    moves: {
      light:    { name: 'Soco Rápido',             chip: 0,  startup: 0.06, active: 0.10, recovery: 0.13, range: 102, height: 72, knockback: 130, hitstun: 0.22, powerGain: 11, type: 'mid' },
      heavy:    { name: 'Xeque-Mate',              baseDamage: 74, chip: 5,  startup: 0.12, active: 0.16, recovery: 0.20, range: 134, height: 84, knockback: 235, hitstun: 0.32, powerGain: 17, type: 'mid', dashX: 115, fxColor: '#fde68a' },
      kick:     { name: 'Chute do Espectro',       baseDamage: 68, chip: 4,  startup: 0.09, active: 0.14, recovery: 0.18, range: 120, height: 86, knockback: 190, hitstun: 0.28, powerGain: 15, type: 'mid' },
      jump_kick:{ name: 'Voadora Foco Total',      chip: 0,  startup: 0.06, active: 0.22, recovery: 0.11, range: 102, height: 75, knockback: 165, hitstun: 0.25, powerGain: 12, type: 'high' },
      special1: { name: 'Cordão Bumerangue',       baseDamage: 80,  chip: 15, startup: 0.14, active: 0.14, recovery: 0.28, range: 90,  height: 75, knockback: 185, hitstun: 0.28, powerGain: 18, type: 'special', fxColor: '#facc15', projectile: { anim: 'projectile', boomerang: true, decel: 1180, spin: 18, speed: 630, w: 72, h: 32, spawnY: -122, scale: 1.75, returnBaseDamage: 54, chip: 15, knockback: 185, color: '#facc15' } },
      special2: { name: 'Gancho Sensorial',        baseDamage: 120, chip: 16, startup: 0.08, active: 0.20, recovery: 0.35, range: 118, height: 166, knockback: 215, launchY: -500, hitstun: 0.42, powerGain: 23, type: 'special', fxColor: '#38bdf8', dashX: 152, dashY: -400 },
      super:    { name: 'CONTATO VISUAL PROIBIDO', baseDamage: 125, chip: 22, startup: 0.22, active: 0.72, recovery: 0.34, range: 240, height: 220, knockback: 0, launchY: 0, hitstun: 0.25, powerCost: 100, type: 'super', fxColor: '#67e8f9', freezeAura: true, freezeDuration: 2.7, auraMaxRadius: 240, auraText: 'CONTATO VISUAL PROIBIDO!' },
      supreme:  { name: 'DOMÍNIO DO XEQUE-MATE',   powerCost: 300, type: 'supreme', fxColor: '#facc15', supremeStyle: 'autista_chess' },
    }
  },
  {
    id: 'kadu',
    name: 'CARL BIGHOUSE',
    subtitle: 'Fúria Conjugal',
    weightClass: 'medium',
    accent: '#ef4444',
    accentDark: '#7f1d1d',
    scale: 2.25,
    archetype: 'brawler',
    koWalkOff: true,
    moves: {
      light:    { name: 'Tapão da Doutora',    chip: 0,  startup: 0.06, active: 0.11, recovery: 0.13, range: 112, height: 82, hitboxOffsetX: 6,   hitboxOffsetY: 56, knockback: 135, hitstun: 0.22, powerGain: 10, type: 'mid', fxColor: '#fca5a5' },
      heavy:    { name: 'Chute Bêbado',        chip: 5,  startup: 0.12, active: 0.16, recovery: 0.21, range: 128, height: 92, hitboxOffsetX: 10,  hitboxOffsetY: 42, knockback: 235, hitstun: 0.32, powerGain: 16, type: 'mid', dashX: 90, fxColor: '#f87171' },
      kick:     { name: 'Chute da Esposa',     baseDamage: 66, chip: 4, startup: 0.09, active: 0.15, recovery: 0.18, range: 138, height: 94, hitboxOffsetX: 14, hitboxOffsetY: 48, knockback: 205, hitstun: 0.28, powerGain: 14, type: 'mid', fxColor: '#ef4444' },
      jump_kick:{ name: 'Voadora Conjugal',    chip: 0,  startup: 0.06, active: 0.22, recovery: 0.11, range: 106, height: 78, knockback: 165, hitstun: 0.25, powerGain: 12, type: 'high' },
      special1: { name: 'Xingo Explosivo',     baseDamage: 105, chip: 18, startup: 0.17, active: 0.16, recovery: 0.30, cooldown: 1.55, range: 90,  height: 75, knockback: 255, hitstun: 0.28, powerGain: 18, type: 'special', fxColor: '#ef4444', projectile: { anim: 'projectile', fadeOut: true, maxRange: 255, fadeRange: 79, speed: 540, w: 74, h: 32, spawnY: -122, scale: 1.35, chip: 18, knockback: 255, color: '#ef4444' } },
      special2: { name: 'Gancho da Lata',      baseDamage: 115, chip: 16, startup: 0.08, active: 0.22, recovery: 0.36, range: 118, height: 170, knockback: 215, launchY: -500, hitstun: 0.42, powerGain: 21, type: 'special', fxColor: '#f87171', dashX: 140, dashY: -400 },
      super:    { name: 'VAI EMBORA DAQUI',    baseDamage: 245, chip: 40, startup: 0.18, active: 0.56, recovery: 0.36, range: 190, height: 128, hitboxOffsetX: -30, hitboxOffsetY: 16, knockback: 460, launchY: -410, hitstun: 0.62, powerCost: 100, type: 'super', fxColor: '#ef4444', sustainDashX: 520, overheadText: 'VAI EMBORA DAQUI!' },
      supreme:  { name: 'EXTRAÇÃO EXPLOSIVA',  powerCost: 300, type: 'supreme', fxColor: '#ef4444', supremeStyle: 'kadu_dentist' },
    }
  },
  {
    id: 'trespernas',
    name: '3 PERNAS',
    subtitle: 'O Craque da Terceira Perna',
    weightClass: 'medium',
    accent: '#2dd4bf',
    accentDark: '#0f766e',
    scale: 2.3,
    archetype: 'brawler',
    unlockable: true,
    unlockOrder: 1,
    moves: {
      light:    { name: 'Jab de Toalha',        chip: 0,  startup: 0.06, active: 0.11, recovery: 0.12, range: 108, height: 74, knockback: 135, hitstun: 0.23, powerGain: 12, type: 'mid', fxColor: '#99f6e4' },
      heavy:    { name: 'Direto do Chapéu',     baseDamage: 76, chip: 5,  startup: 0.11, active: 0.16, recovery: 0.19, range: 140, height: 84, knockback: 240, hitstun: 0.33, powerGain: 17, type: 'mid', dashX: 118, fxColor: '#5eead4' },
      kick:     { name: 'Terceira Perna',       baseDamage: 72, chip: 4, startup: 0.09, active: 0.17, recovery: 0.18, range: 156, height: 92, hitboxOffsetX: 12, hitboxOffsetY: 40, knockback: 215, hitstun: 0.30, powerGain: 15, type: 'mid', fxColor: '#fde68a' },
      jump_kick:{ name: 'Voadora Mola',         chip: 0,  startup: 0.06, active: 0.22, recovery: 0.11, range: 122, height: 80, knockback: 175, hitstun: 0.26, powerGain: 12, type: 'high', fxColor: '#fde68a' },
      special1: { name: 'Saque Viagem',         baseDamage: 110, chip: 18, startup: 0.16, active: 0.15, recovery: 0.27, cooldown: 1.30, range: 92, height: 76, knockback: 250, hitstun: 0.30, powerGain: 20, type: 'special', fxColor: '#fde047', projectile: { anim: 'projectile', fadeOut: true, maxRange: 275, fadeRange: 79, speed: 630, w: 58, h: 42, spawnY: -118, scale: 1.7, chip: 18, knockback: 250, color: '#fde047', spin: 12 } },
      special2: { name: 'Cortada Ascendente',   baseDamage: 122, chip: 16, startup: 0.08, active: 0.22, recovery: 0.34, range: 122, height: 172, knockback: 220, launchY: -500, hitstun: 0.43, powerGain: 22, type: 'special', fxColor: '#38bdf8', dashX: 150, dashY: -400 },
      super:    { name: 'SAQUE DE FOGO',        baseDamage: 255, chip: 38, startup: 0.36, active: 0.22, recovery: 0.34, range: 126, height: 124, knockback: 430, launchY: -360, hitstun: 0.60, powerCost: 100, type: 'super', fxColor: '#f97316', projectile: { anim: 'super_proj', speed: 610, w: 124, h: 104, spawnY: -92, scale: 3.4, chip: 38, knockback: 430, launchY: -360, color: '#f97316', piercing: true, spin: 4 } },
      supreme:  { name: 'METEORO FLAMEJANTE',   powerCost: 300, type: 'supreme', fxColor: '#f97316', supremeStyle: 'trespernas_meteor' },
    }
  },
  {
    id: 'motohacker',
    name: 'O MOTOHACKER',
    subtitle: 'Entregador do Glitch',
    weightClass: 'heavy',
    accent: '#38bdf8',
    accentDark: '#1d4ed8',
    scale: 2.25,
    archetype: 'brawler',
    unlockable: true,
    unlockOrder: 3,
    moves: {
      light:    { name: 'Soco no Guidão',       chip: 0,  startup: 0.06, active: 0.11, recovery: 0.13, range: 112, height: 78, knockback: 130, hitstun: 0.22, powerGain: 10, type: 'mid', fxColor: '#7dd3fc' },
      heavy:    { name: 'Chicote de Traseira',  chip: 5,  startup: 0.12, active: 0.15, recovery: 0.21, range: 142, height: 86, knockback: 235, hitstun: 0.32, powerGain: 16, type: 'mid', dashX: 110, fxColor: '#38bdf8', armor: true },
      kick:     { name: 'Zerinho 360°',         baseDamage: 64, chip: 4, startup: 0.10, active: 0.18, recovery: 0.19, range: 144, height: 88, hitboxOffsetX: -18, hitboxOffsetY: 16, knockback: 215, hitstun: 0.30, powerGain: 14, type: 'low', fxColor: '#f97316', groundWave: true },
      jump_kick:{ name: 'RL Aéreo',             chip: 0,  startup: 0.06, active: 0.22, recovery: 0.12, range: 118, height: 82, knockback: 175, hitstun: 0.26, powerGain: 12, type: 'high', fxColor: '#38bdf8' },
      special1: { name: 'Entrega Expressa',     baseDamage: 100, chip: 18, startup: 0.18, active: 0.14, recovery: 0.30, cooldown: 1.50, range: 96, height: 75, knockback: 240, hitstun: 0.28, powerGain: 18, type: 'special', fxColor: '#f97316', projectile: { anim: 'projectile', fadeOut: true, maxRange: 255, fadeRange: 79, speed: 560, w: 62, h: 30, spawnY: -120, scale: 1.5, chip: 18, knockback: 240, color: '#f97316', spin: 12 } },
      special2: { name: 'Grau Ascendente',      baseDamage: 110, chip: 16, startup: 0.08, active: 0.22, recovery: 0.36, range: 122, height: 168, knockback: 220, launchY: -495, hitstun: 0.42, powerGain: 22, type: 'special', fxColor: '#38bdf8', dashX: 160, dashY: -395, armor: true },
      super:    { name: 'HACKEAMENTO FATAL',    baseDamage: 240, chip: 40, startup: 0.50, active: 0.42, recovery: 0.30, range: 195, height: 132, hitboxOffsetX: -24, hitboxOffsetY: 14, knockback: 450, launchY: -390, hitstun: 0.62, powerCost: 100, type: 'super', fxColor: '#22d3ee', sustainDashX: 680, teleportBehindDash: true, preTeleportStart: 0.16, preTeleportDashX: 310, teleportBehindDist: 215, electricShock: true },
      supreme:  { name: 'BONDE DOS MOTOBOYS',   powerCost: 300, type: 'supreme', fxColor: '#f97316', supremeStyle: 'motohacker_gang' },
    }
  },
  {
    id: 'anaobombado',
    name: 'ANÃO BOMBADO',
    subtitle: 'O Rei da Trembolona',
    weightClass: 'heavy',
    accent: '#22c55e',
    accentDark: '#14532d',
    scale: 2.05,
    archetype: 'tank',
    unlockable: true,
    unlockOrder: 2,
    moves: {
      light:    { name: 'Rosca Direta',          chip: 0,  startup: 0.06, active: 0.11, recovery: 0.13, range: 92,  height: 68, hitboxOffsetX: 4, hitboxOffsetY: 22, knockback: 135, hitstun: 0.22, powerGain: 11, type: 'mid', fxColor: '#86efac' },
      heavy:    { name: 'Halterada Bruta',       chip: 6,  startup: 0.12, active: 0.16, recovery: 0.22, range: 112, height: 76, hitboxOffsetX: 6, hitboxOffsetY: 22, knockback: 245, hitstun: 0.34, powerGain: 17, type: 'mid', dashX: 115, fxColor: '#22c55e', armor: true },
      kick:     { name: 'Cadeira Extensora',     baseDamage: 68, chip: 5, startup: 0.10, active: 0.17, recovery: 0.19, range: 124, height: 78, hitboxOffsetX: 6, hitboxOffsetY: 20, knockback: 220, hitstun: 0.30, powerGain: 15, type: 'mid', fxColor: '#fde047' },
      jump_kick:{ name: 'Mergulho de Haltere',   chip: 0,  startup: 0.06, active: 0.22, recovery: 0.12, range: 98,  height: 72, hitboxOffsetX: 4, hitboxOffsetY: 16, knockback: 180, hitstun: 0.26, powerGain: 12, type: 'high', fxColor: '#22c55e' },
      special1: { name: 'Desenvolvimento Sísmico', baseDamage: 110, chip: 18, startup: 0.14, active: 0.18, recovery: 0.32, cooldown: 1.35, range: 118, height: 108, hitboxOffsetX: 4, hitboxOffsetY: 20, knockback: 265, hitstun: 0.36, powerGain: 20, type: 'special', fxColor: '#f59e0b', dashX: 155, groundWave: true, armor: true },
      special2: { name: 'Leg Press Anti-Aéreo',  baseDamage: 118, chip: 18, startup: 0.08, active: 0.22, recovery: 0.35, range: 120, height: 152, hitboxOffsetX: 6, hitboxOffsetY: 24, knockback: 235, launchY: -505, hitstun: 0.44, powerGain: 22, type: 'special', fxColor: '#fb923c', dashX: 125, dashY: -360, armor: true },
      super:    { name: 'FAKE NATTY!',           baseDamage: 160, chip: 24, startup: 0.24, active: 0.20, recovery: 0.34, range: 98, height: 84, knockback: 260, launchY: -180, hitstun: 0.38, powerCost: 100, type: 'super', fxColor: '#22c55e', projectile: { anim: 'projectile', speed: 690, w: 92, h: 28, spawnY: -86, scale: 0.92, chip: 24, knockback: 260, color: '#22c55e', isSuper: true, steroidDart: true } },
      supreme:  { name: 'METEORO DA ACADEMIA',   powerCost: 300, type: 'supreme', fxColor: '#f59e0b', supremeStyle: 'dwarf_meteor' },
    }
  },
  {
    id: 'bruxo',
    name: 'BRUXO ILLUMINATTI',
    subtitle: 'Senhor do Grimório',
    weightClass: 'light',
    accent: '#3b82f6',
    accentDark: '#1e3a8a',
    scale: 2.05,
    archetype: 'zoner',
    isFinalBoss: true,
    unlockable: true,
    unlockOrder: 4,
    moves: {
      light:    { name: 'Bola de Fogo',          baseDamage: 52, chip: 6,  startup: 0.08, active: 0.11, recovery: 0.14, range: 98,  height: 76, knockback: 145, hitstun: 0.24, powerGain: 14, type: 'mid', fxColor: '#f97316', projectile: { speed: 750, w: 46, h: 34, spawnY: -108, scale: 1.0, chip: 6, knockback: 145, color: '#f97316', orbStyle: 'fireball' } },
      heavy:    { name: 'Livração Arcana',       baseDamage: 84, chip: 6,  startup: 0.08, active: 0.15, recovery: 0.16, range: 148, height: 88, knockback: 235, hitstun: 0.32, powerGain: 18, type: 'mid', fxColor: '#fbbf24' },
      kick:     { name: 'Espada Dourada',        baseDamage: 78, chip: 5,  startup: 0.08, active: 0.16, recovery: 0.16, range: 172, height: 96, knockback: 225, hitstun: 0.30, powerGain: 16, type: 'mid', fxColor: '#fde047' },
      jump_kick:{ name: 'Corte Astral Aéreo',    baseDamage: 68, chip: 0,  startup: 0.06, active: 0.22, recovery: 0.11, range: 132, height: 86, knockback: 175, hitstun: 0.26, powerGain: 13, type: 'high', fxColor: '#fde047' },
      special1: { name: 'Cabeça de Cabra',       baseDamage: 122, chip: 20, startup: 0.15, active: 0.14, recovery: 0.25, cooldown: 1.15, range: 92, height: 76, knockback: 270, hitstun: 0.32, powerGain: 22, type: 'special', fxColor: '#ef4444', projectile: { anim: 'projectile', speed: 640, w: 76, h: 48, spawnY: -112, scale: 1.25, chip: 20, knockback: 270, color: '#ef4444' } },
      special2: { name: 'Punho do Portal',       baseDamage: 132, chip: 18, startup: 0.42, active: 0.24, recovery: 0.30, cooldown: 1.35, range: 142, height: 185, knockback: 245, launchY: -490, hitstun: 0.44, powerGain: 24, type: 'special', fxColor: '#38bdf8', portalFist: true },
      super:    { name: 'CAVALGADA DO BODE',     baseDamage: 270, chip: 42, startup: 0.18, active: 0.56, recovery: 0.28, range: 182, height: 132, knockback: 460, launchY: -380, hitstun: 0.60, powerCost: 100, type: 'super', fxColor: '#a855f7', sustainDashX: 710 },
      supreme:  { name: 'GRIMÓRIO PROIBIDO',     powerCost: 300, type: 'supreme', fxColor: '#ef4444', supremeStyle: 'bruxo_book' },
    }
  }
];

export const ROSTER = RAW_ROSTER.map(resolveFighter);

// NPC-only Phase 2 transformation for Bruxo Illuminatti in Story/Arcade mode (NOT in selectable ROSTER!)
export const DEMON_BOSS = resolveFighter({
  id: 'demonio',
  name: 'DEMÔNIO',
  subtitle: 'Fase 2 · A Besta Profana',
  weightClass: 'heavy',
  accent: '#dc2626',
  accentDark: '#450a0a',
  scale: 2.22,
  archetype: 'bruiser',
  npcOnly: true,
  moves: {
    light:    { name: 'Jab Infernal',          chip: 0,  startup: 0.07, active: 0.12, recovery: 0.14, range: 118, height: 80, knockback: 165, hitstun: 0.24, powerGain: 12, type: 'mid', fxColor: '#ef4444' },
    heavy:    { name: 'Garras da Perdição',    chip: 7,  startup: 0.12, active: 0.18, recovery: 0.22, range: 148, height: 94, knockback: 265, hitstun: 0.35, powerGain: 18, type: 'mid', dashX: 135, fxColor: '#dc2626', armor: true },
    kick:     { name: 'Coice do Abismo',       baseDamage: 72, chip: 5,  startup: 0.10, active: 0.16, recovery: 0.20, range: 144, height: 86, knockback: 245, hitstun: 0.32, powerGain: 15, type: 'mid', fxColor: '#f97316' },
    jump_kick:{ name: 'Queda de Casco',        chip: 0,  startup: 0.06, active: 0.22, recovery: 0.12, range: 122, height: 86, knockback: 195, hitstun: 0.28, powerGain: 12, type: 'high', fxColor: '#dc2626' },
    special1: { name: 'Fissura Demoníaca',     baseDamage: 118, chip: 20, startup: 0.14, active: 0.20, recovery: 0.32, cooldown: 1.30, range: 156, height: 124, knockback: 290, hitstun: 0.38, powerGain: 20, type: 'special', fxColor: '#ef4444', dashX: 185, groundWave: true, armor: true },
    special2: { name: 'Uppercut Profano',      baseDamage: 124, chip: 18, startup: 0.09, active: 0.22, recovery: 0.36, range: 132, height: 182, knockback: 250, launchY: -520, hitstun: 0.44, powerGain: 22, type: 'special', fxColor: '#f97316', dashX: 145, dashY: -390, armor: true },
    super:    { name: 'FÚRIA DO BODE',         baseDamage: 265, chip: 42, startup: 0.20, active: 0.56, recovery: 0.30, range: 175, height: 135, knockback: 490, launchY: -410, hitstun: 0.62, powerCost: 100, type: 'super', fxColor: '#dc2626', sustainDashX: 690, armor: true },
    supreme:  { name: 'GRIMÓRIO PROIBIDO',     powerCost: 300, type: 'supreme', fxColor: '#dc2626', supremeStyle: 'bruxo_book' },
  }
});

export const DUMMY_FIGHTER = resolveFighter({
  id: 'dummy',
  name: 'BONECO DE TREINO',
  subtitle: 'Instrutor Ragdoll',
  weightClass: 'medium',
  accent: '#38bdf8',
  accentDark: '#0369a1',
  scale: 2.15,
  archetype: 'brawler',
  moves: {
    light:    { name: 'Soco de Pano',     baseDamage: 24, chip: 0,  startup: 0.16, active: 0.12, recovery: 0.24, range: 96,  height: 70, knockback: 110, hitstun: 0.20, powerGain: 8,  type: 'mid' },
    heavy:    { name: 'Chicotada Lenta',  baseDamage: 48, chip: 3,  startup: 0.32, active: 0.14, recovery: 0.32, range: 122, height: 82, knockback: 165, hitstun: 0.26, powerGain: 12, type: 'mid', fxColor: '#fbbf24' },
    kick:     { name: 'Rasteira de Pano', baseDamage: 36, chip: 2,  startup: 0.22, active: 0.14, recovery: 0.26, range: 112, height: 68, knockback: 140, hitstun: 0.24, powerGain: 10, type: 'low', fxColor: '#38bdf8' },
    jump_kick:{ name: 'Pulo Ragdoll',     baseDamage: 38, chip: 0,  startup: 0.10, active: 0.22, recovery: 0.14, range: 96,  height: 75, knockback: 145, hitstun: 0.24, powerGain: 10, type: 'high' },
    special1: { name: 'Botão Arremessado',baseDamage: 55, chip: 10, startup: 0.22, active: 0.14, recovery: 0.34, cooldown: 1.4, range: 85, height: 70, knockback: 180, hitstun: 0.24, powerGain: 14, type: 'special', fxColor: '#38bdf8', projectile: { anim: 'projectile', speed: 430, w: 46, h: 28, spawnY: -108, scale: 1.45, chip: 10, knockback: 180, color: '#38bdf8' } },
    special2: { name: 'Gancho de Espuma', baseDamage: 72, chip: 10, startup: 0.14, active: 0.18, recovery: 0.34, range: 105, height: 150, knockback: 190, launchY: -410, hitstun: 0.36, powerGain: 16, type: 'special', fxColor: '#fde047', dashX: 110, dashY: -340 },
    super:    { name: 'FURACÃO RAGDOLL',  baseDamage: 160, chip: 24, startup: 0.22, active: 0.36, recovery: 0.38, range: 150, height: 120, knockback: 320, launchY: -340, hitstun: 0.50, powerCost: 100, type: 'super', fxColor: '#facc15' },
  },
});
