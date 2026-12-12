// Extensible Fighter Roster Configuration
// To add a new character later:
// 1. Run tools/build_atlases.py to generate assets/sprites/<id>.png + .json and assets/portraits/<id>.png
// 2. Add a new entry to ROSTER below!

export const ROSTER = [
  {
    id: 'stinky',
    name: 'PANO DE PIA',
    subtitle: 'Mecânico da Oficina',
    accent: '#f97316',
    accentDark: '#7c2d12',
    scale: 2.35,
    maxHp: 950,
    walkSpeed: 215,
    dashSpeed: 430,
    jumpForce: 670,
    archetype: 'brawler',
    moves: {
      light:    { name: 'Jab de Graxa',            damage: 45,  chip: 0,  startup: 0.07, active: 0.11, recovery: 0.14, range: 98,  height: 70, knockback: 130, hitstun: 0.22, powerGain: 10, type: 'mid' },
      heavy:    { name: 'Direto de Oficina',       damage: 85,  chip: 5,  startup: 0.13, active: 0.14, recovery: 0.22, range: 118, height: 75, knockback: 230, hitstun: 0.32, powerGain: 16, type: 'mid' },
      kick:     { name: 'Chute de Botina',         damage: 70,  chip: 4,  startup: 0.10, active: 0.13, recovery: 0.19, range: 112, height: 85, knockback: 185, hitstun: 0.28, powerGain: 14, type: 'mid' },
      jump_kick:{ name: 'Voadora Mecânica',        damage: 65,  chip: 0,  startup: 0.07, active: 0.22, recovery: 0.12, range: 96,  height: 75, knockback: 165, hitstun: 0.26, powerGain: 12, type: 'high' },
      special1: { name: 'Arremesso de Ferramenta', damage: 105, chip: 24, startup: 0.13, active: 0.14, recovery: 0.22, range: 95, height: 80, knockback: 250, hitstun: 0.36, powerGain: 18, type: 'special', fxColor: '#f97316', projectile: { anim: 'tools', randomFrame: true, spin: 14, speed: 560, w: 54, h: 54, scale: 1.85, damage: 105, chip: 24, knockback: 250, color: '#f97316' } },
      special2: { name: 'Gancho de Fuligem',       damage: 120, chip: 16, startup: 0.09, active: 0.20, recovery: 0.30, range: 115, height: 155, knockback: 220, launchY: -470, hitstun: 0.42, powerGain: 22, type: 'special', fxColor: '#f97316', dashX: 140, dashY: -360 },
      super:    { name: 'CHUVA DE FERRAMENTAS',    damage: 245, chip: 38, startup: 0.20, active: 0.32, recovery: 0.30, range: 180, height: 130, knockback: 340, launchY: -320, hitstun: 0.56, powerCost: 100, type: 'super', fxColor: '#fb923c', projectile: { anim: 'tools', randomFrame: true, spin: 18, volley: 5, speed: 630, w: 54, h: 54, scale: 1.9, damage: 64, chip: 12, knockback: 210, launchY: -220, color: '#fb923c', isSuper: true } },
    }
  },
  {
    id: 'kazan',
    name: 'KAZAN',
    subtitle: 'Tanque da Bola Giratória',
    accent: '#f59e0b',
    accentDark: '#92400e',
    scale: 2.08,
    maxHp: 1180,
    walkSpeed: 190,
    dashSpeed: 410,
    jumpForce: 640,
    archetype: 'heavy',
    moves: {
      light:    { name: 'Direto do Kazan',  damage: 54,  chip: 0,  startup: 0.07, active: 0.12, recovery: 0.14, range: 112, height: 78, knockback: 165, hitstun: 0.24, powerGain: 11, type: 'mid', dashX: 120, fxColor: '#fde68a', swingArc: true },
      heavy:    { name: 'Gancho Brutal',    damage: 98,  chip: 8,  startup: 0.12, active: 0.16, recovery: 0.22, range: 126, height: 110, knockback: 260, launchY: -220, hitstun: 0.36, powerGain: 18, type: 'mid', dashX: 170, fxColor: '#fbbf24', swingArc: true },
      kick:     { name: 'Pisão Esmagador',  damage: 84,  chip: 6,  startup: 0.11, active: 0.16, recovery: 0.21, range: 138, height: 85, knockback: 235, hitstun: 0.32, powerGain: 16, type: 'low', fxColor: '#f59e0b', groundWave: true },
      jump_kick:{ name: 'Mergulho Pesado',  damage: 78,  chip: 0,  startup: 0.08, active: 0.24, recovery: 0.14, range: 112, height: 85, knockback: 195, hitstun: 0.30, powerGain: 14, type: 'high', fxColor: '#fbbf24' },
      special1: { name: 'Bola Giratória',   damage: 135, chip: 22, startup: 0.09, active: 0.54, recovery: 0.22, range: 118, height: 100, knockback: 340, launchY: -240, hitstun: 0.44, powerGain: 24, type: 'special', fxColor: '#fbbf24', sustainDashX: 620, bounceOnHit: true },
      special2: { name: 'Salto Sísmico',    damage: 130, chip: 22, startup: 0.14, active: 0.26, recovery: 0.28, range: 150, height: 120, knockback: 270, launchY: -440, hitstun: 0.44, powerGain: 22, type: 'special', fxColor: '#f59e0b', dashX: 220, dashY: -420, groundWave: true, slamOnLand: true },
      super:    { name: 'BARRIGADA SUPREMA',damage: 265, chip: 42, startup: 0.18, active: 0.48, recovery: 0.32, range: 215, height: 120, knockback: 440, launchY: -420, hitstun: 0.62, powerCost: 100, type: 'super', fxColor: '#f97316', sustainDashX: 560, dashY: -310, groundWave: true, slamOnLand: true },
    }
  },
  {
    id: 'ratmaster',
    name: 'DANILO FIM-DO-RATO',
    subtitle: 'Invocador do Rato Espiritual',
    accent: '#22d3ee',
    accentDark: '#0e7490',
    scale: 2.25,
    maxHp: 960,
    walkSpeed: 245,
    dashSpeed: 495,
    jumpForce: 710,
    archetype: 'zoner',
    moves: {
      light:    { name: 'Jab Rápido',       damage: 40,  chip: 0,  startup: 0.06, active: 0.10, recovery: 0.12, range: 96,  height: 70, knockback: 120, hitstun: 0.21, powerGain: 10, type: 'mid' },
      heavy:    { name: 'Soco do Rato',     damage: 80,  chip: 5,  startup: 0.12, active: 0.14, recovery: 0.20, range: 122, height: 75, knockback: 220, hitstun: 0.30, powerGain: 15, type: 'mid' },
      kick:     { name: 'Chute Relâmpago',  damage: 66,  chip: 4,  startup: 0.09, active: 0.13, recovery: 0.17, range: 114, height: 85, knockback: 180, hitstun: 0.27, powerGain: 13, type: 'mid' },
      jump_kick:{ name: 'Chute Aéreo',      damage: 62,  chip: 0,  startup: 0.06, active: 0.22, recovery: 0.11, range: 98,  height: 75, knockback: 160, hitstun: 0.25, powerGain: 12, type: 'high' },
      special1: { name: 'Rato Espiritual',  damage: 95,  chip: 16, startup: 0.14, active: 0.12, recovery: 0.24, range: 80,  height: 70, knockback: 220, hitstun: 0.34, powerGain: 18, type: 'special', fxColor: '#22d3ee', projectile: { anim: 'projectile', speed: 560, w: 95, h: 52, damage: 95, chip: 16, knockback: 230, scale: 1.55, color: '#22d3ee' } },
      special2: { name: 'Gancho Espiritual',damage: 112, chip: 15, startup: 0.08, active: 0.20, recovery: 0.28, range: 112, height: 160, knockback: 205, launchY: -490, hitstun: 0.40, powerGain: 20, type: 'special', fxColor: '#38bdf8', dashX: 150, dashY: -390 },
      super:    { name: 'FERA RATO GIGANTE',damage: 240, chip: 40, startup: 0.20, active: 0.18, recovery: 0.30, range: 120, height: 120, knockback: 380, launchY: -380, hitstun: 0.56, powerCost: 100, type: 'super', fxColor: '#67e8f9', projectile: { anim: 'super_proj', speed: 620, w: 220, h: 145, damage: 240, chip: 40, knockback: 400, launchY: -360, scale: 1.45, color: '#22d3ee', piercing: true } },
    }
  },
  {
    id: 'longneck',
    name: 'SECÃO',
    subtitle: 'Mestre do Pescoço Elástico',
    accent: '#38bdf8',
    accentDark: '#0369a1',
    scale: 2.25,
    maxHp: 980,
    walkSpeed: 235,
    dashSpeed: 475,
    jumpForce: 700,
    archetype: 'footsie',
    moves: {
      light:    { name: 'Jab Veloz',        damage: 42,  chip: 0,  startup: 0.06, active: 0.10, recovery: 0.12, range: 98,  height: 70, knockback: 125, hitstun: 0.21, powerGain: 10, type: 'mid' },
      heavy:    { name: 'Direto Longo',     damage: 82,  chip: 5,  startup: 0.12, active: 0.14, recovery: 0.20, range: 128, height: 75, knockback: 225, hitstun: 0.31, powerGain: 15, type: 'mid' },
      kick:     { name: 'Chute Giratório',  damage: 68,  chip: 4,  startup: 0.09, active: 0.13, recovery: 0.18, range: 118, height: 85, knockback: 190, hitstun: 0.28, powerGain: 14, type: 'mid' },
      jump_kick:{ name: 'Voadora Seca',     damage: 64,  chip: 0,  startup: 0.06, active: 0.22, recovery: 0.11, range: 100, height: 75, knockback: 165, hitstun: 0.25, powerGain: 12, type: 'high' },
      special1: { name: 'Pescoçada Elástica',damage: 118,chip: 18, startup: 0.13, active: 0.24, recovery: 0.26, range: 265, height: 95, knockback: 270, hitstun: 0.38, powerGain: 20, type: 'special', fxColor: '#38bdf8' },
      special2: { name: 'Cabeçada Celeste', damage: 115, chip: 16, startup: 0.08, active: 0.20, recovery: 0.28, range: 115, height: 170, knockback: 210, launchY: -500, hitstun: 0.42, powerGain: 21, type: 'special', fxColor: '#7dd3fc', dashX: 135, dashY: -400 },
      super:    { name: 'FÚRIA DO PESCOÇO', damage: 250, chip: 40, startup: 0.18, active: 0.38, recovery: 0.30, range: 310, height: 140, knockback: 390, launchY: -380, hitstun: 0.58, powerCost: 100, type: 'super', fxColor: '#fde047' },
    }
  },
  {
    id: 'jobson',
    name: 'JOBSON',
    subtitle: 'Craque do Basquete Tricolor',
    accent: '#0ea5e9',
    accentDark: '#0369a1',
    scale: 2.35,
    maxHp: 1000,
    walkSpeed: 235,
    dashSpeed: 475,
    jumpForce: 700,
    archetype: 'zoner',
    moves: {
      light:    { name: 'Jab Tricolor',           damage: 44,  chip: 0,  startup: 0.06, active: 0.10, recovery: 0.13, range: 98,  height: 70, knockback: 128, hitstun: 0.22, powerGain: 10, type: 'mid' },
      heavy:    { name: 'Direto de Craque',       damage: 84,  chip: 5,  startup: 0.12, active: 0.14, recovery: 0.21, range: 120, height: 75, knockback: 225, hitstun: 0.31, powerGain: 15, type: 'mid' },
      kick:     { name: 'Chute do Imortal',       damage: 68,  chip: 4,  startup: 0.09, active: 0.14, recovery: 0.18, range: 112, height: 85, knockback: 185, hitstun: 0.28, powerGain: 14, type: 'mid' },
      jump_kick:{ name: 'Voadora Tricolor',       damage: 64,  chip: 0,  startup: 0.06, active: 0.22, recovery: 0.11, range: 98,  height: 75, knockback: 165, hitstun: 0.25, powerGain: 12, type: 'high' },
      special1: { name: 'Arremesso de Basquete',  damage: 102, chip: 22, startup: 0.16, active: 0.14, recovery: 0.22, range: 90,  height: 75, knockback: 245, hitstun: 0.36, powerGain: 18, type: 'special', fxColor: '#f97316', projectile: { anim: 'projectile', speed: 580, w: 96, h: 50, scale: 1.75, damage: 102, chip: 22, knockback: 245, color: '#f97316' } },
      special2: { name: 'Enterrada Ascendente',   damage: 118, chip: 16, startup: 0.08, active: 0.20, recovery: 0.28, range: 114, height: 160, knockback: 215, launchY: -490, hitstun: 0.42, powerGain: 21, type: 'special', fxColor: '#38bdf8', dashX: 145, dashY: -390 },
      super:    { name: 'ESTRELA DE DAVI GIGANTE',damage: 255, chip: 42, startup: 0.22, active: 0.20, recovery: 0.30, range: 120, height: 130, knockback: 400, launchY: -380, hitstun: 0.58, powerCost: 100, type: 'super', fxColor: '#fde047', projectile: { anim: 'super_proj', speed: 540, w: 160, h: 155, scale: 1.6, damage: 255, chip: 42, knockback: 400, launchY: -380, color: '#fde047', piercing: true, spin: 3.5 } },
    }
  }
];
