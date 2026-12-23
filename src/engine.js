// Core KOF Fighting Game Engine: Round flow, Hitboxes, Projectiles, Particles, Camera, HUD
import { Fighter } from './fighter.js?v=104';
import { getFighterClass, DEMON_BOSS } from './roster.js?v=121';
import { FighterAI } from './ai.js?v=102';
import { STAGES, TRAINING_STAGE, drawStageBackground } from './stage.js?v=91';
import { getAltSpriteAtlas, getAltPaletteInfo } from './palette.js?v=99';
import { unlockAchievement } from './progression.js?v=1';

const CHESS_DESTROYED_STAGE = {
  id: 'chess_destroyed',
  fighterId: 'superautista',
  name: 'DOMÍNIO DO XEQUE-MATE',
  shortName: 'Xadrez',
  file: 'assets/supreme/chess_destroyed.jpg',
  floorY: 476,
};

const METEOR_CRATER_STAGE = {
  id: 'meteor_crater',
  fighterId: 'kazan',
  name: 'CRATERA DO METEORO',
  shortName: 'Cratera',
  file: 'assets/supreme/meteor_crater.jpg',
  floorY: 476,
};

const ILLUMINATI_BOOK_STAGE = {
  id: 'illuminati_book',
  fighterId: 'bruxo',
  name: 'DENTRO DO GRIMÓRIO',
  shortName: 'Grimório',
  file: 'assets/supreme/illuminati_book.jpg',
  floorY: 476,
};

export class GameEngine {
  constructor(canvas, audio, assets, onMatchEnd, bgm = null) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this._rawAudio = audio;
    this.audio = audio;
    this.bgm = bgm;
    this.assets = assets; // { sprites: { id: { data, img } }, portraits: { id: img }, stages: { id: img } }
    this.onMatchEnd = onMatchEnd;

    this.netRole = null; // 'host' | 'guest' | null
    this.netSend = null;
    this.netPingMs = 0;
    this.remoteInput = {};
    this._netEvents = [];
    this._netTick = 0;
    this._lastGuestInputStr = '';
    this._guestInputTimer = 0;
    this._guestMatchEndSent = false;

    this.width = 960;
    this.height = 540;
    this.stageWidth = 1280;
    this.camX = 160;
    this.shake = 0;
    this.hitStop = 0;
    this.superFlash = null; // { timer, name, color, fighter }
    this.counterFlash = 0;
    this.dramaticKoTimer = 0;
    this.dramaticZoom = 1;
    this.dramaticFocusX = 480;
    this.dramaticFocusY = 360;

    this.time = 0;
    this.paused = false;
    this.running = false;
    this._raf = null;
    this._lastTs = 0;

    this.keys = new Set();
    this.touchInput = {};
    this.touchActive = false;
    this._bindKeyboard();

    this.particles = [];
    this.projectiles = [];
    this.floatingTexts = [];
    this.groundWaves = [];
    this.groundRemains = [];
    this.subSmokes = [];
    this.subDecoys = [];
    this.brutalEnabled = true;
    this.showHitboxes = false;
    this.dummyMode = 'stand'; // 'stand' | 'block' | 'cpu'
    this.banner = null; // { text, subtext, timer, color }
    this.p1Team = null;
    this.p2Team = null;
    this.p1TeamIdx = 0;
    this.p2TeamIdx = 0;
    this.teamCarryOver = null;
    this.arcadeStage = 0;
    this.arcadeTotal = 0;
    this.isBossMatch = false;
    this.superClash = null;
    this.supreme = null;
    this._rpsCardRects = [];
    this.stageBlueFlames = false;
    this.stageCraters = [];
    this.stageTrampleMarks = false;
    this.stageMotoTrash = false;
    this.bleedingFighters = new Set();
    this._bleedAccum = { 1: 0, 2: 0 };
    this.stinkyFighters = new Set();
    this._stinkAccum = { 1: 0, 2: 0 };
    this._queuedTouchClashTaps = 0;
    this._lastNotifiedSuperClash = false;
    this._clashGuestReleaseTimer = null;
    this.onSuperClashChange = null;
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        if (this.running) e.preventDefault();
      }
      this.keys.add(e.code);
      if (e.code === 'Escape' && this.running) {
        this.paused = !this.paused;
      }
      if (e.code === 'KeyR' && this.running && (this.mode === 'training' || this.mode === 'tutorial')) {
        this.resetTrainingPositions();
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
  }

  emitTutorialEvent(type, payload = {}) {
    if (this.mode === 'tutorial' && this.tutorial) {
      this.tutorial.onEvent(type, payload, this);
    }
  }

  resetTrainingPositions() {
    if (!this.p1 || !this.p2) return;
    this.p1.reset(420, 1);
    this.p2.reset(860, -1);
    this.p1.power = 300;
    this.p2.power = 300;
    this.projectiles = [];
    this.particles = [];
    this.groundRemains = [];
    this.superClash = null;
    this.supreme = null;
    this._rpsCardRects = [];
    this.stageBlueFlames = false;
    this.stageCraters = [];
    this.stageTrampleMarks = false;
    this.stageMotoTrash = false;
    this.bleedingFighters = new Set();
    this._bleedAccum = { 1: 0, 2: 0 };
    this.stinkyFighters = new Set();
    this._stinkAccum = { 1: 0, 2: 0 };
    this._queuedTouchClashTaps = 0;
    this._notifySuperClashState();
    this.spawnFloatingText(640, -140, 'POSIÇÕES RESETADAS', '#38bdf8');
  }

  _createFighter(slot, cfg, startX, facing, isBoss = false, hpMult = 1.0, dmgMult = 1.0) {
    const sp = this.assets.sprites[cfg.id];
    const f = new Fighter(slot, cfg, sp.data, sp.img, startX, facing);
    f.isBoss = Boolean(isBoss);
    f.hpMult = hpMult;
    f.dmgMult = dmgMult;
    if (f.hpMult !== 1.0) {
      f.reset(startX, facing);
    }
    return f;
  }

  _syncMirrorPalette() {
    if (!this.p1 || !this.p2) return;
    const p1Sp = this.assets.sprites[this.p1.config.id];
    const p2Sp = this.assets.sprites[this.p2.config.id];
    if (p1Sp) {
      this.p1.atlasImg = p1Sp.img;
      this.p1.isAltPalette = false;
    }
    if (p2Sp) {
      const isMirror = this.p1.config.id === this.p2.config.id;
      this.p2.isAltPalette = isMirror;
      this.p2.atlasImg = isMirror ? getAltSpriteAtlas(this.p2.config.id, p2Sp.img) : p2Sp.img;
    }
  }

  startMatch({
    p1Config,
    p2Config,
    p1TeamConfigs = null,
    p2TeamConfigs = null,
    teamOpponent = 'cpu',
    mode = 'cpu',
    difficulty = 'normal',
    aiSkill = null,
    stageIndex = 'auto',
    brutalEnabled = true,
    arcadeStage = 0,
    arcadeTotal = 0,
    isBoss = false,
    enemyHpMult = 1.0,
    enemyDmgMult = 1.0,
    showHitboxes = false,
    dummyMode = 'stand',
    tutorial = null,
    netRole = null,
    netSend = null,
  }) {
    this.mode = mode;
    this.difficulty = difficulty;
    this.teamOpponent = teamOpponent;
    this.brutalEnabled = brutalEnabled;
    this.showHitboxes = showHitboxes;
    this.dummyMode = dummyMode;
    this.tutorial = mode === 'tutorial' ? tutorial : null;
    this.arcadeStage = arcadeStage;
    this.arcadeTotal = arcadeTotal;
    this.isBossMatch = isBoss;

    this.netRole = netRole;
    this.netSend = netSend;
    this.remoteInput = {};
    this._netEvents = [];
    this._netTick = 0;
    this._lastGuestInputStr = '';
    this._guestInputTimer = 0;
    this.stageBlueFlames = false;
    this.stageCraters = [];
    this.stageTrampleMarks = false;
    this.stageMotoTrash = false;
    this.bleedingFighters = new Set();
    this._bleedAccum = { 1: 0, 2: 0 };
    this.stinkyFighters = new Set();
    this._stinkAccum = { 1: 0, 2: 0 };
    this.bossTransformed = false;
    this.bossTransform = null;
    this.p1TookDamageThisMatch = false;
    this.p1LostRoundThisMatch = false;
    this.unlockAchievement = (id) => {
      if (this.mode === 'training' || this.mode === 'tutorial') return;
      unlockAchievement(id);
    };
    this._guestMatchEndSent = false;

    if (netRole === 'host') {
      const SYNC_SFX = new Set([
        'hitLight', 'hitHeavy', 'block', 'parry', 'whoosh', 'special', 'superFlash',
        'ko', 'visceralExplosion', 'win', 'roundStart', 'dash', 'jump',
        'maxMode', 'guardCrush', 'guardCancel', 'clash', 'throwImpact', 'wallBounce', 'counterHit', 'riskCancel', 'armorClang', 'superClashFinish', 'electricShock', 'iceFreeze', 'iceShatter', 'subPoof', 'whistle', 'stampedeHoof', 'motoHorn', 'motoRev', 'fakeNattyCrash',
      ]);
      this.audio = new Proxy(this._rawAudio, {
        get: (target, prop) => {
          const val = target[prop];
          if (typeof val === 'function' && SYNC_SFX.has(prop)) {
            return (...args) => {
              this._netEvents.push({ k: 'sfx', m: prop });
              return val.apply(target, args);
            };
          }
          return typeof val === 'function' ? val.bind(target) : val;
        },
      });
    } else {
      this.audio = this._rawAudio;
    }

    this.p1Team = mode === 'team3v3' && p1TeamConfigs ? p1TeamConfigs : null;
    this.p2Team = mode === 'team3v3' && p2TeamConfigs ? p2TeamConfigs : null;
    this.p1TeamIdx = 0;
    this.p2TeamIdx = 0;
    this.teamCarryOver = null;

    const activeP1 = this.p1Team ? this.p1Team[0] : p1Config;
    const activeP2 = this.p2Team ? this.p2Team[0] : p2Config;

    if (mode === 'tutorial' || stageIndex === 'training' || (mode === 'training' && (stageIndex === 'auto' || stageIndex === 'random'))) {
      this.stage = TRAINING_STAGE;
    } else if (stageIndex === 'random') {
      this.stage = STAGES[Math.floor(Math.random() * STAGES.length)] || STAGES[0];
    } else if (stageIndex === 'auto') {
      this.stage = STAGES.find((s) => s.fighterId === activeP2.id) || STAGES[0];
    } else {
      this.stage = STAGES[Number(stageIndex) % STAGES.length] || STAGES[0];
    }

    const useAI = !netRole && (mode === 'cpu' || mode === 'arcade' || (mode === 'team3v3' && teamOpponent === 'cpu'));
    this.ai = useAI ? new FighterAI(difficulty, aiSkill) : (mode === 'training' ? new FighterAI('normal') : null);

    this.p1 = this._createFighter(1, activeP1, 420, 1, false, 1.0, 1.0);
    this.p2 = this._createFighter(2, activeP2, 860, -1, isBoss, enemyHpMult, enemyDmgMult);
    this._syncMirrorPalette();

    this.round = 1;
    this.paused = false;
    this._startRound();

    this.running = true;
    this._lastTs = performance.now();
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = requestAnimationFrame((ts) => this._loop(ts));
  }

  stop() {
    this.running = false;
    if (this._raf) cancelAnimationFrame(this._raf);
    if (this._clashGuestReleaseTimer) {
      clearTimeout(this._clashGuestReleaseTimer);
      this._clashGuestReleaseTimer = null;
    }
    this.superClash = null;
    this.supreme = null;
    this._rpsCardRects = [];
    this._queuedTouchClashTaps = 0;
    this._notifySuperClashState();
  }

  _startRound() {
    if (this.mode === 'team3v3' && this.p1Team && this.p2Team && this.teamCarryOver) {
      const co = this.teamCarryOver;
      if (co.winnerSlot === 1) {
        this.p1.reset(420, 1);
        this.p1.hp = co.hp;
        this.p1.displayHp = co.hp;
        this.p1.power = co.power;
        this.p2 = this._createFighter(2, this.p2Team[this.p2TeamIdx], 860, -1, false);
      } else {
        this.p2.reset(860, -1);
        this.p2.hp = co.hp;
        this.p2.displayHp = co.hp;
        this.p2.power = co.power;
        this.p1 = this._createFighter(1, this.p1Team[this.p1TeamIdx], 420, 1, false);
      }
      this.teamCarryOver = null;
    } else {
      // Carry over accumulated Power between rounds (min 100) so players can build up to 3-bar SUPREMO!
      const p1SavedPower = this.round > 1 ? Math.max(100, this.p1.power) : 100;
      const p2SavedPower = this.round > 1 ? Math.max(100, this.p2.power) : 100;
      this.p1.reset(420, 1);
      this.p2.reset(860, -1);
      this.p1.power = p1SavedPower;
      this.p2.power = p2SavedPower;
    }
    this._syncMirrorPalette();

    if (this.mode === 'training' || this.mode === 'tutorial') {
      this.p1.power = 300;
      this.p2.power = 300;
    }

    this.particles = [];
    this.projectiles = [];
    this.floatingTexts = [];
    this.groundWaves = [];
    this.groundRemains = [];
    this.subSmokes = [];
    this.subDecoys = [];
    this.superClash = null;
    this.supreme = null;
    this._rpsCardRects = [];
    this.stageBlueFlames = false;
    this.stageCraters = [];
    this._queuedTouchClashTaps = 0;
    this._notifySuperClashState();
    this.counterFlash = 0;
    this.dramaticKoTimer = 0;
    this.dramaticZoom = 1;
    this.roundTime = 99;

    if (this.mode === 'training' || this.mode === 'tutorial') {
      this.phase = 'fight';
      this.phaseTimer = 0;
      this.banner = null;
    } else {
      this.phase = 'intro';
      this.phaseTimer = 1.9;
      let title = `ROUND ${this.round}`;
      let sub = 'READY...';
      let col = '#facc15';
      if (this.mode === 'arcade' && this.round === 1) {
        title = this.isBossMatch ? '★ FINAL BOSS ★' : `STAGE ${this.arcadeStage} / ${this.arcadeTotal}`;
        sub = `VS ${this.p2.config.name}`;
        col = this.isBossMatch ? '#c084fc' : '#facc15';
      } else if (this.mode === 'team3v3') {
        title = `ORDER ${this.round}`;
        sub = `${this.p1.config.name} VS ${this.p2.config.name}`;
      }
      this.banner = { text: title, subtext: sub, color: col };
      this.audio.roundStart();
    }
  }

  spawnFloatingText(x, y, text, color = '#93c5fd') {
    if (this.netRole === 'host') {
      this._netEvents.push({ k: 'ft', x: Math.round(x), y: Math.round(y), text, color });
    }
    this.floatingTexts.push({
      x,
      y: this.stage.floorY + y,
      text,
      color,
      life: 0.65,
      maxLife: 0.65,
    });
  }

  triggerSuperFlash(fighter, moveName) {
    if (this.netRole === 'host') {
      this._netEvents.push({ k: 'sf', name: moveName, color: fighter.config.accent });
    }
    this.superFlash = {
      timer: 0.42,
      name: moveName,
      color: fighter.config.accent,
      fighter,
    };
    this.hitStop = 0.42;
    this.audio.superFlash(fighter?.config?.id);
    this.spawnSparks(fighter.x, fighter.y - 85, fighter.config.accent, 26, false);
  }

  spawnProjectile(owner, spec) {
    const s = this.assets.sprites[owner.config.id];
    const anim = spec.anim && s ? s.data.animations[spec.anim] : null;
    const frames = anim && anim.frames.length ? anim.frames : null;
    const count = spec.volley || 1;

    for (let i = 0; i < count; i++) {
      let frameKey = frames ? frames[0] : null;
      if (frames && spec.randomFrame) {
        frameKey = count > 1
          ? frames[i % frames.length]
          : frames[Math.floor(Math.random() * frames.length)];
      }
      const spread = count > 1 ? (i - (count - 1) / 2) : 0;
      const spawnY = spec.spawnY ?? -122;
      this.projectiles.push({
        owner,
        x: owner.x + owner.facing * (54 + i * 24),
        y: owner.y + spawnY + spread * 18,
        vx: owner.facing * (spec.speed + (count > 1 ? (i % 2) * 55 : 0)),
        vy: spread * 52,
        angle: Math.random() * Math.PI * 2,
        facing: owner.facing,
        frameKey,
        spec,
        life: spec.boomerang ? 3.0 : 2.2,
        traveled: 0,
        alpha: 1,
        returning: false,
        hasConnected: false,
        hitDone: false,
      });
    }
  }

  spawnSparks(x, y, color, count = 12, isBlock = false) {
    if (this.netRole === 'host') {
      this._netEvents.push({ k: 'sp', x: Math.round(x), y: Math.round(y), color, count, ring: isBlock ? 1 : 0 });
    }
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = (isBlock ? 120 : 180) + Math.random() * 280;
      this.particles.push({
        x, y: this.stage.floorY + y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        size: isBlock ? 3 + Math.random() * 3 : 4 + Math.random() * 5,
        color,
        life: 0.22 + Math.random() * 0.18,
        maxLife: 0.35,
      });
    }
  }

  spawnHitSplashes(x, y, dir, damage) {
    if (this.netRole === 'host') {
      this._netEvents.push({ k: 'hs', x: Math.round(x), y: Math.round(y), dir, dmg: Math.round(damage) });
    }
    const fx = this.assets.hitFx;
    if (!fx || !fx.data || !fx.img) return;

    // Subtle & compact, scaling cleanly with damage (1-2 on light, 3-4 on heavy, 5-7 on special/super)
    const count = Math.min(7, Math.max(1, Math.round(damage / 38)));
    for (let i = 0; i < count; i++) {
      let pool;
      if (damage < 65) {
        pool = Math.random() < 0.65 ? fx.data.saliva : fx.data.blood;
      } else if (damage < 130) {
        const r = Math.random();
        pool = r < 0.45 ? fx.data.saliva : (r < 0.8 ? fx.data.blood : fx.data.mixed);
      } else {
        const r = Math.random();
        pool = r < 0.35 ? fx.data.mixed : (r < 0.72 ? fx.data.blood : fx.data.saliva);
      }
      const key = pool[Math.floor(Math.random() * pool.length)];
      const frame = fx.data.frames[key];
      if (!frame) continue;

      const scale = 0.38 + Math.min(0.28, damage / 750) + Math.random() * 0.16;
      const spdX = dir * (95 + Math.random() * (130 + damage * 0.65));
      const spdY = -(55 + Math.random() * (120 + damage * 0.45));
      this.particles.push({
        x: x + (Math.random() - 0.5) * 18,
        y: this.stage.floorY + y + (Math.random() - 0.5) * 22,
        vx: spdX,
        vy: spdY,
        gravity: 680,
        fxFrame: frame,
        fxScale: scale,
        facing: dir,
        rot: (Math.random() - 0.5) * 0.6,
        vrot: dir * (1.2 + Math.random() * 2.2),
        life: 0.26 + Math.random() * 0.16,
        maxLife: 0.42,
      });
    }
  }

  spawnDust(x, y, dir = 0) {
    for (let i = 0; i < 6; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 30,
        y: this.stage.floorY + y - 4,
        vx: dir * (40 + Math.random() * 80) + (Math.random() - 0.5) * 60,
        vy: -20 - Math.random() * 55,
        size: 6 + Math.random() * 6,
        color: 'rgba(226, 232, 240, 0.6)',
        life: 0.28 + Math.random() * 0.15,
        maxLife: 0.4,
      });
    }
  }

  spawnSubstitutionFX(oldX, oldY, newX, newY, facing = 1, forcedDecoyIdx = null) {
    const subFx = this.assets && this.assets.subFx;
    const decoys = (subFx && subFx.data && subFx.data.decoys) || [];
    const decoyIdx = forcedDecoyIdx !== null && forcedDecoyIdx >= 0
      ? forcedDecoyIdx
      : (decoys.length > 0 ? Math.floor(Math.random() * decoys.length) : -1);

    if (this.netRole === 'host') {
      this._netEvents.push({
        k: 'sub',
        ox: Math.round(oldX),
        oy: Math.round(oldY),
        nx: Math.round(newX),
        ny: Math.round(newY),
        f: facing,
        di: decoyIdx,
      });
    }

    // Animated 6-frame smoke puff at origin AND destination!
    this.subSmokes.push(
      { x: oldX, y: oldY - 76, timer: 0, duration: 0.36, scale: 1.48 },
      { x: newX, y: newY - 76, timer: 0, duration: 0.34, scale: 1.42 }
    );

    // Spawn 1 random decoy at origin that pops at a random angle, tumbles with gravity, and fades out slowly
    if (decoyIdx >= 0 && decoys[decoyIdx]) {
      const tiltDir = Math.random() < 0.5 ? -1 : 1;
      this.subDecoys.push({
        frameKey: decoys[decoyIdx],
        x: oldX,
        y: Math.min(oldY, -22),
        vx: (Math.random() - 0.5) * 190,
        vy: -195 - Math.random() * 95,
        rot: (Math.random() - 0.5) * 1.15,
        vRot: tiltDir * (2.6 + Math.random() * 4.8),
        facing,
        life: 2.4,
        maxLife: 2.4,
        fadeDur: 1.25,
        bounces: 0,
      });
    }
  }

  spawnGroundSlam(x, isSuper = false) {
    if (this.netRole === 'host') {
      this._netEvents.push({ k: 'gs', x: Math.round(x), s: isSuper ? 1 : 0 });
    }
    this.shake = Math.max(this.shake, isSuper ? 26 : 13);
    if (isSuper) {
      this.audio.ko();
      this.hitStop = Math.max(this.hitStop, 0.08);
    } else {
      this.audio.hitHeavy();
    }

    // Expanding seismic floor shockwaves & crater cracks
    const rings = isSuper ? 3 : 1;
    for (let i = 0; i < rings; i++) {
      this.groundWaves.push({
        x,
        y: this.stage.floorY + 2,
        r: 22 + i * 24,
        maxR: isSuper ? 220 + i * 55 : 135,
        color: i === 0 ? '#fde047' : '#f97316',
        life: isSuper ? 0.55 + i * 0.08 : 0.36,
        maxLife: isSuper ? 0.55 + i * 0.08 : 0.36,
        crater: i === 0 && isSuper,
      });
    }

    // Flying rock / floor debris chunks that spin and bounce!
    const rockColors = ['#78716c', '#57534e', '#a8a29e', '#92400e', '#44403c', '#d6d3d1'];
    const chunkCount = isSuper ? 38 : 16;
    for (let i = 0; i < chunkCount; i++) {
      const side = (Math.random() - 0.5) * 2;
      const spdX = side * (80 + Math.random() * (isSuper ? 360 : 200));
      const spdY = -(220 + Math.random() * (isSuper ? 480 : 280));
      this.particles.push({
        x: x + (Math.random() - 0.5) * (isSuper ? 110 : 60),
        y: this.stage.floorY - 2 - Math.random() * 10,
        vx: spdX,
        vy: spdY,
        gravity: 1350,
        bounce: 0.38,
        size: (isSuper ? 7 : 5) + Math.random() * (isSuper ? 11 : 6),
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 16,
        isDebris: true,
        color: rockColors[Math.floor(Math.random() * rockColors.length)],
        life: (isSuper ? 0.75 : 0.5) + Math.random() * 0.45,
        maxLife: isSuper ? 1.15 : 0.85,
      });
    }

    // Thick sideways dust & ember shock plume
    const dustCount = isSuper ? 24 : 10;
    for (let i = 0; i < dustCount; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 80,
        y: this.stage.floorY - 4,
        vx: dir * (120 + Math.random() * (isSuper ? 300 : 160)),
        vy: -(45 + Math.random() * (isSuper ? 160 : 90)),
        size: (isSuper ? 12 : 8) + Math.random() * 12,
        color: Math.random() < 0.25 ? 'rgba(251, 146, 60, 0.75)' : 'rgba(214, 211, 209, 0.72)',
        life: 0.4 + Math.random() * 0.3,
        maxLife: 0.65,
      });
    }
  }

  spawnVisceralExplosion(x, y, dir) {
    if (this.netRole === 'host') {
      this._netEvents.push({ k: 've', x: Math.round(x), y: Math.round(y), dir });
    }
    const gore = this.assets.goreFx;
    if (!gore || !gore.data || !gore.img) return;

    // 1. Massive blood burst flash at explosion center
    const bursts = gore.data.bursts || [];
    for (let i = 0; i < 3; i++) {
      const bKey = bursts[i % bursts.length];
      const bf = gore.data.frames[bKey];
      if (!bf) continue;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 40,
        y: this.stage.floorY + y + (Math.random() - 0.5) * 35,
        vx: (Math.random() - 0.5) * 60,
        vy: -30 - Math.random() * 40,
        gravity: 80,
        goreFrame: bf,
        fxScale: 1.15 + Math.random() * 0.45,
        facing: i % 2 === 0 ? 1 : -1,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 2,
        life: 0.42 + i * 0.08,
        maxLife: 0.58,
      });
    }

    // 2. Flying skull, ribcage, heart, organs, spine, femurs, pelvis spinning & bouncing!
    const giblets = gore.data.giblets || [];
    for (let i = 0; i < 16; i++) {
      const gKey = giblets[i % giblets.length];
      const gf = gore.data.frames[gKey];
      if (!gf) continue;
      const spread = (Math.random() - 0.5) * 2;
      const vx = dir * (60 + Math.random() * 220) + spread * 240;
      const vy = -(260 + Math.random() * 420);
      this.particles.push({
        x: x + (Math.random() - 0.5) * 44,
        y: this.stage.floorY + y + (Math.random() - 0.5) * 56,
        vx,
        vy,
        gravity: 1280,
        bounce: 0.42,
        goreFrame: gf,
        fxScale: 0.72 + Math.random() * 0.34,
        facing: Math.random() < 0.5 ? 1 : -1,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 14,
        life: 2.2 + Math.random() * 0.6,
        maxLife: 2.8,
      });
    }

    // 3. Extra blood droplets from hitFx
    this.spawnHitSplashes(x, y, dir, 260);
    this.spawnHitSplashes(x, y, -dir, 220);

    // 4. Ground blood puddle + bone pile remains
    if (gore.data.frames.puddle) {
      this.groundRemains.push({ x, y: this.stage.floorY + 2, frame: gore.data.frames.puddle, scale: 1.25 });
    }
    if (gore.data.frames.pile) {
      this.groundRemains.push({ x: x + dir * 10, y: this.stage.floorY - 4, frame: gore.data.frames.pile, scale: 1.05 });
    }
  }

  onKO(winner, loser, isSuperKO = false) {
    if (this.phase !== 'fight') return;
    // In Training Mode, never end the match — restore loser immediately with a callout!
    if (this.mode === 'training' || this.mode === 'tutorial') {
      loser.hp = loser.maxHp;
      loser.displayHp = loser.maxHp;
      loser.state = 'hit';
      loser.stateTimer = 0.25;
      loser.exploded = false;
      this.spawnFloatingText(loser.x, loser.y - 165, 'K.O. RESET (TREINO)', '#38bdf8');
      return;
    }

    this.phase = 'ko';
    let isFinalMatchKO = false;

    if (this.mode === 'team3v3' && this.p1Team && this.p2Team) {
      if (loser.slot === 1) this.p1TeamIdx += 1;
      else this.p2TeamIdx += 1;
      isFinalMatchKO = this.p1TeamIdx >= this.p1Team.length || this.p2TeamIdx >= this.p2Team.length;
      if (!isFinalMatchKO) {
        const heal = Math.round(winner.maxHp * 0.30);
        this.teamCarryOver = {
          winnerSlot: winner.slot,
          hp: Math.min(winner.maxHp, winner.hp + heal),
          power: winner.power,
        };
      }
    } else {
      isFinalMatchKO = winner.wins + 1 >= 2;
      winner.wins += 1;
    }

    this.phaseTimer = isSuperKO && this.brutalEnabled ? 2.9 : (isFinalMatchKO ? 2.8 : 2.4);
    const perfect = winner.hp === winner.maxHp;
    if (loser.slot === 1) this.p1LostRoundThisMatch = true;
    if (winner.slot === 1) {
      if (perfect) this.unlockAchievement?.('perfect_round');
      if (winner.hp > 0 && (winner.hp / winner.maxHp) < 0.10) this.unlockAchievement?.('clutch_win');
      if (isSuperKO || Boolean(this.supreme)) this.unlockAchievement?.('super_finish');
    }

    // Dramatic Slow-Motion + Camera Zoom on match-deciding final K.O.!
    if (isFinalMatchKO) {
      this.dramaticKoTimer = 0.68;
      this.dramaticFocusX = Math.max(180, Math.min(this.width - 180, (winner.x + loser.x) / 2 - this.camX));
      this.dramaticFocusY = Math.max(180, Math.min(this.height - 120, this.stage.floorY + Math.min(winner.y, loser.y) - 92));
    }

    if (isSuperKO && this.brutalEnabled) {
      loser.exploded = true;
      this.hitStop = 0.28;
      this.shake = 28;
      this.spawnVisceralExplosion(loser.x, loser.y - 82, winner.facing);
      this.audio.visceralExplosion();
      if (isFinalMatchKO) {
        if (this.netRole === 'host') this._netEvents.push({ k: 'superKoSfx' });
        this.audio.playCustomSuperKO(
          () => this.bgm && this.bgm.fadeOutAndPause(450),
          () => this.bgm && this.bgm.resumeWithFadeIn(650)
        );
      }
      this.banner = {
        text: 'BRUTAL K.O.!',
        subtext: perfect ? `PERFECT! ${winner.config.name} EXTERMINOU O RIVAL!` : `${winner.config.name} FINALIZOU COM SUPER!`,
        color: '#ef4444',
      };
    } else {
      this.hitStop = 0.24;
      this.shake = 18;
      this.audio.ko();
      const sub = this.mode === 'team3v3' && !isFinalMatchKO
        ? `${winner.config.name} VENCE (+30% HP)! PRÓXIMO LUTADOR!`
        : (perfect ? `PERFECT! ${winner.config.name} VENCE!` : `${winner.config.name} VENCE O ROUND!`);
      this.banner = {
        text: 'K.O.!',
        subtext: sub,
        color: '#ef4444',
      };
    }
  }

  setTouchInput(nextInput) {
    this.touchInput = nextInput || {};
  }

  setTouchActive(active) {
    this.touchActive = Boolean(active);
  }

  _notifySuperClashState() {
    const active = Boolean(this.superClash || this.supreme);
    if (active !== this._lastNotifiedSuperClash) {
      this._lastNotifiedSuperClash = active;
      if (this.onSuperClashChange) this.onSuperClashChange(active);
    }
  }

  triggerSuperClashMash() {
    if (!this.superClash) return;
    if (this.netRole === 'guest') {
      if (this.netSend) {
        if (this._clashGuestReleaseTimer) clearTimeout(this._clashGuestReleaseTimer);
        this.netSend({ type: 'input', keys: { ...this._readP1Input(), super: true } });
        this._clashGuestReleaseTimer = setTimeout(() => {
          this._clashGuestReleaseTimer = null;
          if (this.netSend) this.netSend({ type: 'input', keys: { ...this._readP1Input(), super: false } });
        }, 24);
      }
      return;
    }
    this._queuedTouchClashTaps += 1;
  }

  _readGamepad(slot = 1) {
    const empty = { left: false, right: false, up: false, down: false, light: false, heavy: false, kick: false, special1: false, special2: false, super: false, maxMode: false, sub: false };
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return empty;
    const raw = navigator.getGamepads();
    const connected = [];
    for (let i = 0; i < raw.length; i++) {
      if (raw[i] && raw[i].connected) connected.push(raw[i]);
    }
    const gp = connected[slot - 1];
    if (!gp) return empty;
    const btn = (idx) => Boolean(gp.buttons[idx] && (gp.buttons[idx].pressed || gp.buttons[idx].value > 0.45));
    const axX = gp.axes && gp.axes.length > 0 ? gp.axes[0] : 0;
    const axY = gp.axes && gp.axes.length > 1 ? gp.axes[1] : 0;
    const dead = 0.35;

    // Edge-triggered Start/Options button for Pause
    const startHeld = btn(9);
    this._gpStartPrev = this._gpStartPrev || { 1: false, 2: false };
    if (startHeld && !this._gpStartPrev[slot] && this.running) {
      this.paused = !this.paused;
    }
    this._gpStartPrev[slot] = startHeld;

    return {
      left:     btn(14) || axX < -dead,
      right:    btn(15) || axX > dead,
      up:       btn(12) || axY < -dead,
      down:     btn(13) || axY > dead,
      light:    btn(2), // X / Square
      heavy:    btn(3), // Y / Triangle
      kick:     btn(0), // A / Cross
      special1: btn(1), // B / Circle
      special2: btn(5), // RB / R1
      super:    btn(7), // RT / R2
      maxMode:  btn(4), // LB / L1
      sub:      btn(6), // LT / L2
    };
  }

  _readP1Input() {
    const k = this.keys;
    const t = this.touchInput;
    const g = this._readGamepad(1);
    return {
      left:     k.has('KeyA') || Boolean(t.left) || g.left,
      right:    k.has('KeyD') || Boolean(t.right) || g.right,
      up:       k.has('KeyW') || Boolean(t.up) || g.up,
      down:     k.has('KeyS') || Boolean(t.down) || g.down,
      light:    k.has('KeyJ') || k.has('KeyF') || Boolean(t.light) || g.light,
      heavy:    k.has('KeyK') || k.has('KeyG') || Boolean(t.heavy) || g.heavy,
      kick:     k.has('KeyL') || k.has('KeyH') || Boolean(t.kick) || g.kick,
      special1: k.has('KeyU') || k.has('KeyR') || Boolean(t.special1) || g.special1,
      special2: k.has('KeyI') || k.has('KeyT') || Boolean(t.special2) || g.special2,
      super:    k.has('KeyO') || k.has('KeyY') || k.has('Space') || Boolean(t.super) || g.super,
      maxMode:  k.has('KeyQ') || Boolean(t.maxMode) || g.maxMode,
      throw:    false,
      sub:      k.has('ShiftLeft') || k.has('KeyP') || Boolean(t.sub) || g.sub,
    };
  }

  _readP2Input() {
    const k = this.keys;
    const g = this._readGamepad(2);
    return {
      left:     k.has('ArrowLeft') || g.left,
      right:    k.has('ArrowRight') || g.right,
      up:       k.has('ArrowUp') || g.up,
      down:     k.has('ArrowDown') || g.down,
      light:    k.has('Numpad1') || k.has('Digit1') || g.light,
      heavy:    k.has('Numpad2') || k.has('Digit2') || g.heavy,
      kick:     k.has('Numpad3') || k.has('Digit3') || g.kick,
      special1: k.has('Numpad4') || k.has('Digit4') || g.special1,
      special2: k.has('Numpad5') || k.has('Digit5') || g.special2,
      super:    k.has('Numpad6') || k.has('Digit6') || k.has('Enter') || g.super,
      maxMode:  k.has('Numpad7') || k.has('Digit7') || g.maxMode,
      throw:    false,
      sub:      k.has('Numpad9') || k.has('Digit9') || k.has('ShiftRight') || g.sub,
    };
  }

  _loop(ts) {
    if (!this.running) return;
    const dt = Math.min(0.05, (ts - this._lastTs) / 1000);
    this._lastTs = ts;

    if (!this.paused) {
      this._update(dt);
    }
    this._draw();
    this._raf = requestAnimationFrame((t) => this._loop(t));
  }

  _update(dt) {
    this.time += dt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 42);
    if (this.counterFlash > 0) this.counterFlash = Math.max(0, this.counterFlash - dt);

    if (this.superFlash) {
      this.superFlash.timer -= dt;
      if (this.superFlash.timer <= 0) this.superFlash = null;
    }

    if (this.hitStop > 0) {
      this.hitStop -= dt;
      this._updateParticles(dt * 0.35);
      return;
    }

    // Online Guest mode: send local P1 keys to Host, render smoothly between state snapshots!
    if (this.netRole === 'guest') {
      const myIn = this._readP1Input();
      const s = JSON.stringify(myIn);
      this._guestInputTimer += dt;
      if (s !== this._lastGuestInputStr || this._guestInputTimer >= 0.05) {
        this._lastGuestInputStr = s;
        this._guestInputTimer = 0;
        if (this.netSend) this.netSend({ type: 'input', keys: myIn });
      }
      if (this.dramaticKoTimer > 0) {
        this.dramaticKoTimer = Math.max(0, this.dramaticKoTimer - dt);
        this.dramaticZoom += (1.28 - this.dramaticZoom) * Math.min(1, dt * 11);
      } else if (this.dramaticZoom > 1.001) {
        this.dramaticZoom += (1 - this.dramaticZoom) * Math.min(1, dt * 5);
        if (this.dramaticZoom < 1.002) this.dramaticZoom = 1;
      }
      const vfxDt = this.dramaticKoTimer > 0 ? dt * 0.24 : dt;
      this.p1.animTime += vfxDt;
      this.p2.animTime += vfxDt;
      this._updateParticles(vfxDt);
      return;
    }

    // Active SUPREMO cinematic & RPS minigame!
    if (this.supreme) {
      this._updateSupreme(dt);
      return;
    }

    // Active SUPER CLASH button-mashing minigame!
    if (this.superClash) {
      this._updateSuperClash(dt);
      return;
    }

    // Dramatic Final K.O. Slow-Motion + Camera Zoom!
    let simDt = dt;
    if (this.dramaticKoTimer > 0) {
      this.dramaticKoTimer = Math.max(0, this.dramaticKoTimer - dt);
      this.dramaticZoom += (1.28 - this.dramaticZoom) * Math.min(1, dt * 11);
      simDt = dt * 0.24;
    } else if (this.dramaticZoom > 1.001) {
      this.dramaticZoom += (1 - this.dramaticZoom) * Math.min(1, dt * 5);
      if (this.dramaticZoom < 1.002) this.dramaticZoom = 1;
    }

    // Round phases
    const canAct = this.phase === 'fight';
    if (this.phase === 'intro') {
      this.phaseTimer -= dt;
      if (this.phaseTimer < 0.65) {
        this.banner = { text: 'FIGHT!', subtext: '', color: '#f97316' };
      }
      if (this.phaseTimer <= 0) {
        this.phase = 'fight';
        this.banner = null;
      }
    } else if (this.phase === 'fight') {
      if (this.mode === 'training') {
        // Infinite power & smooth HP regeneration after 1.5s without taking a hit!
        this.p1.power = 300;
        this.p2.power = 300;
        for (const f of [this.p1, this.p2]) {
          if (f.sinceHitTimer >= 1.5 && f.hp < f.maxHp) {
            f.hp = Math.min(f.maxHp, f.hp + 480 * dt);
            f.displayHp = Math.max(f.displayHp, f.hp);
          }
        }
      } else if (this.mode === 'tutorial' && this.tutorial) {
        this.tutorial.update(dt, this.p1, this.p2, this);
        for (const f of [this.p1, this.p2]) {
          if (f.sinceHitTimer >= 1.6 && f.hp < f.maxHp) {
            f.hp = Math.min(f.maxHp, f.hp + 480 * dt);
            f.displayHp = Math.max(f.displayHp, f.hp);
          }
        }
      } else {
        this.roundTime = Math.max(0, this.roundTime - simDt);
        if (this.roundTime <= 0) {
          const p1Pct = this.p1.hp / this.p1.maxHp;
          const p2Pct = this.p2.hp / this.p2.maxHp;
          if (p1Pct > p2Pct) {
            this.onKO(this.p1, this.p2, false);
            this.banner = { text: 'TIME OVER', subtext: `${this.p1.config.name} VENCE!`, color: '#facc15' };
          } else if (p2Pct > p1Pct) {
            this.onKO(this.p2, this.p1, false);
            this.banner = { text: 'TIME OVER', subtext: `${this.p2.config.name} VENCE!`, color: '#facc15' };
          } else {
            this.phase = 'ko';
            this.phaseTimer = 2.4;
            this.banner = { text: 'DRAW GAME', subtext: 'EMPATE!', color: '#94a3b8' };
          }
        }
      }
    } else if (this.phase === 'boss_transform' && this.bossTransform) {
      this.bossTransform.timer += dt;
      const p = Math.min(1, this.bossTransform.timer / this.bossTransform.dur);
      this.shake = Math.max(this.shake, 10 + 18 * Math.sin(p * Math.PI));
      if (this.bossTransform.timer >= 0.45 && !this.bossTransform.roared) {
        this.bossTransform.roared = true;
        this.audio.superFlash?.();
        this.spawnSparks(this.p2.x, -85, '#dc2626', 36, false);
        this.spawnSparks(this.p2.x, -85, '#a855f7', 26, true);
      }
      if (this.bossTransform.timer >= this.bossTransform.dur) {
        const px = this.p2.x;
        const pFacing = this.p2.facing;
        const pWins = this.p2.wins;
        this.bossTransformed = true;
        this.bossTransform = null;
        this.p2 = this._createFighter(2, DEMON_BOSS, px, pFacing, true, 1.0, 1.0);
        this.p2.wins = pWins;
        this.p2.power = 150;
        this.p2.setAnim('win', true);
        this.p1.state = 'idle';
        this.p1.setAnim('idle');
        this.phase = 'fight';
        this.banner = { text: '★ DEMÔNIO DESPERTO! ★', subtext: 'FASE 2 · A BESTA PROFANA', color: '#dc2626' };
        this.spawnGroundSlam?.(px, true);
        this.audio.superClashFinish?.();
        this.shake = 28;
        setTimeout(() => { if (this.phase === 'fight' && this.banner && this.banner.text.includes('DEMÔNIO')) this.banner = null; }, 1900);
      }
    } else if (this.phase === 'ko') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 1.2) {
        if (this.p1.hp > 0 && this.p2.hp <= 0) { this.p1.state = 'win'; this.p1.setAnim('win'); }
        if (this.p2.hp > 0 && this.p1.hp <= 0) { this.p2.state = 'win'; this.p2.setAnim('win'); }
      }
      if (this.phaseTimer <= 0) {
        // Trigger Phase 2 Demon Transformation when Bruxo Final Boss would lose the match!
        if (this.isBossMatch && this.mode === 'arcade' && !this.bossTransformed && this.p2.config.id === 'bruxo' && this.p1.wins >= 2) {
          this.phase = 'boss_transform';
          this.bossTransform = { timer: 0, dur: 1.85, roared: false };
          this.banner = { text: 'FASE 2: DEMÔNIO!', subtext: 'O BRUXO LIBERA A BESTA!', color: '#dc2626' };
          this.p1.state = 'idle';
          this.p1.setAnim('idle');
          this.p2.hp = this.p2.maxHp;
          this.p2.displayHp = this.p2.maxHp;
          this.p2.state = 'idle';
          this.audio.superFlash?.();
          this.shake = 22;
          return;
        }
        const teamDone = this.mode === 'team3v3' && this.p1Team && this.p2Team &&
          (this.p1TeamIdx >= this.p1Team.length || this.p2TeamIdx >= this.p2Team.length);
        const standardDone = this.mode !== 'team3v3' && (this.p1.wins >= 2 || this.p2.wins >= 2);
        if (teamDone || standardDone) {
          this.phase = 'match_end';
          const p1Won = teamDone ? (this.p2TeamIdx >= this.p2Team.length) : (this.p1.wins >= 2);
          const winner = p1Won ? this.p1 : this.p2;
          this.audio.win();
          const isArcadeChamp = this.mode === 'arcade' && p1Won && this.isBossMatch;
          this.banner = {
            text: isArcadeChamp ? '★ CAMPEÃO KOF! ★' : (this.mode === 'team3v3' ? `TIME ${p1Won ? 'P1' : 'P2'} VENCE!` : `${winner.config.name} WINS!`),
            subtext: isArcadeChamp ? `${winner.config.name} ZEROU A TORRE ARCADE!` : 'VITÓRIA NO TORNEIO K.O.!',
            color: isArcadeChamp ? '#facc15' : winner.config.accent,
          };
          if (p1Won) this.unlockAchievement?.('first_win');
          if (this.onMatchEnd) {
            this.onMatchEnd(winner, {
              p1Won,
              mode: this.mode,
              isBossMatch: this.isBossMatch,
              bossId: this.p2.config.id,
              bossTransformed: this.bossTransformed,
              p1TookDamage: this.p1TookDamageThisMatch,
              p1LostRound: this.p1LostRoundThisMatch,
              p1WeightClass: this.p1.config.weightClass,
            });
          }
        } else {
          this.round += 1;
          this._startRound();
        }
      }
    }

    const in1 = canAct ? this._readP1Input() : {};
    let in2 = {};
    if (canAct) {
      if (this.netRole === 'host') {
        in2 = this.remoteInput || {};
      } else if (this.mode === 'tutorial' && this.tutorial) {
        in2 = this.tutorial.getDummyInput(simDt, this.p2, this.p1);
      } else if (this.mode === 'training') {
        if (this.dummyMode === 'cpu' && this.ai) {
          in2 = this.ai.getInput(simDt, this.p2, this.p1);
        } else if (this.dummyMode === 'block') {
          // Hold back relative to facing so dummy always blocks (great for Guard Crush & Throw practice!)
          in2 = this.p2.facing === -1 ? { right: true } : { left: true };
        } else {
          in2 = this._readP2Input();
        }
      } else {
        in2 = this.ai ? this.ai.getInput(simDt, this.p2, this.p1) : this._readP2Input();
      }
    }

    this.p1.update(simDt, in1, this.p2, this, canAct);
    this.p2.update(simDt, in2, this.p1, this, canAct);
    if (this.bleedingFighters.size > 0) {
      this._updateHeavyBleeding(simDt);
    }
    if (this.stinkyFighters.size > 0) {
      this._updateStinkyAura(simDt);
    }

    // Body pushbox separation so fighters don't overlap awkwardly (skipped during Emergency Dodge Roll)
    if (this.p1.state !== 'ko' && this.p2.state !== 'ko' && this.p1.state !== 'roll' && this.p2.state !== 'roll') {
      const dx = this.p2.x - this.p1.x;
      const minSep = Math.round(((this.p1.config.hurtboxW ?? 68) + (this.p2.config.hurtboxW ?? 68)) * 0.48);
      if (Math.abs(dx) < minSep && Math.abs(this.p1.y - this.p2.y) < 95) {
        const leftWall = 70;
        const rightWall = this.stageWidth - 70;
        const sign = dx >= 0 ? 1 : -1;
        const push = (minSep - Math.abs(dx)) / 2;
        this.p1.x = Math.max(leftWall, Math.min(rightWall, this.p1.x - sign * push));
        this.p2.x = Math.max(leftWall, Math.min(rightWall, this.p2.x + sign * push));
        const newGap = Math.abs(this.p2.x - this.p1.x);
        if (newGap < minSep) {
          const rem = minSep - newGap;
          if (this.p1.x <= leftWall + 0.5) {
            this.p2.x = Math.min(rightWall, this.p1.x + minSep);
          } else if (this.p1.x >= rightWall - 0.5) {
            this.p2.x = Math.max(leftWall, this.p1.x - minSep);
          } else if (this.p2.x <= leftWall + 0.5) {
            this.p1.x = Math.min(rightWall, this.p2.x + minSep);
          } else if (this.p2.x >= rightWall - 0.5) {
            this.p1.x = Math.max(leftWall, this.p2.x - minSep);
          } else {
            this.p1.x = Math.max(leftWall, Math.min(rightWall, this.p1.x - sign * rem * 0.5));
            this.p2.x = Math.max(leftWall, Math.min(rightWall, this.p2.x + sign * rem * 0.5));
          }
        }
      }
    }

    // Melee Clash & Hit checks
    if (this.phase === 'fight') {
      if (!this._checkMeleeClash(this.p1, this.p2)) {
        this._checkHit(this.p1, this.p2);
        this._checkHit(this.p2, this.p1);
      }
    }

    // Projectiles (includes Projectile Clash)
    this._updateProjectiles(simDt);
    this._updateParticles(simDt);

    // Smooth camera tracking
    const midX = (this.p1.x + this.p2.x) / 2;
    const targetCam = Math.max(0, Math.min(this.stageWidth - this.width, midX - this.width / 2));
    this.camX += (targetCam - this.camX) * Math.min(1, simDt * 8);

    // Online Host: broadcast authoritative state snapshot to Guest (~30Hz or immediate on events)
    if (this.netRole === 'host' && this.netSend) {
      this._netTick += 1;
      if (this._netEvents.length > 0 || this._netTick % 2 === 0) {
        this.netSend(this.getNetSnapshot());
      }
    }
  }

  _packFighter(f) {
    return {
      id: f.config.id,
      x: Math.round(f.x * 10) / 10,
      y: Math.round(f.y * 10) / 10,
      f: f.facing,
      hp: Math.round(f.hp),
      dhp: Math.round(f.displayHp),
      pw: Math.round(f.power),
      w: f.wins,
      st: f.state,
      an: f.anim,
      at: Math.round(f.animTime * 100) / 100,
      fl: f.flashTimer > 0 ? 1 : 0,
      iv: (f.invulnTimer > 0 && f.state !== 'attack') ? 1 : 0,
      shk: f.shockTimer > 0 ? Math.round(f.shockTimer * 10) / 10 : 0,
      eb: (f.state === 'attack' && f.currentMove && f.currentMove.electricBeam && f.stateTimer >= f.currentMove.startup && f.stateTimer <= f.currentMove.startup + f.currentMove.active) ? 1 : 0,
      frz: f.freezeTimer > 0 ? Math.round(f.freezeTimer * 10) / 10 : 0,
      fa: (f.state === 'attack' && f.currentMove && f.currentMove.freezeAura && f.stateTimer >= f.currentMove.startup && f.stateTimer <= f.currentMove.startup + f.currentMove.active)
        ? Math.round(((f.stateTimer - f.currentMove.startup) / Math.max(0.01, f.currentMove.active)) * 100) / 100
        : -1,
      ot: (f.state === 'attack' && f.currentMove && f.currentMove.overheadText && f.stateTimer >= f.currentMove.startup && f.stateTimer <= f.currentMove.startup + f.currentMove.active) ? 1 : 0,
      pu: Math.round(f.powerUpTimer * 10) / 10,
      mm: Math.round(f.maxModeTimer * 10) / 10,
      gm: Math.round(f.guardMeter),
      cc: f.comboCount,
      sub: Math.round((f.subCharges ?? 3) * 100) / 100,
      ex: f.exploded ? 1 : 0,
    };
  }

  _applyFighter(f, d) {
    f.x = d.x;
    f.y = d.y;
    f.facing = d.f;
    f.hp = d.hp;
    f.displayHp = d.dhp;
    f.power = d.pw;
    f.wins = d.w;
    f.state = d.st;
    f.anim = d.an;
    f.animTime = d.at;
    f.flashTimer = d.fl ? 0.1 : 0;
    f.invulnTimer = d.iv ? 0.1 : 0;
    f.shockTimer = d.shk || 0;
    f._netElectricBeam = Boolean(d.eb);
    f.freezeTimer = d.frz || 0;
    f._netFreezeAuraProg = (typeof d.fa === 'number' && d.fa >= 0) ? d.fa : -1;
    f._netOverheadText = Boolean(d.ot);
    f.powerUpTimer = d.pu;
    f.maxModeTimer = d.mm;
    f.guardMeter = d.gm;
    f.comboCount = d.cc;
    if (typeof d.sub === 'number') f.subCharges = d.sub;
    f.exploded = Boolean(d.ex);
  }

  getNetSnapshot() {
    const events = this._netEvents;
    this._netEvents = [];
    return {
      type: 'state',
      ph: this.phase,
      rd: this.round,
      rt: Math.round(this.roundTime * 10) / 10,
      cx: Math.round(this.camX),
      sh: Math.round(this.shake),
      cf: Math.round(this.counterFlash * 100) / 100,
      dk: Math.round(this.dramaticKoTimer * 100) / 100,
      fx: Math.round(this.dramaticFocusX),
      fy: Math.round(this.dramaticFocusY),
      bn: this.banner,
      t1: this.p1TeamIdx,
      t2: this.p2TeamIdx,
      p1: this._packFighter(this.p1),
      p2: this._packFighter(this.p2),
      pr: this.projectiles.map((p) => ({
        x: Math.round(p.x),
        y: Math.round(p.y),
        f: p.facing,
        a: Math.round((p.angle || 0) * 100) / 100,
        o: p.owner.slot,
        fk: p.frameKey || null,
        sp: { anim: p.spec.anim, scale: p.spec.scale, color: p.spec.color, shape: p.spec.shape, spin: p.spec.spin, w: p.spec.w, h: p.spec.h },
      })),
      sc: this.superClash ? {
        a: Math.round(this.superClash.angle * 1000) / 1000,
        zs: Math.round(this.superClash.zoneStart * 1000) / 1000,
        sp: Math.round(this.superClash.speed * 100) / 100,
        rd: this.superClash.round,
        mr: this.superClash.maxRounds,
        e: Math.round(this.superClash.elapsed * 100) / 100,
        x: Math.round(this.superClash.cx),
        y: Math.round(this.superClash.cy),
        p1h: this.superClash.p1Hits,
        p2h: this.superClash.p2Hits,
        p1s: this.superClash.p1Score,
        p2s: this.superClash.p2Score,
        p1: Math.round(this.superClash.p1Pulse * 10) / 10,
        p2: Math.round(this.superClash.p2Pulse * 10) / 10,
        fd: Math.round((this.superClash.finishDelay || 0) * 100) / 100,
      } : null,
      ev: events,
    };
  }

  applyNetSnapshot(snap) {
    if (!snap || this.netRole !== 'guest') return;
    if (snap.rd !== this.round) {
      this.round = snap.rd;
      this.groundRemains = [];
      this.particles = [];
      this.groundWaves = [];
      this.floatingTexts = [];
    }
    this.phase = snap.ph;
    this.roundTime = snap.rt;
    this.camX = snap.cx;
    this.shake = snap.sh;
    this.counterFlash = snap.cf;
    this.superClash = snap.sc ? {
      angle: snap.sc.a,
      zoneStart: snap.sc.zs,
      speed: snap.sc.sp,
      round: snap.sc.rd,
      maxRounds: snap.sc.mr,
      elapsed: snap.sc.e,
      cx: snap.sc.x,
      cy: snap.sc.y,
      p1Hits: snap.sc.p1h || [],
      p2Hits: snap.sc.p2h || [],
      p1Score: snap.sc.p1s || 0,
      p2Score: snap.sc.p2s || 0,
      p1Pulse: snap.sc.p1 || 0,
      p2Pulse: snap.sc.p2 || 0,
      finishDelay: snap.sc.fd || 0,
    } : null;
    this._notifySuperClashState();
    if (snap.dk > 0 && this.dramaticKoTimer <= 0) {
      this.dramaticKoTimer = snap.dk;
      this.dramaticFocusX = snap.fx;
      this.dramaticFocusY = snap.fy;
    }
    this.banner = snap.bn;
    this.p1TeamIdx = snap.t1;
    this.p2TeamIdx = snap.t2;

    // Swap fighter sprite if Team 3v3 advanced to next teammate
    let swappedTeamFighter = false;
    if (this.p1Team && snap.p1.id !== this.p1.config.id) {
      const cfg = this.p1Team.find((c) => c.id === snap.p1.id);
      if (cfg) {
        this.p1 = this._createFighter(1, cfg, snap.p1.x, snap.p1.f, false);
        swappedTeamFighter = true;
      }
    }
    if (this.p2Team && snap.p2.id !== this.p2.config.id) {
      const cfg = this.p2Team.find((c) => c.id === snap.p2.id);
      if (cfg) {
        this.p2 = this._createFighter(2, cfg, snap.p2.x, snap.p2.f, false);
        swappedTeamFighter = true;
      }
    }
    if (swappedTeamFighter) {
      this._syncMirrorPalette();
    }

    this._applyFighter(this.p1, snap.p1);
    this._applyFighter(this.p2, snap.p2);

    this.projectiles = (snap.pr || []).map((p) => ({
      x: p.x,
      y: p.y,
      facing: p.f,
      angle: p.a,
      owner: p.o === 1 ? this.p1 : this.p2,
      frameKey: p.fk,
      spec: p.sp,
    }));

    // Replay synced SFX & VFX events
    for (const ev of (snap.ev || [])) {
      if (ev.k === 'sfx' && typeof this._rawAudio[ev.m] === 'function') {
        this._rawAudio[ev.m]();
      } else if (ev.k === 'ft') {
        this.spawnFloatingText(ev.x, ev.y, ev.text, ev.color);
      } else if (ev.k === 'sf') {
        this.superFlash = { timer: 0.42, name: ev.name, color: ev.color };
      } else if (ev.k === 'sp') {
        this.spawnSparks(ev.x, ev.y, ev.color, ev.count, Boolean(ev.ring));
      } else if (ev.k === 'hs') {
        this.spawnHitSplashes(ev.x, ev.y, ev.dir, ev.dmg);
      } else if (ev.k === 'gs') {
        this.spawnGroundSlam(ev.x, Boolean(ev.s));
      } else if (ev.k === 've') {
        this.spawnVisceralExplosion(ev.x, ev.y, ev.dir);
      } else if (ev.k === 'sub') {
        this.spawnSubstitutionFX(ev.ox, ev.oy, ev.nx, ev.ny, ev.f, ev.di);
      } else if (ev.k === 'superKoSfx') {
        this._rawAudio.playCustomSuperKO(
          () => this.bgm && this.bgm.fadeOutAndPause(450),
          () => this.bgm && this.bgm.resumeWithFadeIn(650)
        );
      }
    }

    if (this.phase === 'match_end' && !this._guestMatchEndSent) {
      this._guestMatchEndSent = true;
      if (this.onMatchEnd) this.onMatchEnd(this.p1.wins >= 2 ? this.p1 : this.p2, { mode: this.mode, isGuest: true });
    }
  }

  _rectsOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  _getClashZoneTiers() {
    // Ordered strongest -> weakest: red (4), yellow (3), green (2), blue (1)
    return [
      { tier: 'red',    pts: 4, span: 0.26, color: '#ef4444', label: 'CRÍTICO!' },
      { tier: 'yellow', pts: 3, span: 0.30, color: '#facc15', label: 'ÓTIMO!' },
      { tier: 'green',  pts: 2, span: 0.34, color: '#22c55e', label: 'BOM!' },
      { tier: 'blue',   pts: 1, span: 0.38, color: '#38bdf8', label: 'FRACO' },
    ];
  }

  _evalClashTier(angle, zoneStart) {
    const TAU = Math.PI * 2;
    const rel = (((angle - zoneStart) % TAU) + TAU) % TAU;
    let acc = 0;
    for (const z of this._getClashZoneTiers()) {
      acc += z.span;
      if (rel <= acc) return z;
    }
    return { tier: 'miss', pts: 0, color: '#ef4444', label: 'ERROU!' };
  }

  _setupClashRound(sc) {
    const TAU = Math.PI * 2;
    const totalZoneSpan = this._getClashZoneTiers().reduce((s, z) => s + z.span, 0);
    // Place next zone well ahead of current pointer (2.1..4.2 rad ahead) so players always have fair reaction time
    const offset = 2.15 + Math.random() * 1.95;
    sc.zoneStart = (sc.angle + offset) % TAU;
    sc.zoneStartRel = offset;
    sc.zoneEndRel = offset + totalZoneSpan + 0.26;
    sc.lapProgress = 0;
    sc.p1Acted = false;
    sc.p2Acted = false;

    // Pick CPU reflex trigger relative to zoneStart for this round
    const r = Math.random();
    let targetTier = 'green';
    if (this.difficulty === 'snk' || this.isBossMatch) {
      targetTier = r < 0.36 ? 'red' : (r < 0.72 ? 'yellow' : (r < 0.90 ? 'green' : (r < 0.96 ? 'blue' : 'miss')));
    } else if (this.difficulty === 'easy') {
      targetTier = r < 0.08 ? 'red' : (r < 0.24 ? 'yellow' : (r < 0.52 ? 'green' : (r < 0.78 ? 'blue' : 'miss')));
    } else {
      targetTier = r < 0.20 ? 'red' : (r < 0.50 ? 'yellow' : (r < 0.76 ? 'green' : (r < 0.90 ? 'blue' : 'miss')));
    }
    if (targetTier === 'miss') {
      sc.cpuTriggerRel = offset + totalZoneSpan + 0.35; // let it miss naturally
    } else {
      let startOff = 0;
      let span = 0.26;
      for (const z of this._getClashZoneTiers()) {
        if (z.tier === targetTier) {
          span = z.span;
          break;
        }
        startOff += z.span;
      }
      sc.cpuTriggerRel = offset + startOff + (0.2 + Math.random() * 0.6) * span;
    }
  }

  _recordClashHit(sc, slot, result) {
    if (slot === 1) {
      sc.p1Acted = true;
      sc.p1Hits.push(result.tier);
      sc.p1Score += result.pts;
      sc.p1Pulse = 1.0;
    } else {
      sc.p2Acted = true;
      sc.p2Hits.push(result.tier);
      sc.p2Score += result.pts;
      sc.p2Pulse = 1.0;
    }
    if (result.tier === 'red') {
      this.shake = Math.max(this.shake, 13);
      this.audio.counterHit();
      this.spawnSparks(sc.cx, sc.cy, '#ef4444', 18, false);
    } else if (result.tier === 'yellow') {
      this.shake = Math.max(this.shake, 10);
      this.audio.parry();
      this.spawnSparks(sc.cx, sc.cy, '#facc15', 14, false);
    } else if (result.tier === 'green') {
      this.shake = Math.max(this.shake, 8);
      this.audio.hitHeavy();
      this.spawnSparks(sc.cx, sc.cy, '#22c55e', 12, false);
    } else if (result.tier === 'blue') {
      this.shake = Math.max(this.shake, 6);
      this.audio.hitLight();
      this.spawnSparks(sc.cx, sc.cy, '#38bdf8', 10, false);
    } else {
      this.audio.whoosh();
    }
  }

  _evalRpsWinner(a, b) {
    if (a === b) return 0;
    if ((a === 'rock' && b === 'scissors') || (a === 'paper' && b === 'rock') || (a === 'scissors' && b === 'paper')) {
      return 1;
    }
    return 2;
  }

  selectSupremeRpsChoice(slot, choice) {
    const sup = this.supreme;
    if (!sup || sup.phase !== 'rps' || sup.rps.subphase !== 'choose') return false;
    if (!['rock', 'paper', 'scissors'].includes(choice)) return false;
    if (slot === 1 && !sup.rps.p1Choice) {
      sup.rps.p1Choice = choice;
      sup.rps.p1Pulse = 1;
      this.audio.menuMove?.();
      return true;
    }
    if (slot === 2 && !sup.rps.p2Choice) {
      sup.rps.p2Choice = choice;
      sup.rps.p2Pulse = 1;
      this.audio.menuMove?.();
      return true;
    }
    return false;
  }

  handleSupremePointer(cx, cy) {
    const sup = this.supreme;
    if (!sup || sup.phase !== 'rps' || sup.rps.subphase !== 'choose') return false;
    const isCPU = Boolean(this.ai && this.netRole !== 'host' && (this.mode !== 'training' || this.dummyMode === 'cpu'));
    const rects = this._rpsCardRects || [];
    for (const r of rects) {
      if (cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h) {
        const slot = (isCPU || this.netRole) ? 1 : (sup.rps.p1Choice ? 2 : 1);
        return this.selectSupremeRpsChoice(slot, r.choice);
      }
    }
    return false;
  }

  startSupremeSequence(attacker, defender, move) {
    if (this.supreme || this.superClash || this.phase !== 'fight') return;
    this.superFlash = null;
    this.hitStop = 0;
    this.projectiles = [];
    this.shake = 18;
    attacker.vx = 0;
    attacker.vy = 0;
    defender.vx = 0;
    defender.vy = 0;
    attacker.currentMove = null;
    attacker.currentMoveKey = null;
    defender.currentMove = null;
    defender.currentMoveKey = null;
    this.audio.supremeFlash ? this.audio.supremeFlash(attacker?.config?.id) : this.audio.superFlash(attacker?.config?.id);
    this.spawnSparks(attacker.x, attacker.y - 90, move.fxColor || '#38bdf8', 32, false);

    const isCPU = Boolean(this.ai && this.netRole !== 'host' && (this.mode !== 'training' || this.dummyMode === 'cpu'));
    this.supreme = {
      phase: 'cutin', // cutin | rps | exec_arena | exec_sky | exec_finish
      timer: 0,
      attacker,
      defender,
      move,
      appliedDamage: false,
      slamTriggered: false,
      peakTriggered: false,
      rps: {
        subphase: 'choose', // choose | reveal | done
        timer: 0,
        countdown: 2.4,
        lastCountNum: 4,
        round: 1,
        p1Wins: 0,
        p2Wins: 0,
        p1Choice: null,
        p2Choice: null,
        lastWinner: 0, // 0=tie, 1=p1, 2=p2
        p1Pulse: 0,
        p2Pulse: 0,
        cpuPickAt: isCPU ? (0.6 + Math.random() * 0.9) : 99,
        prevP1: { light: true, heavy: true, kick: true },
        prevP2: { light: true, heavy: true, kick: true },
      },
      exec: {
        startX: attacker.x,
        targetX: defender.x,
      },
    };
    this._rpsCardRects = [];
    this._notifySuperClashState();
  }

  _updateSupreme(dt) {
    const sup = this.supreme;
    if (!sup) return;
    sup.timer += dt;
    this._updateParticles(dt);

    if (sup.phase === 'cutin') {
      this.shake = Math.max(this.shake, 3.5);
      if (sup.timer >= 1.35) {
        sup.phase = 'rps';
        sup.timer = 0;
        sup.rps.subphase = 'choose';
        sup.rps.countdown = 2.4;
        sup.rps.lastCountNum = 4;
        this.audio.clash?.();
      }
      return;
    }

    if (sup.phase === 'rps') {
      const r = sup.rps;
      r.p1Pulse = Math.max(0, r.p1Pulse - dt * 4.5);
      r.p2Pulse = Math.max(0, r.p2Pulse - dt * 4.5);
      const isCPU = Boolean(this.ai && this.netRole !== 'host' && (this.mode !== 'training' || this.dummyMode === 'cpu'));
      const choices = ['rock', 'paper', 'scissors'];

      if (r.subphase === 'choose') {
        r.timer += dt;
        r.countdown = Math.max(0, r.countdown - dt);
        const countNum = Math.ceil(r.countdown / 0.8);
        if (countNum >= 1 && countNum <= 3 && countNum < r.lastCountNum) {
          r.lastCountNum = countNum;
          this.audio.menuMove?.();
        }

        const in1 = this._readP1Input();
        if (in1.light && !r.prevP1.light) this.selectSupremeRpsChoice(1, 'rock');
        else if (in1.heavy && !r.prevP1.heavy) this.selectSupremeRpsChoice(1, 'paper');
        else if (in1.kick && !r.prevP1.kick) this.selectSupremeRpsChoice(1, 'scissors');
        r.prevP1 = { light: Boolean(in1.light), heavy: Boolean(in1.heavy), kick: Boolean(in1.kick) };

        if (isCPU) {
          if (!r.p2Choice && r.timer >= r.cpuPickAt) {
            r.p2Choice = choices[Math.floor(Math.random() * 3)];
            r.p2Pulse = 0.7;
          }
        } else {
          const in2 = this.netRole === 'host' ? (this.remoteInput || {}) : this._readP2Input();
          if (in2.light && !r.prevP2.light) this.selectSupremeRpsChoice(2, 'rock');
          else if (in2.heavy && !r.prevP2.heavy) this.selectSupremeRpsChoice(2, 'paper');
          else if (in2.kick && !r.prevP2.kick) this.selectSupremeRpsChoice(2, 'scissors');
          r.prevP2 = { light: Boolean(in2.light), heavy: Boolean(in2.heavy), kick: Boolean(in2.kick) };
        }

        if ((r.p1Choice && r.p2Choice) || r.countdown <= 0) {
          if (!r.p1Choice) r.p1Choice = choices[Math.floor(Math.random() * 3)];
          if (!r.p2Choice) r.p2Choice = choices[Math.floor(Math.random() * 3)];
          r.lastWinner = this._evalRpsWinner(r.p1Choice, r.p2Choice);
          r.subphase = 'reveal';
          r.timer = 0;
          if (r.lastWinner === 1) {
            r.p1Wins += 1;
            r.p1Pulse = 1.2;
            this.shake = Math.max(this.shake, 11);
            this.audio.parry();
            this.spawnSparks(this.width / 2, this.height / 2, '#fde047', 18, false);
          } else if (r.lastWinner === 2) {
            r.p2Wins += 1;
            r.p2Pulse = 1.2;
            this.shake = Math.max(this.shake, 11);
            this.audio.hitHeavy();
            this.spawnSparks(this.width / 2, this.height / 2, '#ef4444', 18, false);
          } else {
            this.audio.clash?.();
          }
        }
      } else if (r.subphase === 'reveal') {
        r.timer += dt;
        if (r.timer >= 1.15) {
          if (r.p1Wins >= 2 || r.p2Wins >= 2) {
            r.subphase = 'done';
            r.timer = 0;
          } else {
            r.round += 1;
            r.subphase = 'choose';
            r.timer = 0;
            r.countdown = 2.4;
            r.lastCountNum = 4;
            r.p1Choice = null;
            r.p2Choice = null;
            r.cpuPickAt = isCPU ? (0.55 + Math.random() * 0.85) : 99;
          }
        }
      } else if (r.subphase === 'done') {
        r.timer += dt;
        if (r.timer >= 0.65) {
          const attackerWins = sup.attacker.slot === 1 ? r.p1Wins : r.p2Wins;
          if (attackerWins >= 2) {
            // Attacker WON! Start Jobson dunk sequence in arena
            const att = sup.attacker;
            const def = sup.defender;
            const facing = def.x >= att.x ? 1 : -1;
            att.facing = facing;
            def.facing = -facing;
            const sStyleStart = sup.move?.supremeStyle;
            let startX;
            if (sStyleStart === 'dwarf_meteor') {
              // Start FAR across the arena from the defender so there is ZERO teleporting!
              const defScreenX = def.x - this.camX;
              const desiredScreenX = defScreenX > 640 ? 165 : (1280 - 165);
              startX = Math.max(110, Math.min(this.stageWidth - 110, this.camX + desiredScreenX));
              const dFace = def.x >= startX ? 1 : -1;
              att.facing = dFace;
              def.facing = -dFace;
            } else {
              startX = Math.max(110, Math.min(this.stageWidth - 110, def.x - facing * 135));
            }
            att.x = startX;
            att.y = 0;
            att.vx = 0;
            att.vy = 0;
            def.vx = 0;
            def.vy = 0;
            def.state = 'hit';
            def.stateTimer = 3.5;
            def.setAnim('hit', true);
            sup.exec.startX = startX;
            sup.exec.targetX = def.x;
            sup.phase = 'exec_arena';
            sup.timer = 0;
            this.audio.supremeExec ? this.audio.supremeExec(att?.config?.id) : this.audio.superFlash(att?.config?.id);
            if (att.slot === 1) {
              this.unlockAchievement?.('supreme_exec');
              const sStyle = sup.move?.supremeStyle;
              if (sStyle === 'bruxo_book') this.unlockAchievement?.('secret_burned');
              else if (sStyle === 'kadu_dentist') this.unlockAchievement?.('secret_tooth');
              else if (sStyle === 'stinky_nuke') this.unlockAchievement?.('secret_stinky');
              else if (sStyle === 'autista_chess') this.unlockAchievement?.('secret_chess');
              else if (sStyle === 'longneck_stampede') this.unlockAchievement?.('secret_stampede');
            }
          } else {
            // Attacker LOST RPS! Refund 1 full bar (+100 Power) and neutral pushback so trying Supreme isn't overly punishing!
            const att = sup.attacker;
            const def = sup.defender;
            att.addPower(100);
            def.triggerParry(this);
            att.state = 'idle';
            att.stateTimer = 0;
            att.vx = -att.facing * 260;
            def.vx = -def.facing * 180;
            att.setAnim('idle', true);
            this.spawnFloatingText(att.x, att.y - 165, 'SUPREMO RESISTIDO! (+1 BARRA)', '#fbbf24');
            this.supreme = null;
            this._rpsCardRects = [];
            this._notifySuperClashState();
          }
        }
      }
      return;
    }

    const style = sup.move.supremeStyle || 'jobson_menorah';

    if (sup.phase === 'exec_arena') {
      if (style === 'bruxo_book') {
        sup.beatFlags = sup.beatFlags || {};
        const att = sup.attacker;
        const def = sup.defender;
        const portalX = att.x + att.facing * 92;
        sup.exec.portalX = portalX;
        if (sup.timer >= 0.35 && !sup.beatFlags.openBook) {
          sup.beatFlags.openBook = true;
          this.audio.special();
          this.shake = 12;
          this.spawnSparks(portalX, -108, '#a855f7', 24, false);
          this.spawnFloatingText(att.x, -165, 'GRIMÓRIO!', '#c084fc');
        }
        // Pull & shrink defender into the book vortex until they completely vanish inside!
        const suckP = Math.min(1, Math.max(0, (sup.timer - 0.55) / 1.05));
        sup.exec.suckP = suckP;
        if (sup.timer >= 0.55) {
          def.state = 'hit';
          def.setAnim('hit');
          if (!sup.beatFlags.suck) {
            sup.beatFlags.suck = true;
            this.audio.superFlash?.();
            this.spawnSparks(portalX, -108, '#38bdf8', 22, true);
            this.spawnFloatingText(def.x, -150, 'SUGADO!', '#c084fc');
          }
          if (suckP < 0.96 && Math.random() < 0.55) {
            const ang = Math.random() * Math.PI * 2;
            const r = 45 + Math.random() * 55;
            this.spawnSparks(portalX + Math.cos(ang) * r, -108 + Math.sin(ang) * r, '#a855f7', 2, true);
          }
          if (suckP >= 0.96 && !sup.beatFlags.swallowed) {
            sup.beatFlags.swallowed = true;
            this.shake = 16;
            this.audio.hitHeavy();
            this.spawnSparks(portalX, -108, '#a855f7', 34, false);
            this.spawnSparks(portalX, -108, '#ffffff', 16, true);
          }
          const ease = suckP * suckP;
          def.x = sup.exec.targetX + (portalX - sup.exec.targetX) * ease;
          def.y = -108 * ease;
        }
        if (sup.timer >= 1.75) {
          def.x = portalX;
          def.y = -108;
          sup.phase = 'exec_sky';
          sup.timer = 0;
          sup.beatFlags = {};
          this.audio.superClashFinish?.();
        }
        return;
      }

      if (style === 'dwarf_meteor') {
        sup.beatFlags = sup.beatFlags || {};
        const att = sup.attacker;
        const grabX = att.x + att.facing * 24;
        // Continuous escalating earthquake tremor while tearing the massive slab out of the arena!
        if (sup.timer >= 0.35 && sup.timer < 3.05) {
          const strainP = Math.min(1, (sup.timer - 0.35) / 2.25);
          this.shake = Math.max(this.shake, 5 + strainP * 15);
          if (Math.random() < 0.45 + strainP * 0.40) {
            this.spawnSparks(grabX + (Math.random() - 0.5) * 95, -8 - Math.random() * 24, Math.random() < 0.5 ? '#f59e0b' : '#78350f', 2, false);
          }
        }
        if (sup.timer >= 0.38 && !sup.beatFlags.crack1) {
          sup.beatFlags.crack1 = true;
          this.shake = 14;
          this.audio.hitHeavy();
          this.spawnSparks(grabX, -14, '#f59e0b', 22, false);
          this.spawnFloatingText(att.x, -142, 'HNNNNGH...!', '#fde047');
          this.groundWaves.push({
            x: grabX,
            y: this.stage.floorY + 2,
            r: 14,
            maxR: 185,
            color: '#f59e0b',
            life: 0.48,
            maxLife: 0.48,
          });
        }
        if (sup.timer >= 1.10 && !sup.beatFlags.crack2) {
          sup.beatFlags.crack2 = true;
          this.shake = 18;
          this.audio.hitHeavy();
          this.spawnSparks(grabX, -24, '#d97706', 28, false);
          this.spawnFloatingText(att.x, -158, 'ARRANCANDO!!', '#fbbf24');
          this.groundWaves.push({
            x: grabX,
            y: this.stage.floorY + 2,
            r: 18,
            maxR: 255,
            color: '#f97316',
            life: 0.55,
            maxLife: 0.55,
          });
        }
        if (sup.timer >= 1.85 && !sup.beatFlags.rip) {
          sup.beatFlags.rip = true;
          this.shake = 24;
          this.audio.hitHeavy();
          this.audio.special();
          this.spawnSparks(grabX, -52, '#f97316', 36, false);
          this.spawnSparks(grabX, -52, '#fde047', 18, true);
          this.groundWaves.push({
            x: grabX,
            y: this.stage.floorY + 2,
            r: 22,
            maxR: 310,
            color: '#fde047',
            life: 0.60,
            maxLife: 0.60,
          });
        }
        if (sup.timer >= 2.45 && !sup.beatFlags.hoist) {
          sup.beatFlags.hoist = true;
          this.shake = 22;
          this.audio.special();
          this.spawnSparks(att.x, -155, '#fde047', 30, true);
          this.spawnFloatingText(att.x, -210, 'PESADO DEMAIS!!', '#f97316');
        }
        if (sup.timer >= 3.15) {
          sup.phase = 'exec_sky';
          sup.timer = 0;
          sup.beatFlags = {};
          this.audio.whoosh?.();
        }
        return;
      }

      if (style === 'motohacker_gang') {
        sup.beatFlags = sup.beatFlags || {};
        const att = sup.attacker;
        if (sup.timer >= 0.45 && !sup.beatFlags.dial) {
          sup.beatFlags.dial = true;
          this.shake = 6;
          this.audio.special();
          this.spawnFloatingText(att.x, -168, 'CHAMANDO O BONDE!', '#f97316');
        }
        if (sup.timer >= 1.15 && !sup.beatFlags.hornCall) {
          sup.beatFlags.hornCall = true;
          this.shake = 10;
          this.audio.motoHorn?.();
          this.audio.motoRev?.();
          this.groundWaves.push({
            x: att.x,
            y: this.stage.floorY + 2,
            r: 14,
            maxR: 195,
            color: '#f97316',
            life: 0.42,
            maxLife: 0.42,
          });
        }
        if (sup.timer >= 1.95) {
          sup.phase = 'exec_sky'; // reused as full-map biker invasion on current arena
          sup.timer = 0;
          sup.beatFlags = {};
          sup.hornTimer = 0;
          sup.dustTimer = 0;
          this.stageMotoTrash = true;
          this.shake = 16;
          this.audio.motoHorn?.();
          this.audio.motoRev?.();
        }
        return;
      }

      if (style === 'stinky_nuke') {
        sup.beatFlags = sup.beatFlags || {};
        const att = sup.attacker;
        const def = sup.defender;
        const shockBeats = [
          { k: 'e1', at: 0.78, txt: 'CHOQUE!', col: '#38bdf8', shake: 14 },
          { k: 'e2', at: 1.08, txt: 'TORRADO!', col: '#fde047', shake: 18 },
        ];
        for (const b of shockBeats) {
          if (sup.timer >= b.at && !sup.beatFlags[b.k]) {
            sup.beatFlags[b.k] = true;
            sup.lastHitAt = sup.timer;
            sup.lastHitHeavy = true;
            sup.lastHitElec = true;
            this.shake = Math.max(this.shake, b.shake);
            this.audio.electricShock?.();
            this.audio.hitHeavy();
            this.spawnSparks(def.x, -86, '#38bdf8', 24, false);
            this.spawnSparks(def.x, -86, '#fde047', 16, true);
            this.spawnFloatingText(def.x, -162, b.txt, b.col);
          }
        }
        const clothBeats = [
          { k: 'c1', at: 1.65, txt: 'FEDIDO!' },
          { k: 'c2', at: 2.05, txt: 'PÁÁÁ!' },
          { k: 'c3', at: 2.45, txt: 'TOME!' },
        ];
        for (const b of clothBeats) {
          if (sup.timer >= b.at && !sup.beatFlags[b.k]) {
            sup.beatFlags[b.k] = true;
            sup.lastHitAt = sup.timer;
            sup.lastHitHeavy = b.k === 'c3';
            sup.lastHitElec = false;
            this.shake = Math.max(this.shake, b.k === 'c3' ? 18 : 12);
            if (b.k === 'c3') this.audio.hitHeavy();
            else this.audio.hitLight();
            this.spawnSparks(def.x, -84, '#84cc16', 22, false);
            this.spawnSparks(def.x, -84, '#bef264', 10, true);
            this.spawnHitSplashes(def.x, -84, att.facing, b.k === 'c3' ? 180 : 100);
            this.spawnFloatingText(def.x + (Math.random() - 0.5) * 32, -155, b.txt, '#a3e635');
          }
        }
        if (sup.timer >= 2.90) {
          sup.phase = 'exec_sky';
          sup.timer = 0;
          sup.beatFlags = {};
        }
        return;
      }

      if (style === 'kazan_meteor' || style === 'trespernas_meteor') {
        sup.beatFlags = sup.beatFlags || {};
        const att = sup.attacker;
        const def = sup.defender;
        const isTP = style === 'trespernas_meteor';
        if (sup.timer >= 0.25 && !sup.beatFlags.inflate) {
          sup.beatFlags.inflate = true;
          this.shake = 10;
          this.audio.special();
          this.spawnSparks(att.x, -85, isTP ? '#f97316' : '#f59e0b', 20, false);
          this.spawnFloatingText(att.x, -165, isTP ? 'CARREGANDO!' : 'INFLANDO!', '#fbbf24');
        }
        if (sup.timer >= 0.72 && !sup.beatFlags.grab) {
          sup.beatFlags.grab = true;
          sup.lastHitAt = sup.timer;
          this.shake = 16;
          this.audio.throwImpact?.();
          this.audio.hitHeavy();
          this.spawnSparks(def.x, -85, '#f59e0b', 24, false);
          this.spawnSparks(def.x, -85, '#ffffff', 12, true);
          this.spawnFloatingText(def.x, -165, 'AGARRADO!', '#fde047');
        }
        if (sup.timer >= 1.25 && !sup.beatFlags.launch) {
          sup.beatFlags.launch = true;
          this.shake = 20;
          this.audio.jump?.();
          this.audio.superFlash();
          this.groundWaves.push({
            x: att.x,
            y: this.stage.floorY + 2,
            r: 20,
            maxR: 260,
            color: '#f59e0b',
            life: 0.45,
            maxLife: 0.45,
          });
        }
        if (sup.timer >= 2.15) {
          sup.phase = 'exec_sky';
          sup.timer = 0;
          sup.beatFlags = {};
          this.shake = 18;
        }
        return;
      }

      if (style === 'kadu_dentist') {
        sup.beatFlags = sup.beatFlags || {};
        const att = sup.attacker;
        const def = sup.defender;
        if (sup.timer >= 0.80 && !sup.beatFlags.pliersReady) {
          sup.beatFlags.pliersReady = true;
          this.shake = 8;
          this.audio.special();
          this.spawnSparks(att.x + att.facing * 42, -95, '#ef4444', 14, false);
        }
        if (sup.timer >= 1.70 && !sup.beatFlags.grip) {
          sup.beatFlags.grip = true;
          this.shake = 12;
          this.audio.hitLight();
          this.spawnHitSplashes(def.x, def.y - 105, -att.facing, 130);
          this.spawnSparks(def.x, def.y - 105, '#fde047', 16, false);
        }
        if (sup.timer >= 2.15 && !sup.beatFlags.yank) {
          sup.beatFlags.yank = true;
          this.shake = 20;
          this.audio.hitHeavy();
          this.spawnHitSplashes(def.x, def.y - 110, -att.facing, 260);
          for (let i = 0; i < 18; i++) {
            const cols = ['#dc2626', '#b91c1c', '#ef4444', '#991b1b'];
            this.particles.push({
              x: def.x + (Math.random() - 0.5) * 18,
              y: this.stage.floorY + def.y - 115 + (Math.random() - 0.5) * 14,
              vx: -att.facing * (40 + Math.random() * 140) + (Math.random() - 0.5) * 80,
              vy: -(60 + Math.random() * 160),
              gravity: 680,
              size: 3.2 + Math.random() * 3.8,
              color: cols[i % cols.length],
              isBloodDrip: true,
              life: 0.55 + Math.random() * 0.35,
              maxLife: 0.9,
            });
          }
          this.spawnFloatingText(def.x, def.y - 170, 'DENTE ARRANCADO!', '#ef4444');
        }
        if (sup.timer >= 2.70) {
          sup.phase = 'exec_sky';
          sup.timer = 0;
          sup.beatFlags = {};
        }
        return;
      }

      if (style === 'autista_chess') {
        sup.beatFlags = sup.beatFlags || {};
        if (sup.timer >= 0.65 && !sup.beatFlags.dropped) {
          sup.beatFlags.dropped = true;
          this.shake = 16;
          this.audio.special();
          const att = sup.attacker;
          this.spawnSparks(att.x + att.facing * 36, -30, '#facc15', 30, false);
          this.spawnSparks(att.x + att.facing * 36, -30, '#38bdf8', 22, true);
          this.groundWaves.push({
            x: att.x + att.facing * 36,
            y: this.stage.floorY + 2,
            r: 18,
            maxR: 250,
            color: '#facc15',
            life: 0.45,
            maxLife: 0.45,
          });
        }
        if (sup.timer >= 1.45) {
          sup.phase = 'exec_sky';
          sup.timer = 0;
          sup.beatFlags = {};
          this.shake = 18;
          this.audio.superFlash();
        }
        return;
      }

      if (style === 'longneck_stampede') {
        sup.beatFlags = sup.beatFlags || {};
        const att = sup.attacker;
        const def = sup.defender;
        if (sup.timer >= 0.55 && !sup.beatFlags.neckHit) {
          sup.beatFlags.neckHit = true;
          this.shake = 14;
          this.audio.hitHeavy();
          this.spawnSparks(def.x, def.y - 90, '#facc15', 24, false);
          this.spawnSparks(def.x, def.y - 90, '#ffffff', 12, true);
          this.spawnFloatingText(def.x, def.y - 165, 'ATORDOADO!', '#fde047');
        }
        if (sup.timer >= 1.22 && !sup.beatFlags.whistled) {
          sup.beatFlags.whistled = true;
          this.shake = 8;
          this.audio.whistle?.();
          this.groundWaves.push({
            x: att.x,
            y: this.stage.floorY + 2,
            r: 14,
            maxR: 185,
            color: '#facc15',
            life: 0.42,
            maxLife: 0.42,
          });
        }
        if (sup.timer >= 2.15) {
          sup.phase = 'exec_sky'; // reused as full-map stampede on current arena
          sup.timer = 0;
          sup.beatFlags = {};
          sup.hoofTimer = 0;
          sup.dustTimer = 0;
          this.stageTrampleMarks = true;
          this.shake = 16;
          this.audio.stampedeHoof?.();
        }
        return;
      }

      if (style === 'ratmaster_sky_drop') {
        sup.beatFlags = sup.beatFlags || {};
        const att = sup.attacker;
        const def = sup.defender;
        const beats = [
          { k: 'b1', at: 0.35, heavy: false, shake: 10, txt: 'POW!' },
          { k: 'b2', at: 0.72, heavy: false, shake: 12, txt: 'BAM!' },
          { k: 'b3', at: 1.08, heavy: true, shake: 16, txt: 'CRACK!' },
          { k: 'b4', at: 1.48, heavy: true, shake: 22, txt: 'VOOA!' },
        ];
        for (const b of beats) {
          if (sup.timer >= b.at && !sup.beatFlags[b.k]) {
            sup.beatFlags[b.k] = true;
            sup.lastHitAt = sup.timer;
            sup.lastHitHeavy = b.heavy;
            this.shake = Math.max(this.shake, b.shake);
            if (b.heavy) this.audio.hitHeavy();
            else this.audio.hitLight();
            this.spawnSparks(def.x, def.y - 84, '#22d3ee', b.heavy ? 28 : 16, false);
            this.spawnSparks(def.x, def.y - 84, '#ffffff', b.heavy ? 14 : 8, true);
            this.spawnHitSplashes(def.x, def.y - 84, att.facing, b.heavy ? 170 : 95);
            this.spawnFloatingText(def.x + (Math.random() - 0.5) * 32, def.y - 148, b.txt, b.heavy ? '#fde047' : '#7dd3fc');
          }
        }
        // Uppercut launch sends defender soaring into the sky!
        if (sup.timer >= 1.48) {
          const lp = Math.min(1, (sup.timer - 1.48) / 0.37);
          def.y = -lp * lp * 640;
        }
        if (sup.timer >= 1.85) {
          sup.phase = 'exec_sky';
          sup.timer = 0;
          sup.beatFlags = {};
          this.shake = 16;
          this.audio.superFlash();
        }
        return;
      }

      if (sup.timer >= 0.95 && !sup.slamTriggered) {
        sup.slamTriggered = true;
        this.shake = 22;
        this.audio.hitHeavy();
        this.audio.electricShock?.();
        const att = sup.attacker;
        this.spawnSparks(att.x + att.facing * 30, -40, '#38bdf8', 36, false);
        this.spawnSparks(att.x + att.facing * 30, -40, '#ffffff', 20, true);
        this.groundWaves.push({
          x: att.x,
          y: this.stage.floorY + 2,
          r: 20,
          maxR: 260,
          color: '#38bdf8',
          life: 0.45,
          maxLife: 0.45,
        });
      }
      if (sup.timer >= 1.75) {
        sup.phase = 'exec_sky';
        sup.timer = 0;
        this.shake = 18;
        this.audio.electricShock?.();
      }
      return;
    }

    if (sup.phase === 'exec_sky') {
      if (style === 'bruxo_book') {
        sup.beatFlags = sup.beatFlags || {};
        const att = sup.attacker;
        const def = sup.defender;
        const bookX = att.x + att.facing * 92;
        const hits = [0.32, 0.70, 1.08, 1.48];
        const hitLabels = ['POW!', 'CRACK!', 'QUEIMA!', 'BOOM!'];
        hits.forEach((ht, idx) => {
          const k = `bhit_${idx}`;
          if (sup.timer >= ht && !sup.beatFlags[k]) {
            sup.beatFlags[k] = true;
            sup.lastBookHitAt = sup.timer;
            this.audio.hitHeavy();
            this.shake = 18 + idx * 4;
            this.spawnSparks(bookX + (idx % 2 === 0 ? -24 : 24), -110, idx % 2 === 0 ? '#ef4444' : '#f97316', 26, false);
            this.spawnSparks(bookX, -110, '#a855f7', 18, true);
            this.spawnFloatingText(bookX + (idx % 2 === 0 ? -28 : 28), -165 - idx * 8, hitLabels[idx], idx === 3 ? '#fde047' : '#f87171');
            def.flashTimer = 0.14;
            def.state = 'hit';
            def.setAnim('hit', true);
          }
        });
        if (sup.timer >= 1.85) {
          sup.phase = 'exec_finish';
          sup.timer = 0;
          sup.beatFlags = {};
        }
        return;
      }

      if (style === 'dwarf_meteor') {
        sup.beatFlags = sup.beatFlags || {};
        const att = sup.attacker;
        const def = sup.defender;
        if (sup.timer >= 0.08 && !sup.beatFlags.throwText) {
          sup.beatFlags.throwText = true;
          this.audio.special();
          this.spawnFloatingText(att.x, -162, 'METEORO!', '#f97316');
        }
        if (sup.timer >= 0.95 && !sup.beatFlags.impact) {
          sup.beatFlags.impact = true;
          // Permanently transform arena into the meteor crater stage right on boulder impact!
          this.stage = METEOR_CRATER_STAGE;
          this.stageBlueFlames = false;
          this.stageCraters = [];
          this.stageTrampleMarks = false;
          this.stageMotoTrash = false;

          this.groundWaves.push({
            x: def.x,
            y: this.stage.floorY + 2,
            r: 28,
            maxR: 360,
            color: '#f97316',
            life: 0.62,
            maxLife: 0.62,
          });
          this.spawnGroundSlam?.(def.x, true);
          this.audio.superClashFinish?.();
          this.audio.hitHeavy();
          this.shake = 32;

          if (!sup.appliedDamage) {
            sup.appliedDamage = true;
            const prevInv = def.invulnTimer;
            const prevBack = def._holdingBack;
            def.invulnTimer = 0;
            def._holdingBack = false;
            def.takeHit({
              name: sup.move.name,
              damage: sup.move.damage,
              fixedDamage: sup.move.damage,
              chip: 0,
              knockback: 560,
              launchY: -490,
              hitstun: 0.82,
              type: 'super',
              fxColor: '#f97316',
            }, att, this);
            def.invulnTimer = prevInv;
            def._holdingBack = prevBack;
            this.spawnSparks(def.x, -70, '#f97316', 48, false);
            this.spawnSparks(def.x, -70, '#fde047', 28, true);
            this.spawnFloatingText(def.x, def.y - 175, `★ ${sup.move.name}! -${sup.move.damage} ★`, '#fbbf24');
          }
        }
        if (sup.timer >= 1.60) {
          sup.phase = 'exec_finish';
          sup.timer = 0;
        }
        return;
      }

      if (style === 'motohacker_gang') {
        sup.beatFlags = sup.beatFlags || {};
        sup.hornTimer = (sup.hornTimer || 0) + dt;
        sup.dustTimer = (sup.dustTimer || 0) + dt;
        this.shake = Math.max(this.shake, 14 + 5 * Math.sin(this.time * 30));

        if (sup.hornTimer >= 0.48) {
          sup.hornTimer = 0;
          this.audio.motoHorn?.();
        }
        if (sup.dustTimer >= 0.055) {
          sup.dustTimer = 0;
          const dx = this.camX + Math.random() * this.width;
          this.spawnDust(dx, -Math.random() * 20, sup.attacker.facing);
        }

        const def = sup.defender;
        const hitBeats = [
          { k: 'm1', at: 0.48, txt: 'BIP BIP!' },
          { k: 'm2', at: 0.98, txt: 'ATROPELADO!' },
          { k: 'm3', at: 1.52, txt: 'VRRUUUM!' },
          { k: 'm4', at: 2.05, txt: 'OLHA O GRAU!' },
        ];
        for (const b of hitBeats) {
          if (sup.timer >= b.at && !sup.beatFlags[b.k]) {
            sup.beatFlags[b.k] = true;
            sup.lastHitAt = sup.timer;
            sup.lastHitHeavy = true;
            this.shake = Math.max(this.shake, 22);
            this.audio.hitHeavy();
            this.audio.motoRev?.();
            this.spawnSparks(def.x, -72, '#f97316', 26, false);
            this.spawnSparks(def.x, -72, '#fde047', 16, true);
            this.spawnHitSplashes(def.x, -76, sup.attacker.facing, 190);
            this.spawnFloatingText(def.x + (Math.random() - 0.5) * 44, -158, b.txt, '#fde047');
          }
        }

        if (sup.timer >= 2.70) {
          if (!sup.appliedDamage) {
            sup.appliedDamage = true;
            const att = sup.attacker;
            const prevInv = def.invulnTimer;
            const prevBack = def._holdingBack;
            def.invulnTimer = 0;
            def._holdingBack = false;
            def.takeHit({
              name: sup.move.name,
              damage: sup.move.damage,
              fixedDamage: sup.move.damage,
              chip: 0,
              knockback: 540,
              launchY: -470,
              hitstun: 0.80,
              type: 'super',
              fxColor: '#f97316',
            }, att, this);
            def.invulnTimer = prevInv;
            def._holdingBack = prevBack;
            this.shake = 26;
            this.audio.superClashFinish?.();
            this.spawnSparks(def.x, -85, '#f97316', 40, false);
            this.spawnSparks(def.x, -85, '#fde047', 22, true);
            this.spawnFloatingText(def.x, def.y - 175, `★ ${sup.move.name}! -${sup.move.damage} ★`, '#fb923c');
          }
          sup.phase = 'exec_finish';
          sup.timer = 0;
        }
        return;
      }

      if (style === 'stinky_nuke') {
        sup.beatFlags = sup.beatFlags || {};
        const att = sup.attacker;
        const def = sup.defender;
        if (sup.timer >= 0.42 && !sup.beatFlags.nuke) {
          sup.beatFlags.nuke = true;
          this.shake = 30;
          this.audio.superClashFinish?.();
          this.audio.visceralExplosion?.();
          this.audio.hitHeavy();
          this.groundWaves.push({
            x: def.x,
            y: this.stage.floorY + 2,
            r: 24,
            maxR: 340,
            color: '#84cc16',
            life: 0.62,
            maxLife: 0.62,
          });
          this.spawnSparks(def.x, -95, '#84cc16', 44, false);
          this.spawnSparks(def.x, -95, '#bef264', 28, true);
          this.spawnSparks(def.x, -95, '#fde047', 16, true);
          this.spawnHitSplashes(def.x, -95, att.facing, 300);
        }
        if (sup.timer >= 0.62 && !sup.appliedDamage) {
          sup.appliedDamage = true;
          const prevInv = def.invulnTimer;
          const prevBack = def._holdingBack;
          def.invulnTimer = 0;
          def._holdingBack = false;
          def.takeHit({
            name: sup.move.name,
            damage: sup.move.damage,
            fixedDamage: sup.move.damage,
            chip: 0,
            knockback: 520,
            launchY: -470,
            hitstun: 0.80,
            type: 'super',
            fxColor: '#84cc16',
          }, att, this);
          def.invulnTimer = prevInv;
          def._holdingBack = prevBack;
          this.spawnFloatingText(def.x, def.y - 175, `★ ${sup.move.name}! -${sup.move.damage} ★`, '#a3e635');
          // Purely cosmetic green stink aura on the victim for the rest of the match
          this.stinkyFighters.add(`${def.slot}:${def.config.id}`);
        }
        if (sup.timer >= 1.65) {
          sup.phase = 'exec_finish';
          sup.timer = 0;
        }
        return;
      }

      if (style === 'kazan_meteor' || style === 'trespernas_meteor') {
        sup.beatFlags = sup.beatFlags || {};
        this.shake = Math.max(this.shake, sup.timer >= 1.2 ? 22 : 10);
        if (sup.timer >= 0.45 && !sup.beatFlags.whoosh1) {
          sup.beatFlags.whoosh1 = true;
          this.audio.whoosh?.();
        }
        if (sup.timer >= 1.25 && !sup.beatFlags.ignite) {
          sup.beatFlags.ignite = true;
          this.audio.special();
          this.shake = 24;
        }
        if (sup.timer >= 2.10) {
          const impactX = Math.max(220, Math.min(this.stageWidth - 220, this.stageWidth / 2));
          const att = sup.attacker;
          const def = sup.defender;
          att.x = impactX;
          att.y = 0;
          att.vx = 0;
          att.vy = 0;
          def.x = impactX + att.facing * 72;
          def.y = 0;
          this.camX = Math.max(0, Math.min(this.stageWidth - this.width, impactX - this.width / 2));
          sup.impactTriggered = false;
          sup.phase = 'exec_finish';
          sup.timer = 0;
        }
        return;
      }

      if (style === 'kadu_dentist') {
        sup.beatFlags = sup.beatFlags || {};
        const att = sup.attacker;
        const def = sup.defender;
        if (sup.timer >= 0.12 && !sup.beatFlags.boom) {
          sup.beatFlags.boom = true;
          this.shake = 26;
          this.audio.superClashFinish?.();
          this.audio.hitHeavy();
          this.spawnSparks(def.x, def.y - 100, '#ef4444', 44, false);
          this.spawnSparks(def.x, def.y - 100, '#fb923c', 26, false);
          this.spawnSparks(def.x, def.y - 100, '#ffffff', 18, true);
          this.groundWaves.push({
            x: def.x,
            y: this.stage.floorY + 2,
            r: 20,
            maxR: 280,
            color: '#ef4444',
            life: 0.48,
            maxLife: 0.48,
          });
          this.spawnHitSplashes(def.x, def.y - 100, -att.facing, 300);
          for (let i = 0; i < 24; i++) {
            const cols = ['#dc2626', '#b91c1c', '#ef4444', '#991b1b'];
            this.particles.push({
              x: def.x + (Math.random() - 0.5) * 26,
              y: this.stage.floorY + def.y - 110 + (Math.random() - 0.5) * 24,
              vx: (Math.random() - 0.5) * 280,
              vy: -(80 + Math.random() * 220),
              gravity: 660,
              size: 3.4 + Math.random() * 4.0,
              color: cols[i % cols.length],
              isBloodDrip: true,
              life: 0.6 + Math.random() * 0.4,
              maxLife: 1.0,
            });
          }
        }
        if (sup.timer >= 0.32 && !sup.appliedDamage) {
          sup.appliedDamage = true;
          const prevInv = def.invulnTimer;
          const prevBack = def._holdingBack;
          def.invulnTimer = 0;
          def._holdingBack = false;
          def.takeHit({
            name: sup.move.name,
            damage: sup.move.damage,
            fixedDamage: sup.move.damage,
            chip: 0,
            knockback: 500,
            launchY: -450,
            hitstun: 0.78,
            type: 'super',
            fxColor: '#ef4444',
          }, att, this);
          def.invulnTimer = prevInv;
          def._holdingBack = prevBack;
          this.spawnFloatingText(def.x, def.y - 175, `★ ${sup.move.name}! -${sup.move.damage} ★`, '#ef4444');
          // Purely cosmetic heavy blood-dripping effect on the victim for the rest of the match
          this.bleedingFighters.add(`${def.slot}:${def.config.id}`);
        }
        if (sup.timer >= 1.15) {
          sup.phase = 'exec_finish';
          sup.timer = 0;
        }
        return;
      }

      if (style === 'autista_chess') {
        sup.beatFlags = sup.beatFlags || {};
        this.shake = Math.max(this.shake, sup.timer >= 2.40 ? 20 : 8);
        const chessBeats = [
          { k: 'c1', at: 0.45, shake: 11, sfx: 'hitLight' },
          { k: 'c2', at: 0.95, shake: 14, sfx: 'hitHeavy' },
          { k: 'c3', at: 1.45, shake: 16, sfx: 'hitHeavy' },
          { k: 'c4', at: 1.95, shake: 19, sfx: 'electricShock' },
          { k: 'c5', at: 2.45, shake: 22, sfx: 'hitHeavy' },
          { k: 'c6', at: 2.75, shake: 24, sfx: 'superClashFinish' },
        ];
        for (const b of chessBeats) {
          if (sup.timer >= b.at && !sup.beatFlags[b.k]) {
            sup.beatFlags[b.k] = true;
            this.shake = Math.max(this.shake, b.shake);
            this.audio[b.sfx]?.();
          }
        }
        if (sup.timer >= 3.10) {
          // Permanently transform the arena into the destroyed chess dimension!
          this.stage = CHESS_DESTROYED_STAGE;
          this.stageBlueFlames = false;
          this.stageCraters = [];
          this.stageTrampleMarks = false;
          if (!sup.appliedDamage) {
            sup.appliedDamage = true;
            const att = sup.attacker;
            const def = sup.defender;
            const prevInv = def.invulnTimer;
            const prevBack = def._holdingBack;
            def.invulnTimer = 0;
            def._holdingBack = false;
            def.takeHit({
              name: sup.move.name,
              damage: sup.move.damage,
              fixedDamage: sup.move.damage,
              chip: 0,
              knockback: 520,
              launchY: -460,
              hitstun: 0.78,
              type: 'super',
              fxColor: '#facc15',
              electricShock: true,
            }, att, this);
            def.invulnTimer = prevInv;
            def._holdingBack = prevBack;
            this.shake = 24;
            this.spawnSparks(def.x, def.y - 90, '#facc15', 40, false);
            this.spawnSparks(def.x, def.y - 90, '#38bdf8', 24, true);
            this.spawnFloatingText(def.x, def.y - 175, `★ XEQUE-MATE! -${sup.move.damage} ★`, '#fde047');
          }
          sup.phase = 'exec_finish';
          sup.timer = 0;
        }
        return;
      }

      if (style === 'longneck_stampede') {
        sup.beatFlags = sup.beatFlags || {};
        sup.hoofTimer = (sup.hoofTimer || 0) + dt;
        sup.dustTimer = (sup.dustTimer || 0) + dt;
        this.shake = Math.max(this.shake, 13 + 5 * Math.sin(this.time * 28));

        if (sup.hoofTimer >= 0.13) {
          sup.hoofTimer = 0;
          this.audio.stampedeHoof?.();
        }
        if (sup.dustTimer >= 0.06) {
          sup.dustTimer = 0;
          const dx = this.camX + Math.random() * this.width;
          this.spawnDust(dx, -Math.random() * 24, sup.attacker.facing);
        }

        const def = sup.defender;
        const trampleBeats = [
          { k: 't1', at: 0.55, txt: 'CRUSH!' },
          { k: 't2', at: 0.95, txt: 'PISOTEADO!' },
          { k: 't3', at: 1.35, txt: 'BUM!' },
          { k: 't4', at: 1.75, txt: 'MUUU!' },
        ];
        for (const b of trampleBeats) {
          if (sup.timer >= b.at && !sup.beatFlags[b.k]) {
            sup.beatFlags[b.k] = true;
            sup.lastHitAt = sup.timer;
            sup.lastHitHeavy = true;
            this.shake = Math.max(this.shake, 20);
            this.audio.hitHeavy();
            this.spawnSparks(def.x, def.y - 72, '#facc15', 24, false);
            this.spawnSparks(def.x, def.y - 72, '#fed7aa', 14, true);
            this.spawnHitSplashes(def.x, def.y - 76, sup.attacker.facing, 165);
            this.spawnFloatingText(def.x + (Math.random() - 0.5) * 44, def.y - 155, b.txt, '#fde047');
          }
        }

        if (sup.timer >= 2.35) {
          if (!sup.appliedDamage) {
            sup.appliedDamage = true;
            const att = sup.attacker;
            const prevInv = def.invulnTimer;
            const prevBack = def._holdingBack;
            def.invulnTimer = 0;
            def._holdingBack = false;
            def.takeHit({
              name: sup.move.name,
              damage: sup.move.damage,
              fixedDamage: sup.move.damage,
              chip: 0,
              knockback: 500,
              launchY: -440,
              hitstun: 0.78,
              type: 'super',
              fxColor: '#facc15',
            }, att, this);
            def.invulnTimer = prevInv;
            def._holdingBack = prevBack;
            this.shake = 22;
            this.audio.superClashFinish?.();
            this.spawnSparks(def.x, def.y - 85, '#facc15', 36, false);
            this.spawnSparks(def.x, def.y - 85, '#ffffff', 18, true);
            this.spawnFloatingText(def.x, def.y - 175, `★ ${sup.move.name}! -${sup.move.damage} ★`, '#fde047');
          }
          sup.phase = 'exec_finish';
          sup.timer = 0;
        }
        return;
      }

      if (style === 'ratmaster_sky_drop') {
        sup.beatFlags = sup.beatFlags || {};
        this.shake = Math.max(this.shake, sup.timer >= 1.50 ? 18 : 6);
        const skyBeats = [
          { k: 's1', at: 0.30, heavy: false },
          { k: 's2', at: 0.62, heavy: false },
          { k: 's3', at: 0.94, heavy: true },
          { k: 's4', at: 1.28, heavy: true },
          { k: 's5', at: 1.62, heavy: true },
        ];
        for (const b of skyBeats) {
          if (sup.timer >= b.at && !sup.beatFlags[b.k]) {
            sup.beatFlags[b.k] = true;
            sup.lastHitAt = sup.timer;
            sup.lastHitHeavy = b.heavy;
            this.shake = Math.max(this.shake, b.heavy ? 20 : 12);
            if (b.heavy) this.audio.hitHeavy();
            else this.audio.hitLight();
          }
        }
        if (sup.timer >= 2.05) {
          // Switch to a random playable stage (excluding current stage; sky_bg is never in STAGES!)
          const candidates = STAGES.filter((s) => s.id !== this.stage.id);
          const nextStage = candidates.length > 0
            ? candidates[Math.floor(Math.random() * candidates.length)]
            : STAGES[0];
          this.stage = nextStage;
          this.stageBlueFlames = false;
          this.stageCraters = [];
          this.stageTrampleMarks = false;
          if (this.bgm && typeof this.bgm.playStage === 'function') {
            this.bgm.playStage(nextStage.id);
          }

          const impactX = Math.max(220, Math.min(this.stageWidth - 220, this.stageWidth / 2));
          const att = sup.attacker;
          const def = sup.defender;
          att.x = impactX;
          att.y = 0;
          att.vx = 0;
          att.vy = 0;
          def.x = impactX + att.facing * 64;
          def.y = 0;
          this.camX = Math.max(0, Math.min(this.stageWidth - this.width, impactX - this.width / 2));

          // Spawn persistent ground crater at impact point!
          this.stageCraters.push({ x: impactX, y: this.stage.floorY, r: 96, seed: Math.random() * 100 });
          this.groundWaves.push({
            x: impactX,
            y: this.stage.floorY + 2,
            r: 24,
            maxR: 300,
            color: '#22d3ee',
            life: 0.55,
            maxLife: 0.55,
          });
          this.audio.superClashFinish?.();
          this.shake = 26;

          if (!sup.appliedDamage) {
            sup.appliedDamage = true;
            const prevInv = def.invulnTimer;
            const prevBack = def._holdingBack;
            def.invulnTimer = 0;
            def._holdingBack = false;
            def.takeHit({
              name: sup.move.name,
              damage: sup.move.damage,
              fixedDamage: sup.move.damage,
              chip: 0,
              knockback: 490,
              launchY: -460,
              hitstun: 0.78,
              type: 'super',
              fxColor: '#22d3ee',
              electricShock: true,
            }, att, this);
            def.invulnTimer = prevInv;
            def._holdingBack = prevBack;
            this.spawnSparks(impactX, -60, '#22d3ee', 42, false);
            this.spawnSparks(impactX, -60, '#ffffff', 22, true);
            this.spawnFloatingText(def.x, def.y - 175, `★ ${sup.move.name}! -${sup.move.damage} ★`, '#22d3ee');
          }
          sup.phase = 'exec_finish';
          sup.timer = 0;
        }
        return;
      }

      // Default: Jobson Menorah sky cutscene
      this.shake = Math.max(this.shake, sup.timer >= 1.05 ? 16 : 6);
      if (sup.timer >= 1.05 && !sup.peakTriggered) {
        sup.peakTriggered = true;
        this.shake = 24;
        this.audio.superClashFinish?.();
      }
      if (sup.timer >= 1.70) {
        // Apply unblockable Supreme damage on cut back to arena!
        if (!sup.appliedDamage) {
          sup.appliedDamage = true;
          const att = sup.attacker;
          const def = sup.defender;
          const launchDir = def.x >= att.x ? 1 : -1;
          att.facing = launchDir;
          const prevInv = def.invulnTimer;
          const prevBack = def._holdingBack;
          def.invulnTimer = 0;
          def._holdingBack = false;
          def.takeHit({
            name: sup.move.name,
            damage: sup.move.damage,
            fixedDamage: sup.move.damage,
            chip: 0,
            knockback: 520,
            launchY: -460,
            hitstun: 0.75,
            type: 'super',
            fxColor: '#38bdf8',
            electricShock: true,
          }, att, this);
          def.invulnTimer = prevInv;
          def._holdingBack = prevBack;
          this.shake = 22;
          this.spawnSparks(def.x, def.y - 90, '#38bdf8', 38, false);
          this.spawnSparks(def.x, def.y - 90, '#ffffff', 20, true);
          this.spawnFloatingText(def.x, def.y - 175, `★ ${sup.move.name}! -${sup.move.damage} ★`, '#38bdf8');
          // Jobson's Menorah leaves the stage engulfed in blue flames!
          this.stageBlueFlames = true;
        }
        sup.phase = 'exec_finish';
        sup.timer = 0;
      }
      return;
    }

    if (sup.phase === 'exec_finish') {
      if ((style === 'kazan_meteor' || style === 'trespernas_meteor') && !sup.impactTriggered && sup.timer >= 0.28) {
        sup.impactTriggered = true;
        // Permanently transform the arena into the blazing meteor crater stage RIGHT on ground impact!
        this.stage = METEOR_CRATER_STAGE;
        this.stageBlueFlames = false;
        this.stageCraters = [];
        this.stageTrampleMarks = false;
        this.stageMotoTrash = false;

        const att = sup.attacker;
        const def = sup.defender;
        const impactX = att.x;
        this.groundWaves.push({
          x: impactX,
          y: this.stage.floorY + 2,
          r: 28,
          maxR: 340,
          color: '#f97316',
          life: 0.60,
          maxLife: 0.60,
        });
        this.spawnGroundSlam?.(impactX, true);
        this.audio.superClashFinish?.();
        this.audio.hitHeavy();
        this.shake = 30;

        if (!sup.appliedDamage) {
          sup.appliedDamage = true;
          const prevInv = def.invulnTimer;
          const prevBack = def._holdingBack;
          def.invulnTimer = 0;
          def._holdingBack = false;
          def.takeHit({
            name: sup.move.name,
            damage: sup.move.damage,
            fixedDamage: sup.move.damage,
            chip: 0,
            knockback: 540,
            launchY: -470,
            hitstun: 0.80,
            type: 'super',
            fxColor: '#f59e0b',
          }, att, this);
          def.invulnTimer = prevInv;
          def._holdingBack = prevBack;
          this.spawnSparks(impactX, -60, '#f59e0b', 46, false);
          this.spawnSparks(impactX, -60, '#fde047', 28, true);
          this.spawnSparks(impactX, -60, '#ffffff', 18, true);
          this.spawnFloatingText(def.x, def.y - 175, `★ ${sup.move.name}! -${sup.move.damage} ★`, '#f59e0b');
        }
      }
      if (style === 'bruxo_book') {
        const att = sup.attacker;
        const def = sup.defender;
        const bookX = att.x + att.facing * 92;
        if (sup.timer >= 0.06 && !sup.appliedDamage) {
          sup.appliedDamage = true;
          def.x = bookX;
          def.y = -112;
          def.burned = true; // Permanent cosmetic burned effect for the rest of the match!
          const prevInv = def.invulnTimer;
          const prevBack = def._holdingBack;
          def.invulnTimer = 0;
          def._holdingBack = false;
          def.takeHit({
            name: sup.move.name,
            damage: sup.move.damage,
            fixedDamage: sup.move.damage,
            chip: 0,
            knockback: 560,
            launchY: -510,
            hitstun: 0.90,
            type: 'super',
            fxColor: '#ef4444',
          }, att, this);
          def.invulnTimer = prevInv;
          def._holdingBack = prevBack;
          def.vx = att.facing * 560;
          def.vy = -510;
          this.audio.superClashFinish?.();
          this.audio.hitHeavy();
          this.shake = 30;
          this.spawnSparks(bookX, -112, '#ef4444', 44, false);
          this.spawnSparks(bookX, -112, '#a855f7', 24, true);
          this.spawnSparks(bookX, -112, '#fde047', 18, true);
          this.spawnFloatingText(bookX + att.facing * 45, -185, `★ ${sup.move.name}! -${sup.move.damage} ★`, '#f87171');
        }
        if (sup.appliedDamage) {
          if (def.y < 0 || def.vy < 0) {
            def.x = Math.max(60, Math.min(this.stageWidth - 60, def.x + def.vx * dt));
            def.vy += 1650 * dt;
            def.y += def.vy * dt;
            if (def.y >= 0) {
              def.y = 0;
              if (Math.abs(def.vy) > 190) {
                def.vy = -def.vy * 0.32;
                def.vx *= 0.62;
                this.shake = Math.max(this.shake, 10);
                this.audio.hitLight?.();
                this.spawnSparks(def.x, -8, '#f97316', 12, false);
              } else {
                def.vy = 0;
                def.vx *= 0.78;
              }
            }
            if (Math.random() < 0.65) {
              this.spawnSparks(def.x, def.y - 60, Math.random() < 0.5 ? '#ef4444' : '#334155', 2, false);
            }
          } else {
            def.vx *= Math.pow(0.05, dt);
            def.x = Math.max(60, Math.min(this.stageWidth - 60, def.x + def.vx * dt));
          }
        }
      }
      const dur = style === 'bruxo_book' ? 1.25 : style === 'dwarf_meteor' ? 0.85 : style === 'motohacker_gang' ? 1.05 : style === 'stinky_nuke' ? 1.25 : (style === 'kazan_meteor' || style === 'trespernas_meteor') ? 1.65 : style === 'ratmaster_sky_drop' ? 1.45 : style === 'longneck_stampede' ? 1.05 : style === 'kadu_dentist' ? 1.15 : style === 'autista_chess' ? 0.75 : 0.55;
      if (sup.timer >= dur) {
        const att = sup.attacker;
        att.state = 'idle';
        att.stateTimer = 0;
        att.vx = 0;
        att.vy = 0;
        att.y = 0;
        att.setAnim('idle', true);
        this.supreme = null;
        this._rpsCardRects = [];
        this._notifySuperClashState();
      }
    }
  }

  _drawSupreme(ctx) {
    const sup = this.supreme;
    if (!sup) return;
    const t = this.time;
    const W = this.width;
    const H = this.height;
    const supAtlas = this.assets.supremeAtlases && this.assets.supremeAtlases[sup.attacker.config.id];
    const rpsFx = this.assets.rpsFx;

    // 1. Giant Center Animated Portrait Cut-in
    if (sup.phase === 'cutin') {
      const prog = Math.min(1, sup.timer / 1.35);
      const easeIn = 1 - Math.pow(1 - Math.min(1, sup.timer / 0.22), 3);
      ctx.save();
      ctx.fillStyle = `rgba(6, 12, 28, ${0.82 * easeIn})`;
      ctx.fillRect(0, 0, W, H);

      // Speed rays
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 18; i++) {
        const ang = (i / 18) * Math.PI * 2 + t * 3.5;
        ctx.beginPath();
        ctx.moveTo(W / 2 + Math.cos(ang) * 90, H / 2 + Math.sin(ang) * 90);
        ctx.lineTo(W / 2 + Math.cos(ang) * 600, H / 2 + Math.sin(ang) * 600);
        ctx.stroke();
      }

      if (supAtlas && supAtlas.img && supAtlas.data && supAtlas.data.animations.portrait) {
        const anim = supAtlas.data.animations.portrait;
        const idx = Math.min(anim.frames.length - 1, Math.floor(Math.min(1, sup.timer / 1.2) * anim.frames.length));
        const f = supAtlas.data.frames[anim.frames[idx]];
        if (f) {
          const drawH = H * 0.78;
          const s = drawH / f.h;
          const dw = f.w * s;
          ctx.save();
          ctx.shadowColor = '#38bdf8';
          ctx.shadowBlur = 32;
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(supAtlas.img, f.x, f.y, f.w, f.h, W / 2 - dw / 2, H / 2 - drawH / 2 - 12, dw, drawH);
          ctx.restore();
        }
      } else {
        const pImg = this.assets.portraits && this.assets.portraits[sup.attacker.config.id];
        if (pImg && pImg.width) {
          const zoom = 1.0 + 0.14 * Math.min(1, sup.timer / 1.1);
          const drawH = H * 0.68 * zoom;
          const dw = (pImg.width / pImg.height) * drawH;
          ctx.save();
          ctx.shadowColor = sup.move.fxColor || '#f97316';
          ctx.shadowBlur = 36;
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(pImg, W / 2 - dw / 2, H / 2 - drawH / 2 - 10, dw, drawH);
          ctx.restore();
        }
      }

      // Banners
      ctx.textAlign = 'center';
      ctx.font = 'italic 900 32px "Arial Black", Impact, sans-serif';
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#090d16';
      ctx.strokeText('★ SUPREMO ★', W / 2, 54);
      ctx.fillStyle = '#38bdf8';
      ctx.fillText('★ SUPREMO ★', W / 2, 54);

      ctx.font = 'italic 900 42px "Arial Black", Impact, sans-serif';
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#090d16';
      ctx.strokeText(sup.move.name, W / 2, H - 36);
      ctx.fillStyle = '#fde047';
      ctx.fillText(sup.move.name, W / 2, H - 36);

      if (prog > 0.9) {
        ctx.fillStyle = `rgba(255,255,255,${(prog - 0.9) * 8})`;
        ctx.fillRect(0, 0, W, H);
      }
      ctx.restore();
      return;
    }

    // 2. Best-of-3 Rock-Paper-Scissors Minigame (SuperClash visual language)
    if (sup.phase === 'rps') {
      const r = sup.rps;
      const fxImg = rpsFx && rpsFx.img;
      const fxF = rpsFx && rpsFx.data && rpsFx.data.frames;

      ctx.save();
      const bgGrad = ctx.createRadialGradient(W / 2, H * 0.48, 70, W / 2, H * 0.48, W * 0.65);
      bgGrad.addColorStop(0, 'rgba(10, 22, 46, 0.36)');
      bgGrad.addColorStop(1, 'rgba(4, 6, 14, 0.86)');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Side portraits (P1 left, P2 right)
      const drawSidePortrait = (fighter, isLeft, wins, pulse) => {
        const img = this.assets.portraits[fighter.config.id];
        const pw = 176;
        const ph = 204;
        const px = isLeft ? 20 : W - 20 - pw;
        const py = 128 - pulse * 8;
        const slant = isLeft ? 12 : -12;
        const accent = fighter.config.accent || (isLeft ? '#38bdf8' : '#ef4444');
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(px + Math.max(0, slant), py);
        ctx.lineTo(px + pw + Math.min(0, slant), py);
        ctx.lineTo(px + pw - Math.max(0, slant), py + ph);
        ctx.lineTo(px - Math.min(0, slant), py + ph);
        ctx.closePath();
        ctx.save();
        ctx.clip();
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(px - 20, py, pw + 40, ph);
        if (img && img.width && img.height) {
          ctx.imageSmoothingEnabled = false;
          const ia = img.width / img.height;
          const ba = pw / ph;
          let sx = 0, sy = 0, sw = img.width, sh = img.height;
          if (ia > ba) { sw = img.height * ba; sx = (img.width - sw) / 2; }
          else { sh = img.width / ba; sy = Math.max(0, (img.height - sh) * 0.12); }
          if (!isLeft) {
            ctx.translate(px + pw, py);
            ctx.scale(-1, 1);
            ctx.drawImage(img, sx, sy, sw, sh, 0, 0, pw, ph);
          } else {
            ctx.drawImage(img, sx, sy, sw, sh, px, py, pw, ph);
          }
        }
        ctx.restore();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 4;
        ctx.stroke();

        // Nameplate
        ctx.textAlign = 'center';
        ctx.font = 'italic 900 15px "Arial Black", sans-serif';
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#090d16';
        ctx.strokeText(fighter.config.name, px + pw / 2, py + ph + 22);
        ctx.fillStyle = accent;
        ctx.fillText(fighter.config.name, px + pw / 2, py + ph + 22);

        // Star score orbs (best of 3 -> 2 orbs to win)
        for (let i = 0; i < 2; i++) {
          const ox = px + pw / 2 + (i - 0.5) * 46;
          const oy = py - 24;
          const won = i < wins;
          const oframe = fxF && (won ? fxF.orb_win_glow : fxF.orb_empty);
          if (fxImg && oframe) {
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(fxImg, oframe.x, oframe.y, oframe.w, oframe.h, ox - 20, oy - 20, 40, 40);
          } else {
            ctx.fillStyle = won ? '#facc15' : '#334155';
            ctx.beginPath();
            ctx.arc(ox, oy, 14, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      };

      drawSidePortrait(this.p1, true, r.p1Wins, r.p1Pulse);
      drawSidePortrait(this.p2, false, r.p2Wins, r.p2Pulse);

      // Top title & round indicator
      ctx.textAlign = 'center';
      ctx.font = 'italic 900 28px "Arial Black", Impact, sans-serif';
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#090d16';
      ctx.strokeText(`SUPREMO: JO-KEN-PÔ · ROUND ${r.round}`, W / 2, 48);
      ctx.fillStyle = '#fde047';
      ctx.fillText(`SUPREMO: JO-KEN-PÔ · ROUND ${r.round}`, W / 2, 48);

      ctx.font = 'bold 14px monospace';
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText('Melhor de 3 (primeiro a 2 estrelas)', W / 2, 74);

      if (r.subphase === 'choose') {
        // Countdown number (3, 2, 1)
        const countNum = Math.max(1, Math.min(3, Math.ceil(r.countdown / 0.8)));
        const cf = fxF && fxF[`count_${countNum}`];
        if (fxImg && cf) {
          const pulseS = 0.72 + 0.14 * Math.sin(t * 16);
          const dw = cf.w * pulseS;
          const dh = cf.h * pulseS;
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(fxImg, cf.x, cf.y, cf.w, cf.h, W / 2 - dw / 2, 108 - (dh - 100) / 2, dw, dh);
        }

        // 3 selectable cards
        const items = [
          { choice: 'rock', key: 'J', key2: '1', label: 'PEDRA', frameKey: 'card_rock', glowKey: 'rock_glow' },
          { choice: 'paper', key: 'K', key2: '2', label: 'PAPEL', frameKey: 'card_paper', glowKey: 'paper_glow' },
          { choice: 'scissors', key: 'L', key2: '3', label: 'TESOURA', frameKey: 'card_scissors', glowKey: 'scissors_glow' },
        ];
        const cardW = 148;
        const cardH = 140;
        const gap = 34;
        const startX = W / 2 - (cardW * 3 + gap * 2) / 2;
        const cardY = 278;
        this._rpsCardRects = [];

        items.forEach((it, idx) => {
          const cx = startX + idx * (cardW + gap);
          const selected = r.p1Choice === it.choice;
          this._rpsCardRects.push({ x: cx, y: cardY, w: cardW, h: cardH, choice: it.choice });
          ctx.save();
          if (selected) {
            ctx.shadowColor = '#facc15';
            ctx.shadowBlur = 22;
          }
          const f = fxF && fxF[it.frameKey];
          if (fxImg && f) {
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(fxImg, f.x, f.y, f.w, f.h, cx, cardY - (selected ? 8 : 0), cardW, cardH);
          } else {
            ctx.fillStyle = selected ? '#1d4ed8' : '#0f172a';
            ctx.fillRect(cx, cardY, cardW, cardH);
          }
          ctx.textAlign = 'center';
          ctx.font = 'italic 900 15px "Arial Black", sans-serif';
          ctx.lineWidth = 4;
          ctx.strokeStyle = '#090d16';
          ctx.strokeText(`[${it.key}] ${it.label}`, cx + cardW / 2, cardY + cardH + 22);
          ctx.fillStyle = selected ? '#fde047' : '#f8fafc';
          ctx.fillText(`[${it.key}] ${it.label}`, cx + cardW / 2, cardY + cardH + 22);
          ctx.restore();
        });

        ctx.textAlign = 'center';
        ctx.font = 'bold 14px monospace';
        ctx.fillStyle = '#38bdf8';
        ctx.fillText(
          r.p1Choice ? 'P1 PRONTO! Aguardando oponente...' : 'Clique numa carta ou aperte J (Pedra) · K (Papel) · L (Tesoura)',
          W / 2,
          H - 34
        );
      } else {
        // Reveal & Done: show clashing horizontal hands
        this._rpsCardRects = [];
        const h1 = fxF && fxF[`hand_${r.p1Choice}`];
        const h2 = fxF && fxF[`hand_${r.p2Choice}`];
        if (fxImg && h1) {
          ctx.save();
          ctx.translate(W / 2 - 120, 270);
          ctx.scale(-1, 1);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(fxImg, h1.x, h1.y, h1.w, h1.h, -h1.w / 2, -h1.h / 2, h1.w, h1.h);
          ctx.restore();
        }
        if (fxImg && h2) {
          ctx.save();
          ctx.translate(W / 2 + 120, 270);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(fxImg, h2.x, h2.y, h2.w, h2.h, -h2.w / 2, -h2.h / 2, h2.w, h2.h);
          ctx.restore();
        }

        const msg = r.lastWinner === 0
          ? 'EMPATE! DE NOVO!'
          : r.lastWinner === 1
            ? `${this.p1.config.name} VENCEU!`
            : `${this.p2.config.name} VENCEU!`;
        const col = r.lastWinner === 0 ? '#e2e8f0' : (r.lastWinner === 1 ? '#38bdf8' : '#ef4444');
        ctx.textAlign = 'center';
        ctx.font = 'italic 900 36px "Arial Black", Impact, sans-serif';
        ctx.lineWidth = 7;
        ctx.strokeStyle = '#090d16';
        ctx.strokeText(msg, W / 2, 412);
        ctx.fillStyle = col;
        ctx.fillText(msg, W / 2, 412);

        if (r.subphase === 'done') {
          const attWon = (sup.attacker.slot === 1 ? r.p1Wins : r.p2Wins) >= 2;
          ctx.font = 'italic 900 24px "Arial Black", sans-serif';
          ctx.strokeText(attWon ? '★ SUPREMO LIBERADO! ★' : '✖ SUPREMO ANULADO (PARRY)!', W / 2, 456);
          ctx.fillStyle = attWon ? '#fde047' : '#ef4444';
          ctx.fillText(attWon ? '★ SUPREMO LIBERADO! ★' : '✖ SUPREMO ANULADO (PARRY)!', W / 2, 456);
        }
      }
      ctx.restore();
      return;
    }

    // 3. Exec in Arena & Exec Finish
    if (sup.phase === 'exec_arena' || sup.phase === 'exec_finish') {
      if (!supAtlas || !supAtlas.img || !supAtlas.data) return;
      const style = sup.move.supremeStyle || 'jobson_menorah';
      const att = sup.attacker;
      const sc = att.config.scale || 2.35;
      let fKey = null;
      let drawX = att.x - this.camX;
      let drawY = this.stage.floorY;

      if (style === 'bruxo_book') {
        if (sup.phase === 'exec_arena') {
          const p = Math.min(1, sup.timer / 1.75);
          const idx = Math.min(11, Math.floor(p * 12));
          fKey = `portal_${idx}`;
        } else {
          const p = Math.min(1, sup.timer / 1.15);
          const idx = Math.min(11, Math.floor(p * 12));
          fKey = `close_${idx}`;
        }
      } else if (style === 'dwarf_meteor') {
        if (sup.phase === 'exec_arena') {
          // Deliberate heavy pacing: grip ground (0..1), strain pulling (2..5), hoist giant slab overhead (6..7)
          let idx = 0;
          if (sup.timer < 0.35) idx = 0;
          else if (sup.timer < 0.75) idx = 1;
          else if (sup.timer < 1.15) idx = 2;
          else if (sup.timer < 1.55) idx = 3;
          else if (sup.timer < 1.95) idx = 4;
          else if (sup.timer < 2.35) idx = 5;
          else if (sup.timer < 2.75) idx = 6;
          else idx = 7;
          fKey = `lift_${idx}`;
          if (sup.timer >= 0.45 && sup.timer < 3.05) {
            // Subtle physical trembling under the immense weight of the arena slab
            drawX += Math.sin(t * 70) * 3.5;
          }
        } else {
          fKey = 'lift_11';
        }
      } else if (style === 'motohacker_gang') {
        if (sup.phase === 'exec_arena') {
          const p = Math.min(1, sup.timer / 1.95);
          const idx = Math.min(4, Math.floor(p * 5));
          fKey = `call_${idx}`;
        } else {
          fKey = 'call_4';
        }
      } else if (style === 'stinky_nuke') {
        const targetPosX = sup.exec.targetX - att.facing * 72;
        if (sup.phase === 'exec_arena') {
          const stepP = Math.min(1, sup.timer / 0.48);
          drawX = (sup.exec.startX + (targetPosX - sup.exec.startX) * stepP) - this.camX;
          if (sup.timer < 1.35) {
            const p = Math.min(1, sup.timer / 1.35);
            const idx = Math.min(17, Math.floor(p * 18));
            fKey = `shock_${idx}`;
          } else {
            const p = Math.min(1, (sup.timer - 1.35) / 1.55);
            const idx = Math.min(5, Math.floor(p * 6));
            fKey = `cloth_${idx}`;
          }
        } else {
          drawX = targetPosX - this.camX;
          const p = Math.min(1, sup.timer / 1.25);
          const idx = 12 + Math.min(5, Math.floor(p * 6));
          fKey = `cloth_${idx}`;
        }
      } else if (style === 'kazan_meteor' || style === 'trespernas_meteor') {
        const launchPrefix = style === 'trespernas_meteor' ? 'leap' : 'grab';
        if (sup.phase === 'exec_arena') {
          const targetPosX = sup.exec.targetX - att.facing * 52;
          const stepP = Math.min(1, sup.timer / 0.65);
          drawX = (sup.exec.startX + (targetPosX - sup.exec.startX) * stepP) - this.camX;
          const p = Math.min(1, sup.timer / 2.15);
          const idx = Math.min(11, Math.floor(p * 12));
          fKey = `${launchPrefix}_${idx}`;
          if (sup.timer >= 1.25) {
            const lp = (sup.timer - 1.25) / 0.90;
            drawY -= lp * lp * 520;
          }
          // Subtle inflate pulse right before grabbing
          if (sup.timer >= 0.25 && sup.timer < 0.72) {
            const ip = (sup.timer - 0.25) / 0.47;
            drawY -= Math.sin(ip * Math.PI) * 14;
          }
        } else {
          drawX = att.x - this.camX;
          if (sup.timer < 0.28) {
            const fp = sup.timer / 0.28;
            drawY -= (1 - fp * fp) * 290;
          }
          const p = Math.min(1, sup.timer / 1.65);
          const idx = Math.min(11, Math.floor(p * 12));
          fKey = `slam_${idx}`;
        }
      } else if (style === 'kadu_dentist') {
        const targetPosX = sup.exec.targetX - att.facing * 68;
        if (sup.phase === 'exec_arena') {
          const stepP = Math.min(1, sup.timer / 0.45);
          drawX = (sup.exec.startX + (targetPosX - sup.exec.startX) * stepP) - this.camX;
          if (sup.timer < 1.30) {
            const p = Math.min(1, sup.timer / 1.30);
            const idx = Math.min(11, Math.floor(p * 12));
            fKey = `summon_${idx}`;
          } else {
            const p = Math.min(1, (sup.timer - 1.30) / 1.40);
            const idx = Math.min(11, Math.floor(p * 12));
            fKey = `extract_${idx}`;
          }
        } else {
          drawX = targetPosX - this.camX;
          const p = Math.min(1, sup.timer / 1.15);
          const idx = 6 + Math.min(5, Math.floor(p * 6));
          fKey = `explode_${idx}`;
        }
      } else if (style === 'autista_chess') {
        if (sup.phase === 'exec_arena') {
          const p = Math.min(1, sup.timer / 1.45);
          const idx = Math.min(7, Math.floor(p * 8));
          fKey = `throw_${idx}`;
        } else {
          const p = Math.min(1, sup.timer / 0.75);
          const idx = 8 + Math.min(3, Math.floor(p * 4));
          fKey = `throw_${idx}`;
        }
      } else if (style === 'longneck_stampede') {
        if (sup.phase === 'exec_arena') {
          if (sup.timer < 1.20) {
            const p = Math.min(1, sup.timer / 1.20);
            const idx = Math.min(11, Math.floor(p * 12));
            fKey = `neck_${idx}`;
          } else {
            const p = Math.min(1, (sup.timer - 1.20) / 0.95);
            const idx = Math.min(5, Math.floor(p * 6));
            fKey = `whistle_${idx}`;
          }
        } else {
          const p = Math.min(1, sup.timer / 1.05);
          const idx = Math.min(5, Math.floor(p * 6));
          fKey = `pose_${idx}`;
        }
      } else if (style === 'ratmaster_sky_drop') {
        if (sup.phase === 'exec_arena') {
          const p = Math.min(1, sup.timer / 1.85);
          const idx = Math.min(17, Math.floor(p * 18));
          fKey = `combo_${idx}`;
          if (idx >= 2 && idx <= 5) {
            const rp = (idx - 2) / 3;
            drawX = (sup.exec.startX + (sup.exec.targetX - att.facing * 52 - sup.exec.startX) * rp) - this.camX;
          } else if (idx > 5) {
            drawX = (sup.exec.targetX - att.facing * 52) - this.camX;
          }
        } else {
          const p = Math.min(1, sup.timer / 1.45);
          const idx = Math.min(7, Math.floor(p * 8));
          fKey = `land_${idx}`;
        }
      } else if (sup.phase === 'exec_arena') {
        if (sup.timer < 0.95) {
          const p = sup.timer / 0.95;
          const idx = Math.min(11, Math.floor(p * 12));
          fKey = `dunk_${idx}`;
          if (idx >= 6) {
            const jp = (idx - 6) / 5;
            drawY -= Math.sin(jp * Math.PI) * 145;
            drawX = (sup.exec.startX + (sup.exec.targetX - att.facing * 45 - sup.exec.startX) * jp) - this.camX;
          }
        } else {
          const p = Math.min(1, (sup.timer - 0.95) / 0.80);
          const idx = Math.min(5, Math.floor(p * 6));
          fKey = `slam_${idx}`;
        }
      } else {
        const p = Math.min(1, sup.timer / 0.55);
        const idx = 6 + Math.min(5, Math.floor(p * 6));
        fKey = `slam_${idx}`;
      }

      const f = supAtlas.data.frames[fKey];
      if (f) {
        ctx.save();
        if (sup.phase === 'exec_arena') {
          ctx.fillStyle = 'rgba(4, 10, 26, 0.35)';
          ctx.fillRect(0, 0, W, H);
        }
        ctx.translate(drawX, drawY);
        ctx.scale(att.facing, 1);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(
          supAtlas.img,
          f.x, f.y, f.w, f.h,
          -(f.ax ?? f.w / 2) * sc,
          -(f.ay ?? f.h) * sc,
          f.w * sc,
          f.h * sc
        );
        ctx.restore();
      }

      // Draw GIANT earth/grass slab ripped overhead by Anão Bombado (user-provided slab sprites!)
      if (style === 'dwarf_meteor' && sup.phase === 'exec_arena' && sup.timer >= 0.48) {
        const lp = Math.min(1, (sup.timer - 0.48) / 1.25);
        const sKey = lp < 0.45 ? 'slab_0' : 'slab_1';
        const sf = supAtlas && supAtlas.data && supAtlas.data.frames[sKey];
        if (sf) {
          const bx = drawX + Math.sin(t * 36) * (lp < 0.85 ? 4 : 2);
          const by = this.stage.floorY - 62 - lp * 190;
          const slabSc = 1.35 + lp * 0.45;
          ctx.save();
          ctx.translate(bx, by);
          ctx.rotate(Math.sin(t * 10) * 0.04);
          ctx.drawImage(
            supAtlas.img,
            sf.x, sf.y, sf.w, sf.h,
            -(sf.ax ?? sf.w / 2) * slabSc,
            -(sf.ay ?? sf.h / 2) * slabSc,
            sf.w * slabSc,
            sf.h * slabSc
          );
          ctx.restore();
        }
      }

      // Draw defender getting electrocuted then whipped by Pano de Pia's stinky cloth
      if (style === 'stinky_nuke' && sup.phase === 'exec_arena') {
        const def = sup.defender;
        const defSp = this.assets.sprites[def.config.id];
        if (defSp && defSp.img && defSp.data) {
          const hitAnim = defSp.data.animations.hit || defSp.data.animations.idle;
          const df = defSp.data.frames[hitAnim.frames[0]];
          if (df) {
            const sinceHit = sup.lastHitAt !== undefined ? Math.max(0, sup.timer - sup.lastHitAt) : 99;
            const inShock = sup.timer >= 0.72 && sup.timer < 1.35;
            const flash = sinceHit < 0.13 || (inShock && Math.floor(t * 24) % 2 === 0);
            const shX = inShock ? Math.sin(t * 85) * 11 : (sinceHit < 0.22 ? Math.sin(t * 68) * 9 : 0);
            const shY = inShock ? Math.cos(t * 72) * 5 : 0;
            const recoil = (!inShock && sinceHit < 0.24) ? Math.sin((1 - sinceHit / 0.24) * Math.PI * 0.5) * 26 : 0;
            const dsc = def.config.scale || 2.25;
            const ddx = (def.x + att.facing * recoil + shX) - this.camX;
            const ddy = this.stage.floorY + shY;
            ctx.save();
            ctx.translate(ddx, ddy - 72);
            ctx.scale(-att.facing, 1);
            ctx.rotate(inShock ? Math.sin(t * 36) * 0.18 : (sinceHit < 0.24 ? -0.34 : -0.08));
            if (flash) {
              ctx.shadowColor = sup.lastHitElec ? '#38bdf8' : '#a3e635';
              ctx.shadowBlur = 26;
              ctx.filter = inShock ? 'brightness(2.3) hue-rotate(150deg)' : 'brightness(2.0)';
            }
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(defSp.img, df.x, df.y, df.w, df.h, -(df.ax ?? df.w / 2) * dsc, -(df.ay ?? df.h) * dsc + 72, df.w * dsc, df.h * dsc);
            ctx.restore();
            // Electric burst VFX during jumper-cable shock
            if (inShock && supAtlas && supAtlas.img && supAtlas.data) {
              const eIdx = Math.floor(t * 14) % 6;
              const ef = supAtlas.data.frames[`vfx_elec_${eIdx}`];
              if (ef) {
                ctx.save();
                ctx.globalCompositeOperation = 'screen';
                ctx.translate(ddx, ddy - 82);
                ctx.drawImage(supAtlas.img, ef.x, ef.y, ef.w, ef.h, -ef.w * 1.15, -ef.h * 1.15, ef.w * 2.3, ef.h * 2.3);
                ctx.restore();
              }
            }
          }
        }
      }

      // Draw grabbed defender lifted skyward with Kazan
      if ((style === 'kazan_meteor' || style === 'trespernas_meteor') && sup.phase === 'exec_arena') {
        const def = sup.defender;
        const defSp = this.assets.sprites[def.config.id];
        if (defSp && defSp.img && defSp.data) {
          const hitAnim = defSp.data.animations.hit || defSp.data.animations.idle;
          const df = defSp.data.frames[hitAnim.frames[0]];
          if (df) {
            const sinceGrab = sup.timer >= 0.72 ? sup.timer - 0.72 : -1;
            const dsc = def.config.scale || 2.25;
            const liftY = sup.timer >= 1.25 ? Math.pow((sup.timer - 1.25) / 0.90, 2) * 520 : (sinceGrab >= 0 ? Math.min(48, sinceGrab * 110) : 0);
            const ddx = (sinceGrab >= 0 ? drawX + att.facing * 26 : def.x - this.camX) + (sinceGrab >= 0 ? Math.sin(t * 64) * 5 : 0);
            const ddy = this.stage.floorY - liftY;
            ctx.save();
            ctx.translate(ddx, ddy - 64);
            ctx.scale(-att.facing, 1);
            ctx.rotate(sinceGrab >= 0 ? -0.55 + Math.sin(t * 28) * 0.25 : 0);
            if (sinceGrab >= 0 && sinceGrab < 0.14) {
              ctx.shadowColor = '#fde047';
              ctx.shadowBlur = 22;
              ctx.filter = 'brightness(2.1)';
            }
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(defSp.img, df.x, df.y, df.w, df.h, -(df.ax ?? df.w / 2) * dsc, -(df.ay ?? df.h) * dsc + 64, df.w * dsc, df.h * dsc);
            ctx.restore();
          }
        }
      }

      // Draw animated suffering defender during Danilo's ground combo
      if (style === 'ratmaster_sky_drop' && sup.phase === 'exec_arena') {
        const def = sup.defender;
        const defSp = this.assets.sprites[def.config.id];
        if (defSp && defSp.img && defSp.data) {
          const hitAnim = defSp.data.animations.hit || defSp.data.animations.idle;
          const df = defSp.data.frames[hitAnim.frames[0]];
          if (df) {
            const sinceHit = sup.lastHitAt !== undefined ? Math.max(0, sup.timer - sup.lastHitAt) : 99;
            const flash = sinceHit < 0.11;
            const recoil = sinceHit < 0.22 ? Math.sin((1 - sinceHit / 0.22) * Math.PI * 0.5) * (sup.lastHitHeavy ? 28 : 16) : 0;
            const shakeX = sinceHit < 0.22 ? Math.sin(t * 72) * 9 : 0;
            const shakeY = sinceHit < 0.22 ? Math.cos(t * 64) * 5 : 0;
            const launchLift = sup.timer >= 1.48 ? Math.pow(Math.min(1, (sup.timer - 1.48) / 0.37), 2) * 640 : 0;
            const dsc = def.config.scale || 2.25;
            const ddx = (def.x + att.facing * recoil + shakeX) - this.camX;
            const ddy = this.stage.floorY - launchLift + shakeY - (sup.timer >= 1.48 ? 20 : 0);
            ctx.save();
            ctx.translate(ddx, ddy);
            ctx.scale(-att.facing, 1);
            ctx.rotate(sup.timer >= 1.48 ? -(sup.timer - 1.48) * 9.5 : (sinceHit < 0.24 ? -0.32 * (1 - sinceHit / 0.24) : -0.10));
            if (flash) {
              ctx.shadowColor = sup.lastHitHeavy ? '#fef08a' : '#ffffff';
              ctx.shadowBlur = 24;
              ctx.filter = 'brightness(2.2) contrast(1.25)';
            }
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(defSp.img, df.x, df.y, df.w, df.h, -(df.ax ?? df.w / 2) * dsc, -(df.ay ?? df.h) * dsc, df.w * dsc, df.h * dsc);
            ctx.restore();
            // Expanding impact ring on each combo hit
            if (sinceHit < 0.20) {
              const rp = sinceHit / 0.20;
              ctx.save();
              ctx.strokeStyle = `rgba(125, 211, 252, ${1 - rp})`;
              ctx.lineWidth = 4;
              ctx.beginPath();
              ctx.arc(ddx, ddy - 80, 18 + rp * 64, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
          }
        }
      }

      // Draw spinning golden dizzy stars over stunned defender after Secão's neck whip
      if (style === 'longneck_stampede' && sup.phase === 'exec_arena' && sup.timer >= 0.55) {
        const def = sup.defender;
        const dx = def.x - this.camX;
        const dy = this.stage.floorY + def.y - 168;
        ctx.save();
        for (let i = 0; i < 4; i++) {
          const ang = t * 8 + (i / 4) * Math.PI * 2;
          const sx = dx + Math.cos(ang) * 26;
          const sy = dy + Math.sin(ang) * 8;
          ctx.fillStyle = i % 2 === 0 ? '#fde047' : '#fef9c3';
          ctx.beginPath();
          ctx.arc(sx, sy, 5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      // Draw Bruxo's grimoire vortex sucking & shrinking the opponent into the book!
      if (style === 'bruxo_book' && sup.phase === 'exec_arena') {
        const def = sup.defender;
        const portalX = (sup.exec.portalX ?? (att.x + att.facing * 92)) - this.camX;
        const portalY = this.stage.floorY - 108;
        const suckP = sup.exec.suckP || 0;

        // Swirling arcane suction vortex at the grimoire
        if (sup.timer >= 0.40) {
          const vp = Math.min(1, (sup.timer - 0.40) / 0.35);
          ctx.save();
          ctx.translate(portalX, portalY);
          for (let r = 0; r < 3; r++) {
            const rad = (22 + r * 18) * vp * (1 - suckP * 0.25);
            ctx.strokeStyle = r === 0 ? 'rgba(216, 180, 254, 0.9)' : 'rgba(168, 85, 247, 0.55)';
            ctx.lineWidth = 3 - r * 0.6;
            ctx.beginPath();
            ctx.arc(0, 0, Math.max(4, rad), t * (5 + r * 3), t * (5 + r * 3) + Math.PI * 1.35);
            ctx.stroke();
          }
          ctx.restore();
        }

        // Draw defender spiraling & shrinking into the book until completely swallowed!
        if (suckP < 0.97) {
          const defSp = this.assets.sprites[def.config.id];
          if (defSp && defSp.img && defSp.data) {
            const hitAnim = defSp.data.animations.hit || defSp.data.animations.idle;
            const df = defSp.data.frames[hitAnim.frames[0]];
            if (df) {
              const ease = suckP * suckP;
              const startScreenX = (sup.exec.targetX ?? def.x) - this.camX;
              const ddx = startScreenX + (portalX - startScreenX) * ease;
              const ddy = this.stage.floorY + (portalY - this.stage.floorY) * ease;
              const shrink = Math.max(0.03, 1 - ease * 0.96);
              const dsc = (def.config.scale || 2.2) * shrink;
              ctx.save();
              ctx.globalAlpha = Math.max(0, 1 - Math.pow(suckP, 3));
              ctx.translate(ddx, ddy - 72 * shrink);
              ctx.rotate(ease * Math.PI * 4.5 * att.facing);
              ctx.scale(-att.facing, 1);
              if (suckP > 0.15) {
                ctx.shadowColor = '#a855f7';
                ctx.shadowBlur = 20;
                ctx.filter = `brightness(${1 + suckP * 0.9}) hue-rotate(${Math.floor(suckP * 60)}deg)`;
              }
              ctx.imageSmoothingEnabled = false;
              ctx.drawImage(defSp.img, df.x, df.y, df.w, df.h, -(df.ax ?? df.w / 2) * dsc, -(df.ay ?? df.h) * dsc + 72 * shrink, df.w * dsc, df.h * dsc);
              ctx.restore();
            }
          }
        }
      }
      // Draw cracked earth fissure & giant slab visibly tearing out of the floor and rising overhead!
      if (style === 'dwarf_meteor' && sup.phase === 'exec_arena' && sup.timer >= 0.35 && supAtlas && supAtlas.img && supAtlas.data) {
        const grabScreenX = (att.x + att.facing * 18) - this.camX;
        const floorY = this.stage.floorY;
        const crackP = Math.min(1, (sup.timer - 0.35) / 1.50);
        // Dark cracked ground fissure under his hands
        ctx.save();
        ctx.fillStyle = `rgba(28, 25, 23, ${0.45 + crackP * 0.45})`;
        ctx.beginPath();
        ctx.ellipse(grabScreenX, floorY + 2, 42 + crackP * 74, 8 + crackP * 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(245, 158, 11, ${0.5 + crackP * 0.45})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(grabScreenX - 45 - crackP * 55, floorY + 4);
        ctx.lineTo(grabScreenX - 18, floorY - 3);
        ctx.lineTo(grabScreenX + 16, floorY + 5);
        ctx.lineTo(grabScreenX + 48 + crackP * 55, floorY + 1);
        ctx.stroke();
        ctx.restore();

        // Giant slab ripping out of the ground (0.75s..2.35s) and held trembling overhead (2.35s..3.15s)
        if (sup.timer >= 0.70) {
          const riseP = Math.min(1, (sup.timer - 0.70) / 1.70);
          const ease = riseP * riseP * (3 - 2 * riseP);
          const sKey = riseP < 0.52 ? 'slab_0' : 'slab_1';
          const sf = supAtlas.data.frames[sKey];
          if (sf) {
            const slabSc = 0.85 + ease * 0.85;
            const trembleX = Math.sin(t * 78) * (4 + (1 - ease) * 3);
            const trembleY = Math.cos(t * 64) * 2.5;
            const sx = (att.x + att.facing * (28 * (1 - ease))) - this.camX + trembleX;
            const sy = floorY - 20 - ease * 195 + trembleY;
            ctx.save();
            ctx.translate(sx, sy);
            ctx.rotate(Math.sin(t * 42) * 0.045);
            ctx.drawImage(
              supAtlas.img,
              sf.x, sf.y, sf.w, sf.h,
              -(sf.ax ?? sf.w / 2) * slabSc,
              -(sf.ay ?? sf.h / 2) * slabSc,
              sf.w * slabSc,
              sf.h * slabSc
            );
            ctx.restore();
          }
        }
      }
      return;
    }

    // 4. Sky Arena Cutscene (Jobson Menorah OR Danilo Aerial Combo & Meteor Dive) OR Secão Full-Map Stampede
    if (sup.phase === 'exec_sky') {
      const style = sup.move.supremeStyle || 'jobson_menorah';
      if (style === 'bruxo_book') {
        // Keep the current battle arena visible (do NOT swap map!) with a dark arcane vignette
        // Defender is completely HIDDEN inside the chained exploding grimoire!
        const pulse = 0.24 + 0.14 * Math.sin(this.time * 18);
        ctx.save();
        const vg = ctx.createRadialGradient(640, 360, 120, 640, 360, 760);
        vg.addColorStop(0, `rgba(124, 58, 237, ${pulse * 0.45})`);
        vg.addColorStop(1, `rgba(15, 10, 30, ${0.58 + pulse * 0.25})`);
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, 1280, 720);
        ctx.restore();

        const att = sup.attacker;
        const p = Math.min(1, sup.timer / 1.85);
        const attScale = att.config.scale || 2.05;
        const sinceHit = sup.lastBookHitAt !== undefined ? Math.max(0, sup.timer - sup.lastBookHitAt) : 99;
        const bookShakeX = sinceHit < 0.16 ? Math.sin(this.time * 95) * 8 : 0;
        const bookShakeY = sinceHit < 0.16 ? Math.cos(this.time * 85) * 5 : 0;

        if (supAtlas && supAtlas.img && supAtlas.data) {
          const idx = Math.min(11, Math.floor(p * 12));
          const fr = supAtlas.data.frames[`book_burst_${idx}`];
          if (fr) {
            ctx.save();
            ctx.translate(att.x - this.camX + bookShakeX, this.stage.floorY + bookShakeY);
            ctx.scale(att.facing * attScale, attScale);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(supAtlas.img, fr.x, fr.y, fr.w, fr.h, -fr.ax, -fr.ay, fr.w, fr.h);
            ctx.restore();
          }
        }

        // Expanding arcane impact ring from inside the grimoire on each internal hit
        if (sinceHit < 0.24) {
          const rp = sinceHit / 0.24;
          const bx = att.x + att.facing * 92 - this.camX;
          const by = this.stage.floorY - 110;
          ctx.save();
          ctx.strokeStyle = `rgba(239, 68, 68, ${1 - rp})`;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(bx, by, 20 + rp * 85, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = `rgba(192, 132, 252, ${(1 - rp) * 0.85})`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(bx, by, 10 + rp * 60, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        return;
      }
      if (style === 'dwarf_meteor') {
        const att = sup.attacker;
        const def = sup.defender;
        const sc = att.config.scale || 2.0;
        // Keep Anão Bombado at his EXACT far arena position from exec_arena (ZERO teleporting!)
        const defScreenX = def.x - this.camX;
        const attScreenX = att.x - this.camX;
        const throwDir = att.facing || (defScreenX > attScreenX ? 1 : -1);

        // Draw Anão Bombado hurling the giant slab from afar
        if (supAtlas && supAtlas.img && supAtlas.data) {
          const p = Math.min(1, sup.timer / 1.60);
          const idx = 8 + Math.min(3, Math.floor(p * 4));
          const f = supAtlas.data.frames[`lift_${idx}`];
          if (f) {
            ctx.save();
            ctx.translate(attScreenX, this.stage.floorY);
            ctx.scale(throwDir, 1);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(supAtlas.img, f.x, f.y, f.w, f.h, -(f.ax ?? f.w / 2) * sc, -(f.ay ?? f.h) * sc, f.w * sc, f.h * sc);
            ctx.restore();
          }

          // MASSIVE earth/grass slab flying across the arena (slab_2/slab_3 -> slab_4 shattering!)
          if (sup.timer < 0.95) {
            const fp = Math.min(1, sup.timer / 0.95);
            const sx = attScreenX + throwDir * 24;
            const sy = this.stage.floorY - 215;
            const tx = defScreenX;
            const ty = this.stage.floorY - 78;
            const bx = sx + (tx - sx) * fp;
            const by = sy + (ty - sy) * fp - Math.sin(fp * Math.PI) * 105;
            const sKey = Math.floor(sup.timer * 14) % 2 === 0 ? 'slab_2' : 'slab_3';
            const sf = supAtlas.data.frames[sKey];
            if (sf) {
              const slabSc = 1.70 + fp * 0.35;
              ctx.save();
              ctx.translate(bx, by);
              ctx.rotate(t * 4.6 * throwDir);
              ctx.drawImage(
                supAtlas.img,
                sf.x, sf.y, sf.w, sf.h,
                -(sf.ax ?? sf.w / 2) * slabSc,
                -(sf.ay ?? sf.h / 2) * slabSc,
                sf.w * slabSc,
                sf.h * slabSc
              );
              ctx.restore();
            }
          } else {
            // Shattering slab_4 on impact + flash into crater stage!
            const ip = Math.min(1, (sup.timer - 0.95) / 0.65);
            const sf = supAtlas.data.frames['slab_4'];
            if (sf) {
              const slabSc = 1.95 + ip * 0.45;
              ctx.save();
              ctx.globalAlpha = Math.max(0, 1 - ip * 0.75);
              ctx.translate(defScreenX, this.stage.floorY - 105);
              ctx.drawImage(
                supAtlas.img,
                sf.x, sf.y, sf.w, sf.h,
                -(sf.ax ?? sf.w / 2) * slabSc,
                -(sf.ay ?? sf.h / 2) * slabSc,
                sf.w * slabSc,
                sf.h * slabSc
              );
              ctx.restore();
            }
            ctx.save();
            ctx.fillStyle = `rgba(255, 237, 213, ${Math.max(0, (1 - ip) * 0.72)})`;
            ctx.fillRect(0, 0, W, H);
            ctx.restore();
          }
        }
        return;
      }

      if (style === 'motohacker_gang') {
        const att = sup.attacker;
        const def = sup.defender;
        const sc = att.config.scale || 2.25;
        const dir = att.facing;
        ctx.save();
        // Dusty street haze along the bottom
        const haze = ctx.createLinearGradient(0, H - 220, 0, H);
        haze.addColorStop(0, 'rgba(249, 115, 22, 0)');
        haze.addColorStop(0.55, 'rgba(180, 140, 100, 0.24)');
        haze.addColorStop(1, 'rgba(60, 50, 42, 0.50)');
        ctx.fillStyle = haze;
        ctx.fillRect(0, H - 220, W, 220);

        if (supAtlas && supAtlas.img && supAtlas.data) {
          // Motohacker waving/cheering behind the gang
          const cf = supAtlas.data.frames.call_4;
          if (cf) {
            ctx.save();
            ctx.translate(att.x - this.camX, this.stage.floorY);
            ctx.scale(dir, 1);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(supAtlas.img, cf.x, cf.y, cf.w, cf.h, -(cf.ax ?? cf.w / 2) * sc, -(cf.ay ?? cf.h) * sc, cf.w * sc, cf.h * sc);
            ctx.restore();
          }

          // Suffering defender getting violently run over & bounced repeatedly
          const defSp = this.assets.sprites[def.config.id];
          if (defSp && defSp.img && defSp.data) {
            const hitAnim = defSp.data.animations.hit || defSp.data.animations.idle;
            const df = defSp.data.frames[hitAnim.frames[0]];
            if (df) {
              const sinceHit = sup.lastHitAt !== undefined ? Math.max(0, sup.timer - sup.lastHitAt) : 99;
              const flash = sinceHit < 0.14;
              const bounce = sinceHit < 0.30 ? Math.sin((sinceHit / 0.30) * Math.PI) * 66 : Math.abs(Math.sin(t * 14)) * 22;
              const shX = Math.sin(t * 72) * (sinceHit < 0.25 ? 16 : 7);
              const dsc = def.config.scale || 2.25;
              const dx = def.x - this.camX + shX;
              const dy = this.stage.floorY - bounce;
              ctx.save();
              ctx.translate(dx, dy - 72);
              ctx.scale(-dir, 1);
              ctx.rotate(Math.sin(t * 26) * 0.48 + (sinceHit < 0.26 ? -0.52 : 0));
              if (flash) {
                ctx.shadowColor = '#fde047';
                ctx.shadowBlur = 28;
                ctx.filter = 'brightness(2.3) saturate(1.4)';
              }
              ctx.imageSmoothingEnabled = false;
              ctx.drawImage(defSp.img, df.x, df.y, df.w, df.h, -(df.ax ?? df.w / 2) * dsc, -(df.ay ?? df.h) * dsc + 72, df.w * dsc, df.h * dsc);
              ctx.restore();
            }
          }

          // Back panoramic wave of motoboys zooming across the entire map!
          const wf = supAtlas.data.frames[Math.floor(t * 6) % 2 === 0 ? 'wave_0' : 'wave_1'];
          if (wf) {
            const wScale = 1.15;
            const dw = wf.w * wScale;
            const dh = wf.h * wScale;
            const travel = ((sup.timer * 760) % (W + dw + 260));
            const wx = dir === 1 ? (-dw + travel) : (W + dw - travel);
            ctx.save();
            ctx.translate(wx, this.stage.floorY + 8);
            ctx.scale(dir, 1);
            ctx.drawImage(supAtlas.img, wf.x, wf.y, wf.w, wf.h, -dw / 2, -dh, dw, dh);
            ctx.restore();
          }

          // Staggered foreground biker squads popping wheelies & honking!
          const lanes = [
            { yOff: 12, scale: 1.45, speed: 920, offset: -120 },
            { yOff: 28, scale: 1.65, speed: 1080, offset: -540 },
          ];
          for (let li = 0; li < lanes.length; li++) {
            const lane = lanes[li];
            const gIdx = Math.floor(t * 10 + li * 2) % 7;
            const gf = supAtlas.data.frames[`gang_${gIdx}`];
            if (!gf) continue;
            for (let copy = 0; copy < 2; copy++) {
              const travel = sup.timer * lane.speed + lane.offset - copy * 480;
              const hx = dir === 1 ? (-320 + travel) : (W + 320 - travel);
              if (hx < -420 || hx > W + 420) continue;
              const dw = gf.w * lane.scale;
              const dh = gf.h * lane.scale;
              ctx.save();
              ctx.translate(hx, this.stage.floorY + lane.yOff);
              ctx.scale(dir, 1);
              ctx.drawImage(supAtlas.img, gf.x, gf.y, gf.w, gf.h, -dw / 2, -dh, dw, dh);
              ctx.restore();
            }
          }

          // Soft exhaust & street dust clouds along the floor
          for (let i = 0; i < 16; i++) {
            const cx = ((i * 88 + (dir * t * 440)) % (W + 220) + (W + 220)) % (W + 220) - 110;
            const cy = this.stage.floorY - 6 - (i % 3) * 20 + Math.sin(t * 12 + i) * 8;
            const cr = 44 + (i % 4) * 14;
            const dg = ctx.createRadialGradient(cx, cy, 4, cx, cy, cr);
            dg.addColorStop(0, 'rgba(200, 190, 175, 0.28)');
            dg.addColorStop(0.55, 'rgba(150, 140, 130, 0.14)');
            dg.addColorStop(1, 'rgba(120, 110, 100, 0)');
            ctx.fillStyle = dg;
            ctx.beginPath();
            ctx.arc(cx, cy, cr, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
        return;
      }

      if (style === 'stinky_nuke') {
        const att = sup.attacker;
        const def = sup.defender;
        const sc = att.config.scale || 2.35;
        // Brief toxic green atomic flash at detonation peak
        if (sup.timer >= 0.42 && sup.timer <= 0.90) {
          const fp = (sup.timer - 0.42) / 0.48;
          ctx.save();
          ctx.fillStyle = `rgba(163, 230, 53, ${(1 - fp) * 0.52})`;
          ctx.fillRect(0, 0, W, H);
          ctx.restore();
        }
        // Draw Pano de Pia performing the slam -> mushroom cloud explosion
        if (supAtlas && supAtlas.img && supAtlas.data) {
          const p = Math.min(1, sup.timer / 1.65);
          const idx = 6 + Math.min(5, Math.floor(p * 6));
          const f = supAtlas.data.frames[`cloth_${idx}`];
          if (f) {
            const drawX = (sup.exec.targetX - att.facing * 72) - this.camX;
            const drawY = this.stage.floorY;
            ctx.save();
            ctx.translate(drawX, drawY);
            ctx.scale(att.facing, 1);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(supAtlas.img, f.x, f.y, f.w, f.h, -(f.ax ?? f.w / 2) * sc, -(f.ay ?? f.h) * sc, f.w * sc, f.h * sc);
            ctx.restore();
          }
          // Towering green atomic stink cloud + flies swarm over defender after slam
          if (sup.timer >= 0.40) {
            const np = Math.min(1, (sup.timer - 0.40) / 1.25);
            const sIdx = Math.min(5, Math.floor(np * 6));
            const sf = supAtlas.data.frames[`vfx_stink_${sIdx}`];
            const exX = def.x - this.camX;
            const exY = this.stage.floorY - 120 - np * 45;
            if (sf) {
              const sScale = 2.1 + np * 1.4;
              ctx.save();
              ctx.globalAlpha = Math.min(1, (1 - np) * 1.6 + 0.2);
              ctx.shadowColor = '#84cc16';
              ctx.shadowBlur = 32;
              ctx.drawImage(supAtlas.img, sf.x, sf.y, sf.w, sf.h, exX - (sf.w * sScale) / 2, exY - (sf.h * sScale) / 2, sf.w * sScale, sf.h * sScale);
              ctx.restore();
            }
            const fIdx = Math.floor(t * 12) % 6;
            const ff = supAtlas.data.frames[`vfx_flies_${fIdx}`];
            if (ff) {
              const fScale = 1.9 + np * 0.9;
              ctx.save();
              ctx.globalAlpha = Math.min(1, np * 2.5);
              ctx.drawImage(supAtlas.img, ff.x, ff.y, ff.w, ff.h, exX - (ff.w * fScale) / 2, exY - (ff.h * fScale) / 2, ff.w * fScale, ff.h * fScale);
              ctx.restore();
            }
          }
        }
        return;
      }
      if (style === 'kadu_dentist') {
        const att = sup.attacker;
        const sc = att.config.scale || 2.25;
        // Brief crimson explosion flash overlay around the detonation peak
        if (sup.timer >= 0.12 && sup.timer <= 0.44) {
          const fp = (sup.timer - 0.12) / 0.32;
          ctx.save();
          ctx.fillStyle = `rgba(239, 68, 68, ${(1 - fp) * 0.48})`;
          ctx.fillRect(0, 0, W, H);
          ctx.restore();
        }
        if (supAtlas && supAtlas.img && supAtlas.data) {
          const p = Math.min(1, sup.timer / 1.15);
          const idx = Math.min(5, Math.floor(p * 6));
          const f = supAtlas.data.frames[`explode_${idx}`];
          if (f) {
            const drawX = (sup.exec.targetX - att.facing * 68) - this.camX;
            const drawY = this.stage.floorY;
            ctx.save();
            ctx.translate(drawX, drawY);
            ctx.scale(att.facing, 1);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(
              supAtlas.img,
              f.x, f.y, f.w, f.h,
              -(f.ax ?? f.w / 2) * sc,
              -(f.ay ?? f.h) * sc,
              f.w * sc,
              f.h * sc
            );
            ctx.restore();
          }
        }
        return;
      }
      if (style === 'autista_chess') {
        const seq = this.assets.chessSeq || [];
        ctx.save();
        if (seq.length > 0) {
          const p = Math.min(0.9999, sup.timer / 3.10);
          const pos = p * (seq.length - 1);
          const i0 = Math.floor(pos);
          const i1 = Math.min(seq.length - 1, i0 + 1);
          const frac = pos - i0;
          const zoom = 1.0 + 0.045 * Math.sin(p * Math.PI);
          const drawChessBg = (img, alpha) => {
            if (!img || !img.width) return;
            const dw = W * zoom;
            const dh = H * zoom;
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
            ctx.restore();
          };
          drawChessBg(seq[i0], 1);
          if (i1 !== i0 && frac > 0.02) {
            drawChessBg(seq[i1], frac);
          }
        } else {
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(0, 0, W, H);
        }

        // Battered defender shaking/spinning in the center of the chessboard!
        const def = sup.defender;
        const defSp = this.assets.sprites[def.config.id];
        if (defSp && defSp.img && defSp.data) {
          const hitAnim = defSp.data.animations.hit || defSp.data.animations.idle;
          const df = defSp.data.frames[hitAnim.frames[0]];
          if (df) {
            const dsc = (def.config.scale || 2.25) * 1.18;
            const sx = Math.sin(t * 46) * (sup.timer >= 2.2 ? 18 : 10);
            const sy = Math.cos(t * 38) * 10 - (sup.timer >= 2.4 ? 22 : 0);
            ctx.save();
            ctx.translate(W / 2 + sx, H * 0.56 + sy);
            ctx.rotate(Math.sin(t * 16) * 0.25);
            ctx.shadowColor = sup.timer >= 2.4 ? '#fde047' : '#38bdf8';
            ctx.shadowBlur = 24;
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(defSp.img, df.x, df.y, df.w, df.h, (-df.w * dsc) / 2, (-df.h * dsc) / 2, df.w * dsc, df.h * dsc);
            ctx.restore();
          }
        }

        // Concentric golden/cyan shockwave rings on impact
        const ringR = 60 + ((t * 420) % 340);
        ctx.strokeStyle = `rgba(250, 204, 21, ${Math.max(0, 1 - ringR / 400) * 0.65})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(W / 2, H * 0.56, ringR, 0, Math.PI * 2);
        ctx.stroke();

        // Climax XEQUE-MATE! flash
        if (sup.timer >= 2.45) {
          ctx.textAlign = 'center';
          ctx.font = 'italic 900 46px "Arial Black", Impact, sans-serif';
          ctx.lineWidth = 8;
          ctx.strokeStyle = '#090d16';
          ctx.strokeText('★ XEQUE-MATE! ★', W / 2, 92);
          ctx.fillStyle = '#fde047';
          ctx.fillText('★ XEQUE-MATE! ★', W / 2, 92);
        }
        if (sup.timer > 2.82) {
          ctx.fillStyle = `rgba(254, 249, 195, ${((sup.timer - 2.82) / 0.28) * 0.92})`;
          ctx.fillRect(0, 0, W, H);
        }
        ctx.restore();
        return;
      }

      if (style === 'longneck_stampede') {
        const att = sup.attacker;
        const def = sup.defender;
        const sc = att.config.scale || 2.25;
        ctx.save();
        // Dusty golden-brown stampede haze across the floor
        const haze = ctx.createLinearGradient(0, H - 220, 0, H);
        haze.addColorStop(0, 'rgba(180, 130, 70, 0)');
        haze.addColorStop(0.55, 'rgba(180, 130, 70, 0.28)');
        haze.addColorStop(1, 'rgba(120, 80, 40, 0.52)');
        ctx.fillStyle = haze;
        ctx.fillRect(0, H - 220, W, 220);

        if (supAtlas && supAtlas.img && supAtlas.data) {
          // Use ONLY clean Pedro frames (no baked-in mini-bulls!)
          let fKey = 'pose_2';
          if (sup.timer < 0.30) {
            fKey = Math.floor(t * 10) % 2 === 0 ? 'whistle_4' : 'whistle_5';
          } else {
            const p = Math.min(1, (sup.timer - 0.30) / 2.05);
            const idx = Math.min(5, Math.floor(p * 6));
            fKey = `pose_${idx}`;
          }
          const cf = supAtlas.data.frames[fKey];
          if (cf) {
            ctx.save();
            ctx.translate(att.x - this.camX, this.stage.floorY);
            ctx.scale(att.facing, 1);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(supAtlas.img, cf.x, cf.y, cf.w, cf.h, -(cf.ax ?? cf.w / 2) * sc, -(cf.ay ?? cf.h) * sc, cf.w * sc, cf.h * sc);
            ctx.restore();
          }

          // Animated suffering defender getting violently trampled by the herd
          const defSp = this.assets.sprites[def.config.id];
          if (defSp && defSp.img && defSp.data) {
            const hitAnim = defSp.data.animations.hit || defSp.data.animations.idle;
            const df = defSp.data.frames[hitAnim.frames[0]];
            if (df) {
              const sinceHit = sup.lastHitAt !== undefined ? Math.max(0, sup.timer - sup.lastHitAt) : 99;
              const flash = sinceHit < 0.14;
              const bounce = sinceHit < 0.30 ? Math.sin((sinceHit / 0.30) * Math.PI) * 58 : Math.abs(Math.sin(t * 12)) * 18;
              const shX = Math.sin(t * 68) * (sinceHit < 0.25 ? 14 : 6);
              const dsc = def.config.scale || 2.25;
              const dx = def.x - this.camX + shX;
              const dy = this.stage.floorY - bounce;
              ctx.save();
              ctx.translate(dx, dy - 72);
              ctx.scale(-att.facing, 1);
              ctx.rotate(Math.sin(t * 24) * 0.42 + (sinceHit < 0.26 ? -0.45 : 0));
              if (flash) {
                ctx.shadowColor = '#fde047';
                ctx.shadowBlur = 24;
                ctx.filter = 'brightness(2.3) saturate(1.4)';
              }
              ctx.imageSmoothingEnabled = false;
              ctx.drawImage(defSp.img, df.x, df.y, df.w, df.h, -(df.ax ?? df.w / 2) * dsc, -(df.ay ?? df.h) * dsc + 72, df.w * dsc, df.h * dsc);
              ctx.restore();
            }
          }

          // 3 staggered waves of galloping bulls & horses crossing the entire map!
          const herdAnim = supAtlas.data.animations.herd;
          const dir = att.facing;
          const lanes = [
            { yOff: -12, scale: 1.42, speed: 680, offset: 0 },
            { yOff: 10,  scale: 1.68, speed: 790, offset: -310 },
            { yOff: 28,  scale: 1.92, speed: 910, offset: -620 },
          ];
          const progress = sup.timer / 2.35;
          for (let li = 0; li < lanes.length; li++) {
            const lane = lanes[li];
            const hIdx = Math.floor(t * (herdAnim.fps || 15) + li * 3) % herdAnim.frames.length;
            const hf = supAtlas.data.frames[herdAnim.frames[hIdx]];
            if (!hf) continue;
            for (let copy = 0; copy < 2; copy++) {
              const travel = sup.timer * lane.speed + lane.offset - copy * 420;
              const hx = dir === 1 ? (-260 + travel) : (W + 260 - travel);
              if (hx < -380 || hx > W + 380) continue;
              const hy = this.stage.floorY + lane.yOff;
              const dw = hf.w * lane.scale;
              const dh = hf.h * lane.scale;
              ctx.save();
              ctx.translate(hx, hy);
              ctx.scale(dir, 1);
              ctx.imageSmoothingEnabled = false;
              ctx.drawImage(supAtlas.img, hf.x, hf.y, hf.w, hf.h, -dw / 2, -dh, dw, dh);
              ctx.restore();
            }
          }

          // Soft radial-gradient billowing trampling dust clouds along the floor
          for (let i = 0; i < 16; i++) {
            const cx = ((i * 86 + (dir * t * 380)) % (W + 220) + (W + 220)) % (W + 220) - 110;
            const cy = this.stage.floorY - 6 - (i % 3) * 22 + Math.sin(t * 11 + i) * 9;
            const cr = 46 + (i % 4) * 16 + Math.sin(t * 9 + i) * 7;
            const dg = ctx.createRadialGradient(cx, cy, 4, cx, cy, cr);
            const a = 0.28 + 0.14 * Math.sin(progress * Math.PI);
            dg.addColorStop(0, `rgba(214, 186, 148, ${a})`);
            dg.addColorStop(0.55, `rgba(196, 160, 118, ${a * 0.55})`);
            dg.addColorStop(1, 'rgba(180, 130, 70, 0)');
            ctx.fillStyle = dg;
            ctx.beginPath();
            ctx.arc(cx, cy, cr, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
        return;
      }

      const sky = this.assets.supremeSky;
      ctx.save();
      if (sky && sky.width && sky.height) {
        const panY = style === 'ratmaster_sky_drop'
          ? Math.min(40, sup.timer * 18)
          : Math.min(35, sup.timer * 20);
        ctx.drawImage(sky, 0, -panY, W, H + 40);
      } else {
        const sg = ctx.createLinearGradient(0, 0, 0, H);
        sg.addColorStop(0, '#0c4a6e');
        sg.addColorStop(1, '#38bdf8');
        ctx.fillStyle = sg;
        ctx.fillRect(0, 0, W, H);
      }

      if (style === 'kazan_meteor' || style === 'trespernas_meteor') {
        const p = Math.min(1, sup.timer / 2.10);
        const idx = Math.min(11, Math.floor(p * 12));
        const fiery = Math.max(0, (sup.timer - 0.8) / 1.3);

        // Warm golden-orange meteor atmosphere darkening as they plummet faster
        ctx.fillStyle = `rgba(124, 45, 18, ${0.14 + fiery * 0.28})`;
        ctx.fillRect(0, 0, W, H);

        // Vertical golden-orange meteor speed lines rushing upward
        ctx.lineWidth = 3.5;
        for (let i = 0; i < 18; i++) {
          const sx = (i * 57 + Math.sin(t * 9 + i) * 18) % W;
          const sy = H - (((t * (540 + fiery * 420) + i * 91) % (H + 160)) - 80);
          ctx.strokeStyle = i % 2 === 0 ? 'rgba(253, 224, 71, 0.55)' : 'rgba(249, 115, 22, 0.45)';
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx, sy - (65 + fiery * 65));
          ctx.stroke();
        }

        const cx = W / 2 + Math.sin(t * 36) * (6 + fiery * 8);
        const cy = H * (0.28 + Math.pow(p, 1.35) * 0.36);

        // Blazing comet/meteor cone flaring up around Kazan + grabbed enemy
        const cone = ctx.createRadialGradient(cx, cy + 40, 24, cx, cy - 30, 175 + fiery * 75);
        cone.addColorStop(0, `rgba(255, 255, 255, ${0.55 + fiery * 0.35})`);
        cone.addColorStop(0.38, `rgba(250, 204, 21, ${0.42 + fiery * 0.32})`);
        cone.addColorStop(0.7, `rgba(249, 115, 22, ${0.28 + fiery * 0.25})`);
        cone.addColorStop(1, 'rgba(234, 88, 12, 0)');
        ctx.fillStyle = cone;
        ctx.beginPath();
        ctx.arc(cx, cy + 20, 175 + fiery * 75, 0, Math.PI * 2);
        ctx.fill();

        // Draw suffering enemy clutched directly beneath Kazan's diving belly
        const def = sup.defender;
        const defSp = this.assets.sprites[def.config.id];
        if (defSp && defSp.img && defSp.data) {
          const hitAnim = defSp.data.animations.hit || defSp.data.animations.idle;
          const df = defSp.data.frames[hitAnim.frames[0]];
          if (df) {
            const dsc = (def.config.scale || 2.25) * 1.15;
            ctx.save();
            ctx.translate(cx + Math.sin(t * 58) * 10, cy + 62 + Math.cos(t * 52) * 5);
            ctx.rotate(1.48 + Math.sin(t * 28) * 0.14);
            ctx.scale(-1, 1);
            if (fiery > 0.45 && Math.floor(t * 16) % 2 === 0) {
              ctx.shadowColor = '#fde047';
              ctx.shadowBlur = 24;
              ctx.filter = 'brightness(1.9)';
            }
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(defSp.img, df.x, df.y, df.w, df.h, (-df.w * dsc) / 2, (-df.h * dsc) / 2, df.w * dsc, df.h * dsc);
            ctx.restore();
          }
        }

        // Draw Kazan diving belly-first overhead
        if (supAtlas && supAtlas.img && supAtlas.data) {
          const f = supAtlas.data.frames[`dive_${idx}`];
          if (f) {
            const sc = style === 'trespernas_meteor'
              ? (sup.attacker.config.scale || 2.3)
              : (2.65 + fiery * 0.35);
            ctx.save();
            ctx.shadowColor = '#f97316';
            ctx.shadowBlur = 32 + fiery * 24;
            ctx.translate(cx, cy - 12);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(supAtlas.img, f.x, f.y, f.w, f.h, -(f.ax ?? f.w / 2) * sc, -(f.ay ?? f.h / 2) * sc, f.w * sc, f.h * sc);
            ctx.restore();
          }
        }

        // Dramatic white-orange flash into the new crater stage!
        if (sup.timer > 1.82) {
          ctx.fillStyle = `rgba(255, 237, 213, ${((sup.timer - 1.82) / 0.28) * 0.94})`;
          ctx.fillRect(0, 0, W, H);
        }
        ctx.restore();
        return;
      }

      if (style === 'ratmaster_sky_drop') {
        // Dynamic cyan speed lines across the clouds
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.50)';
        ctx.lineWidth = 3;
        for (let i = 0; i < 16; i++) {
          const sx = ((i * 89 + t * 460) % (W + 120)) - 60;
          const sy = (i * 47) % H;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx - 60, sy + 82);
          ctx.stroke();
        }

        if (supAtlas && supAtlas.img && supAtlas.data) {
          const p = Math.min(1, sup.timer / 2.05);
          const idx = Math.min(9, Math.floor(p * 10));
          const f = supAtlas.data.frames[`sky_${idx}`];
          const sinceHit = sup.lastHitAt !== undefined ? Math.max(0, sup.timer - sup.lastHitAt) : 99;
          const hitFlash = sinceHit < 0.12;
          const recoil = sinceHit < 0.24 ? Math.sin((1 - sinceHit / 0.24) * Math.PI * 0.5) * (sup.lastHitHeavy ? 52 : 30) : 0;
          const diveP = idx >= 8 ? (sup.timer - 1.64) / 0.41 : 0;
          const ax = W * 0.40 + (idx >= 8 ? diveP * 115 : Math.sin(t * 9) * 26);
          const ay = H * 0.46 + (idx >= 8 ? diveP * 240 : Math.cos(t * 8) * 18);
          const dx = ax + (idx >= 8 ? 58 : 118 + recoil + Math.sin(t * 58) * (hitFlash ? 14 : 7));
          const dy = ay + (idx >= 8 ? 58 : -10 + Math.cos(t * 52) * (hitFlash ? 12 : 6));

          // Impact shockwave ring & burst rays behind suffering defender on each aerial hit
          if (sinceHit < 0.24) {
            const rp = sinceHit / 0.24;
            ctx.save();
            ctx.strokeStyle = `rgba(224, 242, 254, ${1 - rp})`;
            ctx.lineWidth = sup.lastHitHeavy ? 6 : 4;
            ctx.beginPath();
            ctx.arc(dx, dy, 24 + rp * (sup.lastHitHeavy ? 110 : 75), 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          // Blazing meteor dive friction trail
          if (idx >= 8) {
            const tg = ctx.createLinearGradient(dx - 90, dy - 160, dx, dy);
            tg.addColorStop(0, 'rgba(34, 211, 238, 0)');
            tg.addColorStop(0.6, 'rgba(56, 189, 248, 0.45)');
            tg.addColorStop(1, 'rgba(255, 255, 255, 0.85)');
            ctx.strokeStyle = tg;
            ctx.lineWidth = 44;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(dx - 85, dy - 150);
            ctx.lineTo(dx + 10, dy + 10);
            ctx.stroke();
          }

          // Draw enemy visibly suffering & tumbling in the clouds
          const def = sup.defender;
          const defSp = this.assets.sprites[def.config.id];
          if (defSp && defSp.img && defSp.data) {
            const hitAnim = defSp.data.animations.hit || defSp.data.animations.idle;
            const df = defSp.data.frames[hitAnim.frames[0]];
            if (df) {
              const dsc = (def.config.scale || 2.25) * 1.18;
              ctx.save();
              ctx.translate(dx, dy);
              ctx.rotate(idx >= 8 ? 1.25 + diveP * 3.8 : -0.45 + Math.sin(t * 22) * 0.35 + (sinceHit < 0.2 ? 0.5 : 0));
              ctx.scale(-1, 1);
              if (hitFlash) {
                ctx.shadowColor = sup.lastHitHeavy ? '#fde047' : '#ffffff';
                ctx.shadowBlur = 28;
                ctx.filter = 'brightness(2.4) contrast(1.25)';
              } else {
                ctx.shadowColor = '#38bdf8';
                ctx.shadowBlur = 14;
              }
              ctx.imageSmoothingEnabled = false;
              ctx.drawImage(defSp.img, df.x, df.y, df.w, df.h, (-df.w * dsc) / 2, (-df.h * dsc) / 2, df.w * dsc, df.h * dsc);
              ctx.restore();
            }
          }

          // Draw Danilo aerial combo / meteor dive frame
          if (f) {
            const sc = 2.7;
            ctx.save();
            ctx.shadowColor = '#22d3ee';
            ctx.shadowBlur = idx >= 8 ? 36 : 20;
            ctx.translate(ax, ay);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(supAtlas.img, f.x, f.y, f.w, f.h, -(f.ax ?? f.w / 2) * sc, -(f.ay ?? f.h / 2) * sc, f.w * sc, f.h * sc);
            ctx.restore();
          }
        }

        if (sup.timer > 1.85) {
          ctx.fillStyle = `rgba(224, 242, 254, ${((sup.timer - 1.85) / 0.20) * 0.9})`;
          ctx.fillRect(0, 0, W, H);
        }
        ctx.restore();
        return;
      }

      // === Jobson Menorah: blazing electric-blue beam shooting UP from below and forming the glowing aura ===
      const beamP = Math.min(1, sup.timer / 0.36);
      const auraP = Math.max(0, Math.min(1, (sup.timer - 0.16) / 0.85));
      const peakP = sup.timer >= 1.05 ? Math.min(1, (sup.timer - 1.05) / 0.65) : 0;

      // Atmospheric blue sky glow behind the rising beam
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const atmoR = 160 + auraP * 260 + peakP * 140;
      const atmoGrad = ctx.createRadialGradient(W / 2, H * 0.56, 20, W / 2, H * 0.56, atmoR);
      atmoGrad.addColorStop(0, 'rgba(186, 230, 253, 0.85)');
      atmoGrad.addColorStop(0.45, 'rgba(14, 165, 233, 0.52)');
      atmoGrad.addColorStop(1, 'rgba(2, 132, 199, 0)');
      ctx.fillStyle = atmoGrad;
      ctx.fillRect(0, 0, W, H);

      // Rising vertical plasma/lightning pillar from bottom center (W/2, H) shooting up into the sky
      const colTop = H * (1 - beamP);
      const colW = (92 + Math.sin(t * 32) * 18) * (0.6 + 0.55 * beamP) + peakP * 140;
      const colGrad = ctx.createLinearGradient(W / 2 - colW / 2, 0, W / 2 + colW / 2, 0);
      colGrad.addColorStop(0, 'rgba(14, 165, 233, 0)');
      colGrad.addColorStop(0.28, 'rgba(56, 189, 248, 0.55)');
      colGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.96)');
      colGrad.addColorStop(0.72, 'rgba(56, 189, 248, 0.55)');
      colGrad.addColorStop(1, 'rgba(14, 165, 233, 0)');
      ctx.fillStyle = colGrad;
      ctx.fillRect(W / 2 - colW / 2, colTop, colW, H - colTop);

      // Jagged electric arcs shooting straight up along the beam
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.9)';
      for (let b = 0; b < 4; b++) {
        ctx.lineWidth = b === 0 ? 4 : 2.2;
        ctx.beginPath();
        const xOff = (b - 1.5) * 28;
        ctx.moveTo(W / 2 + xOff, H);
        const steps = 10;
        for (let s = 1; s <= steps; s++) {
          const sp = s / steps;
          const yy = H - (H - colTop) * sp;
          const jit = Math.sin(t * 48 + s * 3.1 + b * 2.4) * (18 + 16 * sp);
          ctx.lineTo(W / 2 + xOff + jit, yy);
        }
        ctx.stroke();
      }
      ctx.restore();

      if (supAtlas && supAtlas.img && supAtlas.data) {
        if (sup.timer < 1.05) {
          const anim = supAtlas.data.animations.menorah;
          const idx = Math.min(anim.frames.length - 1, Math.floor((sup.timer / 1.05) * anim.frames.length));
          const f = supAtlas.data.frames[anim.frames[idx]];
          if (f && auraP > 0.02) {
            const s = 1.15 + auraP * 0.16;
            const dw = f.w * s;
            const dh = f.h * s;
            const drawX = W / 2 - dw / 2;
            const drawY = H - dh - 26;
            const revealH = dh * Math.min(1, auraP * 1.18);
            ctx.save();
            // Clip bottom-to-top so the rising beam visibly forms the menorah aura!
            ctx.beginPath();
            ctx.rect(drawX - 40, drawY + dh - revealH, dw + 80, revealH + 40);
            ctx.clip();
            ctx.globalCompositeOperation = 'screen';
            ctx.globalAlpha = Math.min(1, 0.35 + auraP * 0.8);
            ctx.shadowColor = '#38bdf8';
            ctx.shadowBlur = 42;
            ctx.imageSmoothingEnabled = true;
            ctx.drawImage(supAtlas.img, f.x, f.y, f.w, f.h, drawX, drawY, dw, dh);
            ctx.restore();
          }
        } else {
          const f = supAtlas.data.frames.menorah_peak;
          if (f) {
            const s = 1.06 + peakP * 0.28;
            const dw = f.w * s;
            const dh = f.h * s;
            const drawX = W / 2 - dw / 2;
            const drawY = H / 2 - dh / 2 + 24;
            ctx.save();
            ctx.globalCompositeOperation = 'screen';
            ctx.globalAlpha = 0.95;
            ctx.shadowColor = '#7dd3fc';
            ctx.shadowBlur = 55;
            ctx.imageSmoothingEnabled = true;
            ctx.drawImage(supAtlas.img, f.x, f.y, f.w, f.h, drawX, drawY, dw, dh);
            ctx.restore();
          }
          // Expanding energy shockwave rings at peak bloom
          for (let r = 0; r < 2; r++) {
            const rp = Math.max(0, Math.min(1, (peakP - r * 0.18) / 0.72));
            if (rp <= 0 || rp >= 1) continue;
            ctx.save();
            ctx.strokeStyle = `rgba(186, 230, 253, ${(1 - rp) * 0.8})`;
            ctx.lineWidth = 6 * (1 - rp) + 1;
            ctx.beginPath();
            ctx.arc(W / 2, H * 0.56, 70 + rp * 340, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
          if (peakP > 0.55) {
            ctx.fillStyle = `rgba(224, 242, 254, ${(peakP - 0.55) / 0.45 * 0.92})`;
            ctx.fillRect(0, 0, W, H);
          }
        }
      }
      ctx.restore();
    }
  }

  _drawStageBlueFlames(ctx) {
    const t = this.time;
    const W = this.width;
    const H = this.height;
    ctx.save();
    // Subtle glowing blue heat haze along bottom of the arena
    const haze = ctx.createLinearGradient(0, H - 180, 0, H);
    haze.addColorStop(0, 'rgba(14, 165, 233, 0)');
    haze.addColorStop(0.65, 'rgba(14, 165, 233, 0.22)');
    haze.addColorStop(1, 'rgba(3, 105, 161, 0.42)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, H - 180, W, 180);

    // Animated blue flame tongues licking up from the floor edge
    const count = 24;
    for (let i = 0; i < count; i++) {
      const fx = (i / (count - 1)) * W;
      const fh = 52 + 34 * Math.sin(t * 7.5 + i * 1.37) + 18 * Math.cos(t * 11.2 + i * 2.1);
      const fw = 36 + 10 * Math.sin(t * 6.1 + i * 0.9);
      const fg = ctx.createLinearGradient(fx, H, fx, H - fh);
      fg.addColorStop(0, 'rgba(224, 242, 254, 0.65)');
      fg.addColorStop(0.35, 'rgba(56, 189, 248, 0.55)');
      fg.addColorStop(1, 'rgba(29, 78, 216, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(fx - fw * 0.6, H + 8);
      ctx.quadraticCurveTo(fx + Math.sin(t * 9 + i) * 14, H - fh * 0.6, fx, H - fh);
      ctx.quadraticCurveTo(fx - Math.cos(t * 8 + i) * 14, H - fh * 0.5, fx + fw * 0.6, H + 8);
      ctx.closePath();
      ctx.fill();
    }

    // Rising blue ember sparks
    ctx.fillStyle = '#bae6fd';
    for (let i = 0; i < 20; i++) {
      const ex = ((i * 73 + Math.sin(t * 1.8 + i) * 24) % W + W) % W;
      const ey = H - ((t * (55 + (i % 4) * 22) + i * 41) % (H * 0.85));
      const er = 1.5 + (i % 3) * 0.8;
      ctx.globalAlpha = 0.35 + 0.45 * Math.sin(t * 6 + i);
      ctx.beginPath();
      ctx.arc(ex, ey, er, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawStageMotoTrash(ctx) {
    const fy = this.stage.floorY;
    const W = this.stageWidth;
    ctx.save();
    // Dark rubber tire skid tracks across the entire stage floor
    ctx.lineCap = 'round';
    const tracks = [
      { y: fy - 12, w: 6, a: 0.42 },
      { y: fy - 2,  w: 8, a: 0.50 },
      { y: fy + 9,  w: 9, a: 0.46 },
      { y: fy + 18, w: 7, a: 0.36 },
    ];
    for (let ti = 0; ti < tracks.length; ti++) {
      const tr = tracks[ti];
      ctx.strokeStyle = `rgba(17, 24, 39, ${tr.a})`;
      ctx.lineWidth = tr.w;
      ctx.beginPath();
      for (let x = 20; x <= W - 20; x += 60) {
        const wy = tr.y + Math.sin(x * 0.013 + ti * 2.1) * 4;
        if (x === 20) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
    // Crushed cans & crumpled plastic delivery bags scattered along the floor
    for (let i = 0; i < 24; i++) {
      const tx = 60 + ((i * 53 + (i % 3) * 19) % (W - 120));
      const ty = fy - 6 + ((i * 11) % 24);
      const kind = i % 3;
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(((i * 37) % 100) * 0.0628);
      if (kind === 0) {
        // Crushed soda/beer can
        ctx.fillStyle = i % 2 === 0 ? '#ef4444' : '#38bdf8';
        ctx.fillRect(-6, -3, 12, 6);
        ctx.fillStyle = '#e5e7eb';
        ctx.fillRect(-6, -3, 3, 6);
        ctx.fillRect(3, -3, 3, 6);
        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.lineWidth = 1;
        ctx.strokeRect(-6, -3, 12, 6);
      } else if (kind === 1) {
        // Crumpled white/orange delivery plastic bag
        ctx.fillStyle = i % 2 === 0 ? 'rgba(248, 250, 252, 0.78)' : 'rgba(254, 215, 170, 0.78)';
        ctx.beginPath();
        ctx.moveTo(-10, 2);
        ctx.lineTo(-4, -5);
        ctx.lineTo(5, -4);
        ctx.lineTo(10, 3);
        ctx.lineTo(2, 6);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(71, 85, 105, 0.45)';
        ctx.lineWidth = 1;
        ctx.stroke();
      } else {
        // Dark brown crumpled paper takeout bag
        ctx.fillStyle = 'rgba(146, 64, 14, 0.72)';
        ctx.fillRect(-7, -4, 14, 8);
        ctx.fillStyle = 'rgba(120, 53, 15, 0.65)';
        ctx.fillRect(-4, -2, 8, 4);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  _drawStageTrampleMarks(ctx) {
    const yBase = this.stage.floorY + 6;
    ctx.save();
    // Long dirt scuff/skid streaks across the entire arena floor
    ctx.strokeStyle = 'rgba(68, 42, 22, 0.45)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 18; i++) {
      const sx = 60 + i * 68 + ((i * 29) % 24);
      const sy = yBase - 6 + (i % 3) * 8;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 46 + (i % 4) * 10, sy + ((i % 2) ? 2 : -2));
      ctx.stroke();
    }

    // Horseshoe / hoofprint U-marks scattered across the stage
    ctx.strokeStyle = 'rgba(42, 24, 12, 0.72)';
    ctx.fillStyle = 'rgba(58, 34, 18, 0.38)';
    ctx.lineWidth = 2.6;
    for (let x = 54; x < this.stageWidth - 54; x += 48) {
      const row = ((x * 7) % 3);
      const hy = yBase - 4 + row * 9;
      const tilt = ((x % 96) === 0 ? 0.15 : -0.15);
      ctx.save();
      ctx.translate(x, hy);
      ctx.rotate(tilt);
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, 0, 8, 3.8, 0, -Math.PI * 0.65, Math.PI * 0.65);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  _drawStageCraters(ctx) {
    for (const c of this.stageCraters) {
      const r = c.r || 96;
      ctx.save();
      ctx.translate(c.x, c.y + 4);

      // Scorched cyan-tinted outer blast rim
      const rimGrad = ctx.createRadialGradient(0, 0, r * 0.35, 0, 0, r * 1.25);
      rimGrad.addColorStop(0, 'rgba(10, 16, 30, 0.92)');
      rimGrad.addColorStop(0.65, 'rgba(15, 23, 42, 0.72)');
      rimGrad.addColorStop(0.88, 'rgba(34, 211, 238, 0.28)');
      rimGrad.addColorStop(1, 'rgba(34, 211, 238, 0)');
      ctx.fillStyle = rimGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.25, r * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();

      // Deep dark crater pit
      ctx.fillStyle = '#070b14';
      ctx.beginPath();
      ctx.ellipse(0, 2, r * 0.78, r * 0.19, 0, 0, Math.PI * 2);
      ctx.fill();

      // Inner rocky edge highlight
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 2, r * 0.78, r * 0.19, 0, Math.PI * 0.1, Math.PI * 0.9);
      ctx.stroke();

      // Jagged radial crack lines
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + (c.seed || 0) * 0.1;
        const len = r * (0.95 + ((i * 37) % 10) * 0.04);
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * r * 0.55, Math.sin(ang) * r * 0.14);
        ctx.lineTo(Math.cos(ang + 0.08) * len * 0.85, Math.sin(ang + 0.08) * len * 0.22);
        ctx.lineTo(Math.cos(ang - 0.04) * len * 1.15, Math.sin(ang - 0.04) * len * 0.29);
        ctx.stroke();
      }

      // Scattered debris rocks around the rim
      ctx.fillStyle = '#334155';
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + 0.4;
        const rx = Math.cos(ang) * r * 0.85;
        const ry = Math.sin(ang) * r * 0.22;
        ctx.beginPath();
        ctx.ellipse(rx, ry, 7 + (i % 3) * 3, 4 + (i % 2) * 2, ang * 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _startSuperClash(cx, cy) {
    if (this.superClash || this.phase !== 'fight') return;
    this.superFlash = null;
    this.hitStop = 0;
    this.shake = 20;
    this.audio.clash();
    this.audio.superFlash();
    this.spawnSparks(cx, cy, '#fde047', 34, false);
    this.spawnSparks(cx, cy, '#f97316', 24, true);
    this.spawnSparks(cx, cy, '#ffffff', 16, true);
    this.spawnFloatingText(cx, cy - 55, '⚡ SUPER CLASH! ⚡', '#fde047');

    this.p1.vx = 0;
    this.p2.vx = 0;

    this._queuedTouchClashTaps = 0;
    const sc = {
      angle: -Math.PI / 2,
      zoneStart: 0,
      zoneStartRel: 2.5,
      zoneEndRel: 4.0,
      lapProgress: 0,
      speed: 2.75, // rad/s on lap 1, accelerates slightly every lap!
      round: 1,
      maxRounds: 5,
      elapsed: 0,
      cx,
      cy,
      p1Hits: [],
      p2Hits: [],
      p1Score: 0,
      p2Score: 0,
      p1Acted: false,
      p2Acted: false,
      prevP1Super: true,
      prevP2Super: true,
      cpuTriggerRel: 3.0,
      sparkAcc: 0,
      p1Pulse: 0,
      p2Pulse: 0,
      finishDelay: 0,
    };
    this._setupClashRound(sc);
    this.superClash = sc;
    this._notifySuperClashState();
  }

  _updateSuperClash(dt) {
    const sc = this.superClash;
    if (!sc) return;

    sc.elapsed += dt;
    sc.p1Pulse = Math.max(0, sc.p1Pulse - dt * 5.0);
    sc.p2Pulse = Math.max(0, sc.p2Pulse - dt * 5.0);
    this.shake = Math.max(this.shake, 4.0);

    // Continuous fiery sparks at clash point
    sc.sparkAcc += dt;
    if (sc.sparkAcc >= 0.065) {
      sc.sparkAcc = 0;
      const totalPts = Math.max(1, sc.p1Score + sc.p2Score);
      const frac = sc.p1Score === sc.p2Score ? 0.5 : (sc.p1Score / totalPts);
      const frontX = this.p1.x + (this.p2.x - this.p1.x) * frac;
      this.spawnSparks(frontX, sc.cy, Math.random() < 0.5 ? '#f97316' : '#fde047', 7, false);
    }

    // Brief dramatic pause after final lap so both players see the last fists before explosion!
    if (sc.finishDelay > 0) {
      sc.finishDelay -= dt;
      this._updateParticles(dt);
      if (sc.finishDelay <= 0) {
        const winner = sc.p1Score >= sc.p2Score ? this.p1 : this.p2;
        const loser = winner === this.p1 ? this.p2 : this.p1;
        this._resolveSuperClash(winner, loser);
        return;
      }
      if (this.netRole === 'host' && this.netSend) {
        this._netTick += 1;
        this.netSend(this.getNetSnapshot());
      }
      return;
    }

    // Spin pointer clockwise
    const TAU = Math.PI * 2;
    const dAng = sc.speed * dt;
    sc.angle = (sc.angle + dAng) % TAU;
    sc.lapProgress += dAng;

    // Read both players' reflex trigger (SUPER key, Space/Enter, or touch/canvas tap)
    const in1 = this._readP1Input();
    let in2 = {};
    const isCPU = Boolean(this.ai && this.netRole !== 'host' && (this.mode !== 'training' || this.dummyMode === 'cpu'));
    if (this.netRole === 'host') {
      in2 = this.remoteInput || {};
    } else if (!isCPU) {
      in2 = this._readP2Input();
    }

    const touchTaps = this._queuedTouchClashTaps;
    this._queuedTouchClashTaps = 0;
    const p1Pressed = (in1.super && !sc.prevP1Super) || touchTaps > 0;
    const p2Pressed = !isCPU && Boolean(in2.super && !sc.prevP2Super);

    if (p1Pressed && !sc.p1Acted) {
      this._recordClashHit(sc, 1, this._evalClashTier(sc.angle, sc.zoneStart));
    }
    if (p2Pressed && !sc.p2Acted) {
      this._recordClashHit(sc, 2, this._evalClashTier(sc.angle, sc.zoneStart));
    }
    if (isCPU && !sc.p2Acted && sc.lapProgress >= sc.cpuTriggerRel) {
      this._recordClashHit(sc, 2, this._evalClashTier(sc.angle, sc.zoneStart));
    }

    sc.prevP1Super = Boolean(in1.super);
    sc.prevP2Super = Boolean(in2.super);

    // Check if lap ended (pointer passed zone end OR both players acted)
    const lapExpired = sc.lapProgress >= sc.zoneEndRel;
    if (lapExpired || (sc.p1Acted && sc.p2Acted)) {
      if (!sc.p1Acted) this._recordClashHit(sc, 1, { tier: 'miss', pts: 0, color: '#ef4444', label: 'ERROU!' });
      if (!sc.p2Acted) this._recordClashHit(sc, 2, { tier: 'miss', pts: 0, color: '#ef4444', label: 'ERROU!' });

      if (sc.round >= sc.maxRounds) {
        if (sc.p1Score === sc.p2Score) {
          // Sudden death extra lap!
          sc.maxRounds += 1;
          sc.round += 1;
          sc.speed = Math.min(6.4, sc.speed + 0.55);
          this._setupClashRound(sc);
        } else {
          sc.finishDelay = 0.55;
        }
      } else {
        sc.round += 1;
        sc.speed = Math.min(6.0, sc.speed + 0.48); // slightly faster every lap!
        this._setupClashRound(sc);
      }
    }

    this._updateParticles(dt);

    // Online Host broadcast during clash
    if (this.netRole === 'host' && this.netSend) {
      this._netTick += 1;
      this.netSend(this.getNetSnapshot());
    }
  }

  _resolveSuperClash(winner, loser) {
    this.superClash = null;
    this._queuedTouchClashTaps = 0;
    this._notifySuperClashState();

    // Clear colliding Super projectiles so neither fighter is hit by leftover blasts
    this.projectiles = this.projectiles.filter((p) => !(p.spec.isSuper || p.spec.piercing));

    // Mark both fighters' Super moves as already spent/resolved so no pending projectile
    // or active hitbox fires after the minigame ends
    winner.moveHasHit = true;
    winner.moveSpawnedProj = true;
    winner.movePlayedElectric = true;
    winner.movePlayedFreeze = true;
    if (winner.state === 'attack' && winner.currentMove) {
      winner.stateTimer = Math.max(
        winner.stateTimer,
        (winner.currentMove.startup || 0) + (winner.currentMove.active || 0) + 0.01
      );
    }
    winner.invulnTimer = Math.max(winner.invulnTimer, 0.55);

    // Ensure loser takes the full Super + 50% damage cleanly (cannot block or invuln-skip)
    loser.moveHasHit = true;
    loser.moveSpawnedProj = true;
    loser.movePlayedElectric = true;
    loser.movePlayedFreeze = true;
    loser.currentMove = null;
    loser.currentMoveKey = null;
    loser.invulnTimer = 0;
    loser._holdingBack = false;
    loser.state = 'idle';

    const baseSuper = winner.config.moves.super;
    const boostedDamage = Math.round((baseSuper.damage || 250) * 1.5);
    const launchDir = loser.x >= winner.x ? 1 : -1;
    const clashSuperMove = {
      ...baseSuper,
      damage: boostedDamage,
      knockback: 920,
      launchY: -510,
      hitstun: 1.35,
      powerGain: 0,
      type: 'super',
      ignoreComboScaling: true,
    };

    loser.takeHit(clashSuperMove, winner, this);

    // Send the loser rocketing all the way across the arena with wall-bounce enabled!
    loser.vx = launchDir * 920;
    loser.vy = -510;
    loser.canWallBounce = true;
    loser.wallBounced = false;

    // Dramatic slow-motion + zoom + massive shockwave + thunderous impact audio!
    this.dramaticKoTimer = Math.max(this.dramaticKoTimer, 1.15);
    this.dramaticFocusX = loser.x;
    this.dramaticFocusY = loser.y - 80;
    this.counterFlash = 0.28;
    this.shake = 32;
    this.hitStop = 0.22;
    this.audio.superClashFinish();
    this.spawnGroundSlam(loser.x, true);
    this.spawnSparks(loser.x, loser.y - 84, '#f97316', 44, false);
    this.spawnSparks(loser.x, loser.y - 84, '#fde047', 28, true);
    this.spawnSparks(loser.x, loser.y - 84, '#ffffff', 18, true);
    this.spawnFloatingText(winner.x, winner.y - 178, '★ SUPER CLASH! +50% DANO! ★', '#fde047');
  }

  _checkMeleeClash(f1, f2) {
    const hb1 = f1.activeHitbox;
    const hb2 = f2.activeHitbox;
    if (!hb1 && !hb2) return false;

    const f1Super = f1.state === 'attack' && f1.currentMove && f1.currentMove.type === 'super';
    const f2Super = f2.state === 'attack' && f2.currentMove && f2.currentMove.type === 'super';

    // Two SUPER melee moves colliding -> trigger SUPER CLASH minigame!
    // Also handles teleport-behind supers (e.g. O Motohacker) overlapping the opponent's hurtbox during their Super.
    if (f1Super && f2Super) {
      if (hb1 && hb2 && this._rectsOverlap(hb1, hb2)) {
        const cx = (Math.max(hb1.x, hb2.x) + Math.min(hb1.x + hb1.w, hb2.x + hb2.w)) / 2;
        const cy = (Math.max(hb1.y, hb2.y) + Math.min(hb1.y + hb1.h, hb2.y + hb2.h)) / 2;
        this._startSuperClash(cx, cy);
        return true;
      }
      if ((hb1 && this._rectsOverlap(hb1, f2.hurtbox)) || (hb2 && this._rectsOverlap(hb2, f1.hurtbox))) {
        const cx = (f1.x + f2.x) / 2;
        const cy = Math.min(f1.y, f2.y) - 86;
        this._startSuperClash(cx, cy);
        return true;
      }
    }

    if (!hb1 || !hb2) return false;
    if (!this._rectsOverlap(hb1, hb2)) return false;

    const cx = (Math.max(hb1.x, hb2.x) + Math.min(hb1.x + hb1.w, hb2.x + hb2.w)) / 2;
    const cy = (Math.max(hb1.y, hb2.y) + Math.min(hb1.y + hb1.h, hb2.y + hb2.h)) / 2;

    f1.moveHasHit = true;
    f2.moveHasHit = true;
    f1.vx = -f1.facing * 260;
    f2.vx = -f2.facing * 260;
    this.hitStop = 0.11;
    this.shake = Math.max(this.shake, 11);
    this.audio.clash();
    this.spawnSparks(cx, cy, '#fde047', 26, false);
    this.spawnSparks(cx, cy, '#ffffff', 16, true);
    this.spawnFloatingText(cx, cy - 40, '★ CLASH! ★', '#fde047');
    return true;
  }

  _checkHit(attacker, defender) {
    const hb = attacker.activeHitbox;
    if (!hb) return;
    if (this._rectsOverlap(hb, defender.hurtbox)) {
      // Dash Parry against opponent's Special 1 (long-range / charge special)!
      if (attacker.currentMoveKey === 'special1' && defender.canDashParry) {
        attacker.moveHasHit = true;
        if (attacker.currentMove.bounceOnHit) {
          attacker.vx = -attacker.facing * 240;
          attacker.vy = -260;
        }
        defender.triggerParry(this);
        return;
      }
      if (defender.takeHit(attacker.currentMove, attacker, this)) {
        attacker.moveHasHit = true;
        if (attacker.currentMove.bounceOnHit && defender.state !== 'block') {
          attacker.vx = -attacker.facing * Math.max(210, Math.abs(attacker.vx));
          attacker.vy = -250;
        }
      }
    }
  }

  _updateProjectiles(dt) {
    // Projectile vs Projectile Clash!
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const a = this.projectiles[i];
      if (!a) continue;
      const aBox = { x: a.x - a.spec.w / 2, y: a.y - a.spec.h / 2, w: a.spec.w, h: a.spec.h };
      let destroyedA = false;
      for (let j = i - 1; j >= 0; j--) {
        const b = this.projectiles[j];
        if (!b || a.owner === b.owner) continue;
        const bBox = { x: b.x - b.spec.w / 2, y: b.y - b.spec.h / 2, w: b.spec.w, h: b.spec.h };
        if (this._rectsOverlap(aBox, bBox)) {
          const cx = (a.x + b.x) / 2;
          const cy = (a.y + b.y) / 2;
          const aSuper = Boolean(a.spec.piercing || a.spec.isSuper);
          const bSuper = Boolean(b.spec.piercing || b.spec.isSuper);

          // Two SUPER projectiles colliding -> trigger SUPER CLASH minigame!
          if (aSuper && bSuper && this.phase === 'fight') {
            this._startSuperClash(cx, cy);
            return;
          }

          this.audio.clash();
          this.shake = Math.max(this.shake, 8);
          this.spawnSparks(cx, cy, '#fde047', 22, false);
          this.spawnSparks(cx, cy, '#ffffff', 12, true);
          this.spawnFloatingText(cx, cy - 42, '★ CLASH! ★', '#fde047');
          if (aSuper === bSuper) {
            this.projectiles.splice(i, 1);
            this.projectiles.splice(j, 1);
            destroyedA = true;
            break;
          } else if (aSuper && !bSuper) {
            this.projectiles.splice(j, 1);
            i -= 1;
          } else {
            this.projectiles.splice(i, 1);
            destroyedA = true;
            break;
          }
        }
      }
      if (destroyedA) continue;
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (p.spec.boomerang) {
        const decel = p.spec.decel || 1150;
        if (!p.returning) {
          p.vx -= p.facing * decel * dt;
          if (p.spec.arcReturn) {
            const baseSpd = p.spec.speed || 580;
            const progress = 1 - Math.max(0, Math.abs(p.vx) / baseSpd);
            if (progress > 0.35) {
              const lift = p.spec.arcLift || 115;
              p.vy = -lift * 2.1 * ((progress - 0.35) / 0.65);
            } else {
              p.vy = 0;
            }
          }
          if (p.vx * p.facing <= 0) {
            p.returning = true;
            p.returnStartDx = Math.max(80, Math.abs(p.owner.x - p.x));
            if (p.spec.flipOnReturn) {
              p.facing = p.owner.x >= p.x ? 1 : -1;
            }
            if (!p.spec.singleHit) {
              p.hitDone = false; // multi-hit boomerangs can hit again on the return trip
            }
          }
        } else {
          // Home smoothly back toward owner (with optional upward arc!)
          const tx = p.owner.x;
          const baseTy = p.owner.y + (p.spec.spawnY ?? -122);
          const dx = tx - p.x;
          const rawDy = baseTy - p.y;
          const rawDist = Math.hypot(dx, rawDy);
          if (rawDist < 42) {
            this.projectiles.splice(i, 1);
            continue;
          }
          if (p.spec.flipOnReturn && Math.abs(dx) > 8) {
            p.facing = dx >= 0 ? 1 : -1;
          }
          let ty = baseTy;
          if (p.spec.arcReturn) {
            const totalDx = Math.max(80, p.returnStartDx || 180);
            const frac = Math.min(1, Math.abs(dx) / totalDx);
            ty = baseTy - Math.sin(frac * Math.PI) * (p.spec.arcLift || 115);
          }
          const dy = ty - p.y;
          const dist = Math.max(1, Math.hypot(dx, dy));
          const retSpeed = (p.spec.speed || 580) * 1.05;
          p.vx = (dx / dist) * retSpeed;
          p.vy = (dy / dist) * retSpeed;
        }
      }
      const stepX = p.vx * dt;
      p.x += stepX;
      p.traveled = (p.traveled || 0) + Math.abs(stepX);
      if (p.vy) p.y += p.vy * dt;
      if (p.spec.spin) p.angle = (p.angle || 0) + p.spec.spin * dt;
      p.life -= dt;
      if (p.spec.fadeOut && p.spec.maxRange) {
        const fadeR = p.spec.fadeRange || 100;
        const rem = p.spec.maxRange - p.traveled;
        if (rem <= 0) {
          this.projectiles.splice(i, 1);
          continue;
        }
        p.alpha = rem < fadeR ? Math.max(0, rem / fadeR) : 1;
        if (p.alpha < 0.25) p.hitDone = true;
      }

      if (p.spec.shape === 'exhaust_cloud' && Math.random() < 0.7) {
        this.particles.push({
          x: p.x - p.facing * 24 + (Math.random() - 0.5) * 18,
          y: this.stage.floorY + p.y + (Math.random() - 0.5) * 28,
          vx: -p.facing * (35 + Math.random() * 60),
          vy: -30 - Math.random() * 45,
          size: 5 + Math.random() * 6,
          color: Math.random() < 0.28 ? '#fb923c' : (Math.random() < 0.5 ? '#52525b' : '#27272a'),
          life: 0.28 + Math.random() * 0.16,
          maxLife: 0.42,
        });
      }

      const target = p.owner === this.p1 ? this.p2 : this.p1;
      const pBox = {
        x: p.x - p.spec.w / 2,
        y: p.y - p.spec.h / 2,
        w: p.spec.w,
        h: p.spec.h,
      };
      const isSuperProj = Boolean(p.spec.piercing || p.spec.isSuper);

      // SUPER projectile colliding with opponent's active melee SUPER -> trigger SUPER CLASH!
      if (!p.hitDone && isSuperProj && this.phase === 'fight'
          && target.state === 'attack' && target.currentMove && target.currentMove.type === 'super') {
        const tHit = target.activeHitbox || target.hurtbox;
        if (this._rectsOverlap(pBox, tHit) || this._rectsOverlap(pBox, target.hurtbox)) {
          this._startSuperClash(p.x, p.y);
          return;
        }
      }

      // Kazan's Bola Giratória bounces backward off enemy non-super projectiles without taking damage!
      if (!p.hitDone && !isSuperProj && this.phase === 'fight'
          && target.state === 'attack' && target.currentMove && target.currentMove.bounceOnProjectile
          && !target.moveHasHit) {
        const hitTarget = this._rectsOverlap(pBox, target.hurtbox)
          || (target.activeHitbox && this._rectsOverlap(pBox, target.activeHitbox));
        if (hitTarget) {
          target.moveHasHit = true;
          target.invulnTimer = Math.max(target.invulnTimer, 0.24);
          target.vx = -target.facing * 260;
          target.vy = -255;
          this.audio.clash();
          this.shake = Math.max(this.shake, 8);
          this.spawnSparks(p.x, p.y, '#fbbf24', 18, false);
          this.spawnSparks(p.x, p.y, '#ffffff', 10, true);
          this.spawnFloatingText(target.x, target.y - 130, '★ QUICOU! ★', '#fbbf24');
          if (p.spec.reboundOnHit && !p.returning) {
            p.hitDone = true;
            p.hasConnected = true;
            p.returning = true;
            p.returnStartDx = Math.max(80, Math.abs(p.owner.x - p.x));
            const toOwnerDir = p.owner.x >= p.x ? 1 : -1;
            if (p.spec.flipOnReturn) p.facing = toOwnerDir;
            p.vx = toOwnerDir * ((p.spec.speed || 540) * 0.7);
            p.vy = p.spec.arcReturn ? -240 : -120;
          } else {
            this.projectiles.splice(i, 1);
          }
          continue;
        }
      }

      if (!p.hitDone && (!p.spec.singleHit || !p.hasConnected) && this.phase === 'fight' && this._rectsOverlap(pBox, target.hurtbox)) {
        // Dash Parry against opponent's Special 1 projectile (non-super)!
        if (!p.spec.piercing && !p.spec.isSuper && target.canDashParry) {
          target.triggerParry(this);
          this.projectiles.splice(i, 1);
          continue;
        }
        const projDamage = (p.returning && p.spec.returnDamage != null) ? p.spec.returnDamage : p.spec.damage;
        const hitMove = {
          damage: projDamage,
          chip: p.spec.chip || 18,
          knockback: p.spec.knockback || 240,
          launchY: p.spec.launchY || 0,
          hitstun: isSuperProj ? 0.42 : 0.26,
          powerGain: p.spec.isSuper ? 0 : 16,
          type: isSuperProj ? 'super' : 'special',
          fxColor: p.spec.color,
          isProjectile: true,
          isVolley: Boolean(p.spec.volley),
        };
        if (target.takeHit(hitMove, p.owner, this)) {
          p.hitDone = true;
          p.hasConnected = true;
          if (p.spec.steroidDart && target.state !== 'block') {
            target.steroidBuffTimer = 10.0;
            target.steroidDebuffTimer = 0;
            target.fakeNattyBannerTimer = 0;
            this.spawnSparks(target.x, target.y - 86, '#22c55e', 28, false);
            this.spawnSparks(target.x, target.y - 86, '#ef4444', 18, true);
            this.spawnFloatingText(target.x, target.y - 168, '💉 BUFF ANABOL 10s!', '#4ade80');
          }
          if (p.spec.reboundOnHit && !p.returning) {
            p.returning = true;
            p.returnStartDx = Math.max(80, Math.abs(p.owner.x - p.x));
            const toOwnerDir = p.owner.x >= p.x ? 1 : -1;
            if (p.spec.flipOnReturn) {
              p.facing = toOwnerDir;
            }
            p.vx = toOwnerDir * ((p.spec.speed || 540) * 0.7);
            p.vy = p.spec.arcReturn ? -240 : -120;
          }
          if (!p.spec.piercing && !p.spec.boomerang) {
            this.projectiles.splice(i, 1);
            continue;
          }
        }
      }

      if (p.life <= 0 || p.x < -120 || p.x > this.stageWidth + 120) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  _updateHeavyBleeding(dt) {
    // Purely cosmetic: never modifies HP or combat state
    const sup = this.supreme;
    if (sup && (sup.phase === 'cutin' || sup.phase === 'rps')) return;
    if (sup && sup.phase === 'exec_sky') {
      const style = sup.move.supremeStyle || 'jobson_menorah';
      if (style !== 'kadu_dentist' && style !== 'longneck_stampede') return;
    }
    const colors = ['#dc2626', '#b91c1c', '#ef4444', '#991b1b'];
    for (const f of [this.p1, this.p2]) {
      if (!f || !this.bleedingFighters.has(`${f.slot}:${f.config.id}`)) continue;
      this._bleedAccum[f.slot] = (this._bleedAccum[f.slot] || 0) + dt;
      while (this._bleedAccum[f.slot] >= 0.055) {
        this._bleedAccum[f.slot] -= 0.055;
        const mouthY = this.stage.floorY + f.y - (f.state === 'crouch' ? 76 : f.state === 'ko' ? 18 : 128);
        for (let k = 0; k < 2; k++) {
          const mouthX = f.x + f.facing * (10 + Math.random() * 12);
          this.particles.push({
            x: mouthX,
            y: mouthY + (Math.random() - 0.5) * 6,
            vx: f.facing * (12 + Math.random() * 40) + (Math.random() - 0.5) * 35,
            vy: -25 + Math.random() * 45,
            gravity: 640,
            size: 2.8 + Math.random() * 3.2,
            color: colors[Math.floor(Math.random() * colors.length)],
            isBloodDrip: true,
            life: 0.45 + Math.random() * 0.35,
            maxLife: 0.8,
          });
        }
      }
    }
  }

  _drawHeavyBleedingOverlay(ctx, f) {
    if (!f || f.state === 'ko' || !this.bleedingFighters.has(`${f.slot}:${f.config.id}`)) return;
    const t = this.time;
    const baseX = f.x + f.facing * 12;
    const baseY = this.stage.floorY + f.y - (f.state === 'crouch' ? 76 : 128);
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const ox = (i - 1) * 5 * f.facing;
      const len = 12 + ((Math.sin(t * 9 + i * 2.1 + f.slot) + 1) * 0.5) * 16;
      ctx.fillStyle = i === 1 ? '#dc2626' : '#991b1b';
      ctx.beginPath();
      ctx.roundRect(baseX + ox - 1.5, baseY, 3, len, 1.5);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(baseX + ox, baseY + len, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _updateStinkyAura(dt) {
    // Purely cosmetic: never modifies HP or combat state
    const sup = this.supreme;
    if (sup && (sup.phase === 'cutin' || sup.phase === 'rps')) return;
    if (sup && sup.phase === 'exec_sky') {
      const style = sup.move.supremeStyle || 'jobson_menorah';
      if (style !== 'stinky_nuke' && style !== 'kadu_dentist' && style !== 'longneck_stampede') return;
    }
    const colors = ['#84cc16', '#a3e635', '#65a30d', '#bef264'];
    for (const f of [this.p1, this.p2]) {
      if (!f || !this.stinkyFighters.has(`${f.slot}:${f.config.id}`)) continue;
      this._stinkAccum[f.slot] = (this._stinkAccum[f.slot] || 0) + dt;
      while (this._stinkAccum[f.slot] >= 0.085) {
        this._stinkAccum[f.slot] -= 0.085;
        const baseY = this.stage.floorY + f.y - (f.state === 'crouch' ? 50 : f.state === 'ko' ? 16 : 82);
        this.particles.push({
          x: f.x + (Math.random() - 0.5) * 62,
          y: baseY + (Math.random() - 0.5) * 44,
          vx: (Math.random() - 0.5) * 28,
          vy: -(38 + Math.random() * 52),
          gravity: -18,
          size: 4 + Math.random() * 5.5,
          color: colors[Math.floor(Math.random() * colors.length)],
          isStinkPuff: true,
          life: 0.65 + Math.random() * 0.45,
          maxLife: 1.1,
        });
      }
    }
  }

  _drawStinkyAuraOverlay(ctx, f) {
    if (!f || !this.stinkyFighters.has(`${f.slot}:${f.config.id}`)) return;
    const t = this.time;
    const baseX = f.x;
    const topY = this.stage.floorY + f.y - (f.state === 'crouch' ? 92 : f.state === 'ko' ? 32 : 148);
    ctx.save();
    // Soft toxic-green glow hugging the fighter
    const gx = baseX;
    const gy = this.stage.floorY + f.y - (f.state === 'crouch' ? 48 : f.state === 'ko' ? 18 : 76);
    const gg = ctx.createRadialGradient(gx, gy, 8, gx, gy, 62);
    gg.addColorStop(0, 'rgba(132, 204, 22, 0.24)');
    gg.addColorStop(0.6, 'rgba(101, 163, 13, 0.12)');
    gg.addColorStop(1, 'rgba(101, 163, 13, 0)');
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.arc(gx, gy, 62, 0, Math.PI * 2);
    ctx.fill();

    // 3 wavy rising stink lines above head
    ctx.strokeStyle = 'rgba(163, 230, 53, 0.85)';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const ox = (i - 1) * 18;
      ctx.beginPath();
      for (let s = 0; s <= 6; s++) {
        const sp = s / 6;
        const wx = baseX + ox + Math.sin(t * 7 + i * 1.9 + sp * 6) * 5;
        const wy = topY + 12 - sp * 34;
        if (s === 0) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      }
      ctx.stroke();
    }

    // 2 tiny black flies orbiting the stinky fighter
    for (let i = 0; i < 2; i++) {
      const ang = t * (4.5 + i * 1.7) + i * Math.PI;
      const fx = baseX + Math.cos(ang) * (28 + i * 8);
      const fy = topY - 4 + Math.sin(ang * 2) * 10;
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(226, 232, 240, 0.75)';
      ctx.beginPath();
      ctx.arc(fx - 1.5, fy - 1.5, 1.3, 0, Math.PI * 2);
      ctx.arc(fx + 1.5, fy - 1.5, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += (pt.gravity || 420) * dt;
      if (pt.rot !== undefined && pt.vrot) pt.rot += pt.vrot * dt;
      if (pt.isBloodDrip && pt.y >= this.stage.floorY + 6) {
        pt.y = this.stage.floorY + 6;
        pt.vx *= 0.25;
        pt.vy = 0;
        pt.gravity = 0;
        pt.splat = true;
      }
      if (pt.bounce && pt.y >= this.stage.floorY + 2) {
        pt.y = this.stage.floorY + 2;
        pt.vy = -Math.abs(pt.vy) * pt.bounce;
        pt.vx *= 0.72;
      }
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.groundWaves.length - 1; i >= 0; i--) {
      const gw = this.groundWaves[i];
      gw.life -= dt;
      if (gw.life <= 0) this.groundWaves.splice(i, 1);
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 48 * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
    for (let i = this.subSmokes.length - 1; i >= 0; i--) {
      const sm = this.subSmokes[i];
      sm.timer += dt;
      if (sm.timer >= sm.duration) this.subSmokes.splice(i, 1);
    }
    for (let i = this.subDecoys.length - 1; i >= 0; i--) {
      const dc = this.subDecoys[i];
      dc.x += dc.vx * dt;
      dc.vy += 1350 * dt;
      dc.y += dc.vy * dt;
      dc.rot = (dc.rot || 0) + (dc.vRot || 0) * dt;
      if (dc.y >= 0) {
        dc.y = 0;
        if (Math.abs(dc.vy) > 95 && dc.bounces < 2) {
          dc.vy = -Math.abs(dc.vy) * 0.28;
          dc.vx *= 0.65;
          dc.vRot = (dc.vRot || 0) * 0.35;
          dc.bounces += 1;
        } else {
          dc.vy = 0;
          dc.vx *= Math.pow(0.05, dt);
          dc.vRot = (dc.vRot || 0) * Math.pow(0.02, dt);
        }
      }
      dc.life -= dt;
      if (dc.life <= 0) this.subDecoys.splice(i, 1);
    }
  }

  _draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    ctx.save();
    if (this.dramaticZoom > 1.001) {
      ctx.translate(this.dramaticFocusX, this.dramaticFocusY);
      ctx.scale(this.dramaticZoom, this.dramaticZoom);
      ctx.translate(-this.dramaticFocusX, -this.dramaticFocusY);
    }
    if (this.shake > 0) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }

    // 1. Stage
    const stageImg = this.assets.stages ? this.assets.stages[this.stage.id] : null;
    drawStageBackground(ctx, this.stage, stageImg, this.width, this.height, this.camX, this.stageWidth);

    // Persistent blue flames aftermath from Jobson's Menorah Supreme
    if (this.stageBlueFlames) {
      this._drawStageBlueFlames(ctx);
    }

    // Super Flash dramatic backdrop
    if (this.superFlash) {
      ctx.fillStyle = 'rgba(4, 7, 18, 0.72)';
      ctx.fillRect(0, 0, this.width, this.height);
      // Speed lines
      ctx.strokeStyle = this.superFlash.color;
      ctx.globalAlpha = 0.38;
      ctx.lineWidth = 2;
      for (let i = 0; i < 18; i++) {
        const sy = (i * 31 + this.time * 900) % this.height;
        ctx.beginPath();
        ctx.moveTo(0, sy);
        ctx.lineTo(this.width, sy);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // 2. World space (fighters, projectiles, particles)
    ctx.save();
    ctx.translate(-this.camX, 0);

    // Persistent trample marks across the floor (Secão's Cattle Stampede Supreme)
    if (this.stageTrampleMarks) {
      this._drawStageTrampleMarks(ctx);
    }

    // Persistent tire skid marks, crushed cans & delivery bags (O Motohacker's Biker Gang Supreme)
    if (this.stageMotoTrash) {
      this._drawStageMotoTrash(ctx);
    }

    // Persistent impact craters (e.g. Danilo's Supreme meteor slam)
    if (this.stageCraters && this.stageCraters.length) {
      this._drawStageCraters(ctx);
    }

    // Draw ground remains (blood puddle + bone pile from Super Brutality)
    if (this.assets.goreFx) {
      for (const rem of this.groundRemains) {
        ctx.save();
        ctx.translate(rem.x, rem.y);
        const f = rem.frame;
        ctx.drawImage(this.assets.goreFx.img, f.x, f.y, f.w, f.h, (-f.w * rem.scale) / 2, -f.h * rem.scale + 10, f.w * rem.scale, f.h * rem.scale);
        ctx.restore();
      }
    }

    const supStyle = this.supreme && this.supreme.move ? (this.supreme.move.supremeStyle || 'jobson_menorah') : null;
    const hideSupAttacker = this.supreme && (
      this.supreme.phase === 'exec_arena' ||
      this.supreme.phase === 'exec_finish' ||
      (this.supreme.phase === 'exec_sky' && (supStyle === 'kadu_dentist' || supStyle === 'longneck_stampede' || supStyle === 'stinky_nuke' || supStyle === 'motohacker_gang' || supStyle === 'dwarf_meteor' || supStyle === 'bruxo_book'))
    );
    const hideSupDefender = this.supreme && (
      (this.supreme.phase === 'exec_arena' && (supStyle === 'ratmaster_sky_drop' || supStyle === 'kazan_meteor' || supStyle === 'trespernas_meteor' || supStyle === 'stinky_nuke' || supStyle === 'bruxo_book')) ||
      (this.supreme.phase === 'exec_sky' && (supStyle === 'longneck_stampede' || supStyle === 'motohacker_gang' || supStyle === 'bruxo_book')) ||
      (this.supreme.phase === 'exec_finish' && supStyle === 'bruxo_book' && !this.supreme.appliedDamage)
    );
    if ((!hideSupAttacker || this.supreme.attacker !== this.p1) && (!hideSupDefender || this.supreme.defender !== this.p1)) {
      this.p1.draw(ctx, this.stage.floorY);
      this._drawHeavyBleedingOverlay(ctx, this.p1);
      this._drawStinkyAuraOverlay(ctx, this.p1);
    }
    if (this.phase === 'boss_transform' && this.bossTransform) {
      const supAtlas = this.assets.supremeAtlases && this.assets.supremeAtlases.bruxo;
      const p = Math.min(1, this.bossTransform.timer / this.bossTransform.dur);
      ctx.save();
      const grad = ctx.createRadialGradient(this.p2.x, this.stage.floorY - 95, 16, this.p2.x, this.stage.floorY - 95, 220);
      grad.addColorStop(0, `rgba(220, 38, 38, ${0.42 + 0.35 * Math.sin(p * Math.PI)})`);
      grad.addColorStop(0.55, 'rgba(124, 58, 237, 0.32)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(this.p2.x, this.stage.floorY - 95, 220, 0, Math.PI * 2);
      ctx.fill();
      if (supAtlas && supAtlas.img && supAtlas.data) {
        const idx = Math.min(11, Math.floor(p * 12));
        const fr = supAtlas.data.frames[`transform_${idx}`];
        if (fr) {
          ctx.translate(this.p2.x, this.stage.floorY);
          ctx.scale(this.p2.facing * 2.15, 2.15);
          ctx.drawImage(supAtlas.img, fr.x, fr.y, fr.w, fr.h, -fr.ax, -fr.ay, fr.w, fr.h);
        }
      }
      ctx.restore();
    } else if ((!hideSupAttacker || this.supreme.attacker !== this.p2) && (!hideSupDefender || this.supreme.defender !== this.p2)) {
      this.p2.draw(ctx, this.stage.floorY);
      this._drawHeavyBleedingOverlay(ctx, this.p2);
      this._drawStinkyAuraOverlay(ctx, this.p2);
    }

    // Draw projectiles
    for (const p of this.projectiles) {
      const s = this.assets.sprites[p.owner.config.id];
      const anim = p.spec.anim ? s.data.animations[p.spec.anim] : null;
      let fKey = p.frameKey || (anim ? anim.frames[0] : null);
      if (anim && anim.frames.length > 1 && !p.spec.randomFrame) {
        const idx = Math.floor(this.time * (anim.fps || 10)) % anim.frames.length;
        fKey = anim.frames[idx];
      }
      const frame = fKey ? s.data.frames[fKey] : null;
      ctx.save();
      ctx.translate(p.x, this.stage.floorY + p.y);
      if (p.spec.shape === 'exhaust_cloud') {
        const pulse = 1 + Math.sin(this.time * 18) * 0.08;
        ctx.scale(p.facing * pulse, pulse);
        ctx.shadowColor = '#f97316';
        ctx.shadowBlur = 14;
        const puffs = [
          [-24, 4, 18, '#18181b'],
          [-8, -10, 22, '#27272a'],
          [12, 6, 24, '#3f3f46'],
          [24, -4, 19, '#52525b'],
          [6, 0, 14, '#71717a'],
          [16, -2, 7, '#fb923c'],
        ];
        for (const [px, py, r, col] of puffs) {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(16, -2, 16, -1.2, 1.4);
        ctx.stroke();
      } else {
        if (typeof p.alpha === 'number' && p.alpha < 1) {
          ctx.globalAlpha *= Math.max(0, p.alpha);
        }
        if (p.spec.spin) {
          ctx.rotate(p.facing * (p.angle || 0));
        }
        ctx.scale(p.facing * (p.spec.scale || 1.4), p.spec.scale || 1.4);
        ctx.imageSmoothingEnabled = false;
        if (frame) {
          ctx.shadowColor = p.spec.color || '#22d3ee';
          ctx.shadowBlur = 14;
          ctx.drawImage(s.img, frame.x, frame.y, frame.w, frame.h, -frame.w / 2, -frame.h / 2, frame.w, frame.h);
        } else {
          ctx.fillStyle = p.spec.color || '#22d3ee';
          ctx.beginPath();
          ctx.arc(0, 0, 22, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // Draw seismic floor shockwaves & crater cracks
    for (const gw of this.groundWaves) {
      const prog = 1 - Math.max(0, gw.life / gw.maxLife);
      const r = gw.r + (gw.maxR - gw.r) * prog;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - prog);
      if (gw.crater) {
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 3;
        for (let c = 0; c < 8; c++) {
          const ang = (c / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(gw.x, gw.y);
          ctx.lineTo(gw.x + Math.cos(ang) * 92, gw.y + Math.sin(ang) * 20);
          ctx.stroke();
        }
      }
      ctx.strokeStyle = gw.color;
      ctx.lineWidth = 6 * (1 - prog * 0.6);
      ctx.beginPath();
      ctx.ellipse(gw.x, gw.y, r, r * 0.22, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Draw particles, gore giblets, blood/saliva splashes & rotating rock debris
    for (const pt of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, (pt.life / pt.maxLife) * 2.2));
      if (pt.goreFrame && this.assets.goreFx) {
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot || 0);
        ctx.scale((pt.facing || 1) * pt.fxScale, pt.fxScale);
        const f = pt.goreFrame;
        ctx.drawImage(this.assets.goreFx.img, f.x, f.y, f.w, f.h, -f.w / 2, -f.h / 2, f.w, f.h);
      } else if (pt.fxFrame && this.assets.hitFx) {
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot || 0);
        ctx.scale((pt.facing || 1) * pt.fxScale, pt.fxScale);
        const f = pt.fxFrame;
        ctx.drawImage(this.assets.hitFx.img, f.x, f.y, f.w, f.h, -f.w / 2, -f.h / 2, f.w, f.h);
      } else if (pt.isBloodDrip) {
        ctx.fillStyle = pt.color;
        if (pt.splat) {
          ctx.beginPath();
          ctx.ellipse(pt.x, pt.y, pt.size * 1.45, pt.size * 0.45, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.ellipse(pt.x, pt.y, pt.size * 0.65, pt.size * 1.15, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 210, 210, 0.55)';
          ctx.beginPath();
          ctx.arc(pt.x - pt.size * 0.18, pt.y - pt.size * 0.25, pt.size * 0.22, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (pt.isStinkPuff) {
        const lifeP = Math.max(0, pt.life / pt.maxLife);
        ctx.globalAlpha = lifeP * 0.55;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * (1.3 - lifeP * 0.3), 0, Math.PI * 2);
        ctx.fill();
      } else if (pt.isDebris) {
        ctx.fillStyle = pt.color;
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot || 0);
        ctx.fillRect(-pt.size / 2, -pt.size * 0.38, pt.size, pt.size * 0.76);
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-pt.size / 2, -pt.size * 0.38, pt.size, pt.size * 0.76);
      } else {
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
      }
      ctx.restore();
    }

    // Draw falling/fading substitution decoys & animated smoke puffs
    const subFx = this.assets && this.assets.subFx;
    const subImg = subFx && subFx.img;
    const subData = subFx && subFx.data;
    const subFrames = subData && subData.frames;
    if (subImg && subFrames) {
      const fy = this.stage.floorY;
      for (const dc of this.subDecoys) {
        const f = subFrames[dc.frameKey];
        if (!f) continue;
        const alpha = dc.life < dc.fadeDur ? Math.max(0, dc.life / dc.fadeDur) : 1;
        const sc = 1.02;
        const dw = f.w * sc;
        const dh = f.h * sc;
        ctx.save();
        ctx.globalAlpha = alpha;
        // Soft ground shadow under decoy
        ctx.fillStyle = `rgba(0, 0, 0, ${0.32 * alpha})`;
        ctx.beginPath();
        ctx.ellipse(dc.x, fy + 2, dw * 0.36, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.translate(dc.x, fy + dc.y - dh * 0.5);
        ctx.rotate(dc.rot || 0);
        ctx.scale(dc.facing || 1, 1);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(subImg, f.x, f.y, f.w, f.h, -dw * 0.5, -dh * 0.5, dw, dh);
        ctx.restore();
      }
      const smokeKeys = (subData && subData.smokeFrames) || [];
      if (smokeKeys.length > 0) {
        for (const sm of this.subSmokes) {
          const frac = Math.min(0.999, Math.max(0, sm.timer / Math.max(0.01, sm.duration)));
          const idx = Math.floor(frac * smokeKeys.length);
          const f = subFrames[smokeKeys[idx]];
          if (!f) continue;
          const dw = f.w * (sm.scale || 1.4);
          const dh = f.h * (sm.scale || 1.4);
          ctx.save();
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(subImg, f.x, f.y, f.w, f.h, sm.x - dw * 0.5, fy + sm.y - dh * 0.5, dw, dh);
          ctx.restore();
        }
      }
    }

    // Draw floating guard/chip text
    for (const ft of this.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = 'bold 14px monospace';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#090d16';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    // Training Mode Hitbox / Hurtbox visualization!
    if (this.showHitboxes) {
      const fy = this.stage.floorY;
      ctx.save();
      ctx.lineWidth = 2;
      for (const f of [this.p1, this.p2]) {
        const hurt = f.hurtbox;
        ctx.fillStyle = 'rgba(34, 197, 94, 0.22)';
        ctx.strokeStyle = '#22c55e';
        ctx.fillRect(hurt.x, fy + hurt.y, hurt.w, hurt.h);
        ctx.strokeRect(hurt.x, fy + hurt.y, hurt.w, hurt.h);

        const hb = f.activeHitbox;
        if (hb) {
          ctx.fillStyle = 'rgba(239, 68, 68, 0.34)';
          ctx.strokeStyle = '#ef4444';
          ctx.fillRect(hb.x, fy + hb.y, hb.w, hb.h);
          ctx.strokeRect(hb.x, fy + hb.y, hb.w, hb.h);
        }
      }
      for (const p of this.projectiles) {
        const px = p.x - p.spec.w / 2;
        const py = fy + p.y - p.spec.h / 2;
        ctx.fillStyle = 'rgba(250, 204, 21, 0.30)';
        ctx.strokeStyle = '#facc15';
        ctx.fillRect(px, py, p.spec.w, p.spec.h);
        ctx.strokeRect(px, py, p.spec.w, p.spec.h);
      }
      ctx.restore();
    }

    ctx.restore(); // end world space
    ctx.restore(); // end shake & zoom

    // Counter Hit crimson edge flash
    if (this.counterFlash > 0) {
      ctx.save();
      const a = Math.min(0.45, this.counterFlash * 2.1);
      ctx.strokeStyle = `rgba(239, 68, 68, ${a})`;
      ctx.lineWidth = 22;
      ctx.strokeRect(0, 0, this.width, this.height);
      ctx.restore();
    }

    // Dramatic Final K.O. cinematic vignette
    if (this.dramaticKoTimer > 0) {
      ctx.save();
      const grad = ctx.createRadialGradient(this.width / 2, this.height / 2, this.height * 0.28, this.width / 2, this.height / 2, this.width * 0.65);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.52)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.restore();
    }

    // 3. KOF Arcade HUD
    this._drawHUD(ctx);
    if (this.mode === 'tutorial' && this.tutorial && this.p2) {
      this.tutorial.drawSpeechBubble(ctx, this.p2, this.camX, this.stage.floorY, this.width);
    }

    // 4. Super Move Title Banner
    if (this.superFlash) {
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.82)';
      ctx.fillRect(0, 210, this.width, 76);
      ctx.fillStyle = this.superFlash.color;
      ctx.fillRect(0, 210, this.width, 4);
      ctx.fillRect(0, 282, this.width, 4);
      ctx.font = 'italic 900 34px "Arial Black", Impact, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = this.superFlash.color;
      ctx.shadowBlur = 20;
      ctx.fillText(`★ ${this.superFlash.name} ★`, this.width / 2, 260);
      ctx.restore();
    }

    // 5. Round / KO Banner
    if (this.banner && !this.superFlash) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = 'italic 900 62px "Arial Black", Impact, sans-serif';
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#090d16';
      ctx.strokeText(this.banner.text, this.width / 2, 248);
      ctx.fillStyle = this.banner.color;
      ctx.fillText(this.banner.text, this.width / 2, 248);

      if (this.banner.subtext) {
        ctx.font = 'bold 20px monospace';
        ctx.lineWidth = 4;
        ctx.strokeText(this.banner.subtext, this.width / 2, 286);
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(this.banner.subtext, this.width / 2, 286);
      }
      ctx.restore();
    }

    // 5.5. SUPER CLASH Minigame Overlay (detailed select portraits + flaming tug-of-war bar!)
    if (this.superClash) {
      this._drawSuperClash(ctx);
    }

    // 5.6. SUPREMO Cut-in, RPS Best-of-3 Minigame & Sky Menorah Cutscene
    if (this.supreme) {
      this._drawSupreme(ctx);
    }

    // 6. Pause Overlay
    if (this.paused) {
      ctx.fillStyle = 'rgba(6, 10, 20, 0.72)';
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.fillStyle = '#facc15';
      ctx.font = 'italic 900 44px "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSADO', this.width / 2, 250);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '16px monospace';
      ctx.fillText('Pressione ESC para continuar', this.width / 2, 290);
    }
  }

  _drawClashKeycap(ctx, cx, cy, w, h, label, accent, pressed) {
    const pushY = pressed ? 5 : 0;
    const depth = pressed ? 3 : 8;
    const x = cx - w / 2;
    const y = cy - h / 2 + pushY;

    ctx.save();
    // Outer shadow / bevel base
    ctx.fillStyle = pressed ? '#78350f' : '#090d16';
    ctx.beginPath();
    ctx.roundRect(x - 2, y + depth, w + 4, h + 2, 12);
    ctx.fill();

    // Keycap top surface
    const g = ctx.createLinearGradient(x, y, x, y + h);
    if (pressed) {
      g.addColorStop(0, '#fef08a');
      g.addColorStop(0.55, '#f59e0b');
      g.addColorStop(1, '#ea580c');
    } else {
      g.addColorStop(0, '#334155');
      g.addColorStop(0.55, '#1e293b');
      g.addColorStop(1, '#0f172a');
    }
    ctx.shadowColor = pressed ? '#fef08a' : (accent || '#facc15');
    ctx.shadowBlur = pressed ? 24 : 12;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 11);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.lineWidth = pressed ? 4 : 3;
    ctx.strokeStyle = pressed ? '#ffffff' : (accent || '#facc15');
    ctx.stroke();

    // Inner highlight strip
    ctx.fillStyle = pressed ? 'rgba(255,255,255,0.42)' : 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.roundRect(x + 6, y + 4, w - 12, 8, 4);
    ctx.fill();

    // Key label
    const fontSize = label.length > 3 ? Math.round(h * 0.36) : Math.round(h * 0.56);
    ctx.font = `900 ${fontSize}px "Arial Black", Impact, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = pressed ? '#7c2d12' : '#020617';
    if (!pressed) ctx.strokeText(label, cx, y + h / 2 + 1);
    ctx.fillStyle = pressed ? '#1e0b02' : '#ffffff';
    ctx.fillText(label, cx, y + h / 2 + 1);
    ctx.restore();
  }

  _drawSuperClash(ctx) {
    const sc = this.superClash;
    if (!sc) return;
    const t = this.time;
    const slide = 1 - Math.pow(1 - Math.min(1, sc.elapsed / 0.22), 3);

    ctx.save();

    // 1. Dramatic dark radial spotlight over arena
    const bgGrad = ctx.createRadialGradient(
      this.width / 2, this.height * 0.48, 70,
      this.width / 2, this.height * 0.48, this.width * 0.65
    );
    bgGrad.addColorStop(0, 'rgba(20, 8, 4, 0.22)');
    bgGrad.addColorStop(1, 'rgba(4, 6, 14, 0.78)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, this.width, this.height);

    // 2. Blazing central energy clash sphere in screen space
    const orbX = Math.max(210, Math.min(this.width - 210, sc.cx - this.camX));
    const orbY = Math.max(150, Math.min(this.height - 150, this.stage.floorY + sc.cy));
    const orbR = 38 + Math.sin(t * 28) * 7 + (sc.p1Pulse + sc.p2Pulse) * 9;

    const orbGrad = ctx.createRadialGradient(orbX, orbY, 4, orbX, orbY, orbR * 2.1);
    orbGrad.addColorStop(0, '#ffffff');
    orbGrad.addColorStop(0.28, '#fef08a');
    orbGrad.addColorStop(0.58, 'rgba(249, 115, 22, 0.85)');
    orbGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = orbGrad;
    ctx.beginPath();
    ctx.arc(orbX, orbY, orbR * 2.1, 0, Math.PI * 2);
    ctx.fill();

    // Crackling lightning rays from orb
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + t * 5.2;
      const len = orbR * (1.2 + 0.55 * Math.sin(t * 21 + i * 2.1));
      ctx.beginPath();
      ctx.moveTo(orbX, orbY);
      const midX = orbX + Math.cos(ang + 0.14) * (len * 0.55);
      const midY = orbY + Math.sin(ang + 0.14) * (len * 0.55);
      ctx.lineTo(midX, midY);
      ctx.lineTo(orbX + Math.cos(ang) * len, orbY + Math.sin(ang) * len);
      ctx.stroke();
    }

    // 3. Detailed Character Select Portraits (left = P1, right = P2)
    const drawClashPortrait = (fighter, isLeft, pulse, isLosing) => {
      const img = this.assets.portraits[fighter.config.id];
      const pw = 196;
      const ph = 228;
      const margin = 22;
      const targetX = isLeft ? margin : this.width - margin - pw;
      const offX = isLeft ? -(pw + 40) * (1 - slide) : (pw + 40) * (1 - slide);
      const loseShakeX = isLosing ? Math.sin(t * 58 + (isLeft ? 0 : 2)) * 4.5 : 0;
      const loseShakeY = isLosing ? Math.cos(t * 64 + (isLeft ? 1 : 3)) * 3.5 : 0;
      const px = targetX + offX + loseShakeX;
      const py = 112 + loseShakeY - pulse * 7;
      const slant = isLeft ? 14 : -14;
      const accent = fighter.config.accent || (isLeft ? '#38bdf8' : '#ef4444');

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(px + Math.max(0, slant), py);
      ctx.lineTo(px + pw + Math.min(0, slant), py);
      ctx.lineTo(px + pw - Math.max(0, slant), py + ph);
      ctx.lineTo(px - Math.min(0, slant), py + ph);
      ctx.closePath();

      ctx.save();
      ctx.clip();

      const bg = ctx.createLinearGradient(px, py, px, py + ph);
      bg.addColorStop(0, '#0f172a');
      bg.addColorStop(0.55, fighter.config.accentDark || '#1e293b');
      bg.addColorStop(1, '#090d16');
      ctx.fillStyle = bg;
      ctx.fillRect(px - 20, py, pw + 40, ph);

      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 10; i++) {
        const sy = py + ((i * 26 + t * 180) % ph);
        ctx.beginPath();
        ctx.moveTo(px - 20, sy);
        ctx.lineTo(px + pw + 20, sy + (isLeft ? -12 : 12));
        ctx.stroke();
      }

      if (img && img.width && img.height) {
        ctx.imageSmoothingEnabled = false;
        const imgAspect = img.width / img.height;
        const boxAspect = pw / ph;
        let sx = 0;
        let sy = 0;
        let sw = img.width;
        let sh = img.height;
        if (imgAspect > boxAspect) {
          sw = img.height * boxAspect;
          sx = (img.width - sw) / 2;
        } else {
          sh = img.width / boxAspect;
          sy = Math.max(0, (img.height - sh) * 0.12);
        }
        ctx.save();
        if (!isLeft) {
          ctx.translate(px + pw, py);
          ctx.scale(-1, 1);
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, pw, ph);
        } else {
          ctx.drawImage(img, sx, sy, sw, sh, px, py, pw, ph);
        }
        ctx.restore();
      }

      if (pulse > 0.05) {
        ctx.fillStyle = `rgba(255, 255, 255, ${pulse * 0.32})`;
        ctx.fillRect(px - 20, py, pw + 40, ph);
      } else if (isLosing) {
        ctx.fillStyle = `rgba(239, 68, 68, ${0.14 + 0.08 * Math.sin(t * 24)})`;
        ctx.fillRect(px - 20, py, pw + 40, ph);
      }

      ctx.fillStyle = 'rgba(6, 10, 20, 0.86)';
      ctx.fillRect(px - 20, py + ph - 34, pw + 40, 34);
      ctx.fillStyle = accent;
      ctx.fillRect(px - 20, py + ph - 34, pw + 40, 3);
      ctx.font = 'italic 900 14px "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(fighter.config.name, px + pw / 2, py + ph - 12);

      ctx.restore(); // end clip

      ctx.shadowColor = isLosing ? '#ef4444' : (pulse > 0.1 ? '#fef08a' : accent);
      ctx.shadowBlur = 16 + pulse * 14;
      ctx.strokeStyle = pulse > 0.1 ? '#fef08a' : accent;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.restore();
    };

    drawClashPortrait(this.p1, true, sc.p1Pulse, sc.p1Score < sc.p2Score);
    drawClashPortrait(this.p2, false, sc.p2Pulse, sc.p2Score < sc.p1Score);

    // 4. Title + Round / Speed Banner
    const isSuddenDeath = sc.round > 5;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'italic 900 30px "Arial Black", Impact, sans-serif';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#090d16';
    ctx.shadowColor = isSuddenDeath ? '#ef4444' : '#f97316';
    ctx.shadowBlur = 22;
    const titleText = isSuddenDeath ? '⚡ MORTE SÚBITA! ⚡' : '⚡ SUPER CLASH! ⚡';
    ctx.strokeText(titleText, this.width / 2, 74);
    ctx.fillStyle = isSuddenDeath ? '#fca5a5' : '#fde047';
    ctx.fillText(titleText, this.width / 2, 74);

    ctx.shadowBlur = 0;
    ctx.font = 'bold 12px monospace';
    ctx.lineWidth = 4;
    const speedMult = (sc.speed / 2.75).toFixed(2);
    const subText = `VOLTA ${Math.min(sc.round, sc.maxRounds)}/${sc.maxRounds}  •  VELOCIDADE ${speedMult}x  •  PERDEDOR TOMA SUPER +50% DANO!`;
    ctx.strokeText(subText, this.width / 2, 96);
    ctx.fillStyle = '#fef3c7';
    ctx.fillText(subText, this.width / 2, 96);
    ctx.restore();

    // 5. Perspective-aware Enemy (top) & Player (bottom) Fist / Red-X Trays
    const clashFx = this.assets && this.assets.clashFx;
    const fxImg = clashFx && clashFx.img;
    const fxFrames = clashFx && (clashFx.frames || (clashFx.data && clashFx.data.frames));

    const localIsP2 = this.netRole === 'guest';
    const topHits = localIsP2 ? sc.p1Hits : sc.p2Hits;
    const bottomHits = localIsP2 ? sc.p2Hits : sc.p1Hits;
    const topScore = localIsP2 ? sc.p1Score : sc.p2Score;
    const bottomScore = localIsP2 ? sc.p2Score : sc.p1Score;
    const topPulse = localIsP2 ? sc.p1Pulse : sc.p2Pulse;
    const bottomPulse = localIsP2 ? sc.p2Pulse : sc.p1Pulse;
    const topName = localIsP2 ? this.p1.config.name : this.p2.config.name;
    const bottomName = localIsP2 ? this.p2.config.name : this.p1.config.name;
    const topColor = localIsP2 ? '#38bdf8' : '#f87171';
    const bottomColor = localIsP2 ? '#f87171' : '#38bdf8';

    const drawHitTray = (centerY, hits, score, pulse, label, accentColor, isTop) => {
      const slotCount = Math.max(sc.maxRounds, hits.length);
      const slotStep = 48;
      const trayW = Math.min(486, Math.max(310, slotCount * slotStep + 132));
      const trayH = 48;
      const trayX = (this.width - trayW) / 2;
      const trayY = centerY - trayH / 2;

      ctx.save();
      // Dark feathered ribbon background
      const barGrad = ctx.createLinearGradient(trayX, centerY, trayX + trayW, centerY);
      barGrad.addColorStop(0, 'rgba(6, 10, 20, 0.15)');
      barGrad.addColorStop(0.12, 'rgba(8, 12, 24, 0.88)');
      barGrad.addColorStop(0.88, 'rgba(8, 12, 24, 0.88)');
      barGrad.addColorStop(1, 'rgba(6, 10, 20, 0.15)');
      ctx.fillStyle = barGrad;
      ctx.beginPath();
      ctx.roundRect(trayX, trayY, trayW, trayH, 10);
      ctx.fill();

      ctx.strokeStyle = pulse > 0.15 ? '#fde047' : 'rgba(255, 255, 255, 0.18)';
      ctx.lineWidth = pulse > 0.15 ? 2.5 : 1.5;
      ctx.stroke();

      // Side tag & score
      ctx.font = 'italic 900 11px "Arial Black", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = accentColor;
      const roleTag = isTop ? 'RIVAL' : 'VOCÊ';
      ctx.fillText(roleTag, trayX + 14, centerY - 8);
      ctx.font = 'bold 11px monospace';
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(label.slice(0, 9), trayX + 14, centerY + 8);

      ctx.textAlign = 'right';
      ctx.font = 'italic 900 16px "Arial Black", sans-serif';
      ctx.fillStyle = '#fde047';
      ctx.fillText(`${score}`, trayX + trayW - 14, centerY - 4);
      ctx.font = 'bold 9px monospace';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('PTS', trayX + trayW - 14, centerY + 11);

      // Fist / X slots centered in the tray
      const startX = this.width / 2 - ((slotCount - 1) * slotStep) / 2;
      for (let i = 0; i < slotCount; i++) {
        const sx = startX + i * slotStep;
        const tier = hits[i];
        const isLatest = i === hits.length - 1 && pulse > 0.05;
        const popScale = isLatest ? 1 + pulse * 0.28 : 1;

        // Subtle empty socket
        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.strokeStyle = tier ? 'rgba(255, 255, 255, 0.24)' : 'rgba(148, 163, 184, 0.22)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(sx, centerY, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (tier === 'miss') {
          // Glowing red X for a miss
          ctx.translate(sx, centerY);
          ctx.scale(popScale, popScale);
          ctx.strokeStyle = '#090d16';
          ctx.lineWidth = 8;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-10, -10);
          ctx.lineTo(10, 10);
          ctx.moveTo(10, -10);
          ctx.lineTo(-10, 10);
          ctx.stroke();

          ctx.shadowColor = '#ef4444';
          ctx.shadowBlur = 12;
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.moveTo(-10, -10);
          ctx.lineTo(10, 10);
          ctx.moveTo(10, -10);
          ctx.lineTo(-10, 10);
          ctx.stroke();
        } else if (tier) {
          const frameKey = `fist_${tier}`;
          const f = fxFrames && fxFrames[frameKey];
          ctx.translate(sx, centerY);
          ctx.scale(popScale, popScale);
          if (fxImg && f) {
            ctx.imageSmoothingEnabled = false;
            const drawSize = 44;
            const aspect = f.w / f.h;
            const dw = aspect >= 1 ? drawSize : drawSize * aspect;
            const dh = aspect >= 1 ? drawSize / aspect : drawSize;
            ctx.drawImage(fxImg, f.x, f.y, f.w, f.h, -dw / 2, -dh / 2, dw, dh);
          } else {
            const fallbackColors = { red: '#ef4444', yellow: '#facc15', green: '#22c55e', blue: '#38bdf8' };
            ctx.fillStyle = fallbackColors[tier] || '#fde047';
            ctx.beginPath();
            ctx.arc(0, 0, 12, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      }
      ctx.restore();
    };

    // Enemy tray ABOVE the roulette, Player tray BELOW the roulette
    drawHitTray(132, topHits, topScore, topPulse, topName, topColor, true);
    drawHitTray(434, bottomHits, bottomScore, bottomPulse, bottomName, bottomColor, false);

    // 6. Central Reflex Roulette Wheel + Colored Hit-Zone Arcs + Spinning Pointer
    const wheelX = this.width / 2;
    const wheelY = 282;
    const wf = fxFrames && fxFrames.wheel;
    const pf = fxFrames && fxFrames.pointer;
    const wheelScale = 0.88;
    const rIn = (wf ? wf.innerR : 85.4) * wheelScale;
    const rOut = (wf ? wf.outerR : 97.9) * wheelScale;
    const rMid = (rIn + rOut) * 0.5;
    const trackThickness = rOut - rIn;

    ctx.save();
    // Subtle dark backing aura behind roulette
    const wheelGlow = ctx.createRadialGradient(wheelX, wheelY, rIn * 0.4, wheelX, wheelY, rOut * 1.45);
    wheelGlow.addColorStop(0, 'rgba(15, 23, 42, 0.72)');
    wheelGlow.addColorStop(0.7, 'rgba(249, 115, 22, 0.22)');
    wheelGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = wheelGlow;
    ctx.beginPath();
    ctx.arc(wheelX, wheelY, rOut * 1.45, 0, Math.PI * 2);
    ctx.fill();

    // Draw wheel sprite
    if (fxImg && wf) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        fxImg,
        wf.x, wf.y, wf.w, wf.h,
        wheelX - wf.cx * wheelScale,
        wheelY - wf.cy * wheelScale,
        wf.w * wheelScale,
        wf.h * wheelScale
      );
    } else {
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = trackThickness + 6;
      ctx.beginPath();
      ctx.arc(wheelX, wheelY, rMid, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Draw the 4 colored hit zones along the circular track (red > yellow > green > blue)
    const tiers = this._getClashZoneTiers();
    let segStart = sc.zoneStart;
    for (let i = 0; i < tiers.length; i++) {
      const z = tiers[i];
      const segEnd = segStart + z.span;
      const zFrame = fxFrames && fxFrames[`zone_${z.tier}`];

      ctx.save();
      // Clip to the annular ring sector for this tier
      ctx.beginPath();
      ctx.arc(wheelX, wheelY, rOut + 1.5, segStart, segEnd, false);
      ctx.arc(wheelX, wheelY, rIn - 1.5, segEnd, segStart, true);
      ctx.closePath();
      ctx.clip();

      // Base glowing color fill
      ctx.fillStyle = z.color;
      ctx.fillRect(wheelX - rOut - 4, wheelY - rOut - 4, (rOut + 4) * 2, (rOut + 4) * 2);

      // Stamp the pixel-art zone rectangle sprite tangentially along the arc
      if (fxImg && zFrame) {
        ctx.imageSmoothingEnabled = false;
        const steps = 3;
        const stepAng = z.span / steps;
        const tileLen = rMid * stepAng + 3;
        const tileH = trackThickness + 5;
        for (let s = 0; s < steps; s++) {
          const midA = segStart + (s + 0.5) * stepAng;
          ctx.save();
          ctx.translate(wheelX + Math.cos(midA) * rMid, wheelY + Math.sin(midA) * rMid);
          ctx.rotate(midA + Math.PI / 2);
          ctx.drawImage(fxImg, zFrame.x, zFrame.y, zFrame.w, zFrame.h, -tileLen / 2, -tileH / 2, tileLen, tileH);
          ctx.restore();
        }
      }

      // Highlight pulse on the strongest (red) zone
      if (z.tier === 'red') {
        ctx.fillStyle = `rgba(255, 255, 255, ${0.18 + 0.14 * Math.sin(t * 22)})`;
        ctx.fillRect(wheelX - rOut - 4, wheelY - rOut - 4, (rOut + 4) * 2, (rOut + 4) * 2);
      }
      ctx.restore();

      // Crisp dark divider between zones
      ctx.save();
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(wheelX + Math.cos(segStart) * (rIn - 1), wheelY + Math.sin(segStart) * (rIn - 1));
      ctx.lineTo(wheelX + Math.cos(segStart) * (rOut + 1), wheelY + Math.sin(segStart) * (rOut + 1));
      ctx.stroke();
      ctx.restore();

      segStart = segEnd;
    }

    // Closing divider at the end of the blue zone
    ctx.save();
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(wheelX + Math.cos(segStart) * (rIn - 1), wheelY + Math.sin(segStart) * (rIn - 1));
    ctx.lineTo(wheelX + Math.cos(segStart) * (rOut + 1), wheelY + Math.sin(segStart) * (rOut + 1));
    ctx.stroke();
    ctx.restore();

    // Draw spinning pointer sprite anchored at wheel center
    ctx.save();
    ctx.translate(wheelX, wheelY);
    ctx.rotate(sc.angle);
    if (fxImg && pf) {
      ctx.imageSmoothingEnabled = false;
      const ptrScale = (rOut + 9) / (pf.w - pf.pivotX);
      ctx.shadowColor = '#fde047';
      ctx.shadowBlur = 10;
      ctx.drawImage(
        fxImg,
        pf.x, pf.y, pf.w, pf.h,
        -pf.pivotX * ptrScale,
        -pf.pivotY * ptrScale,
        pf.w * ptrScale,
        pf.h * ptrScale
      );
    } else {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(rOut + 6, 0);
      ctx.stroke();
    }
    ctx.restore();

    // Center feedback badge showing the latest local hit tier briefly
    const localLastTier = bottomHits.length > 0 ? bottomHits[bottomHits.length - 1] : null;
    if (localLastTier && bottomPulse > 0.08) {
      const tierInfo = tiers.find((z) => z.tier === localLastTier) || { label: 'ERROU!', color: '#ef4444' };
      ctx.save();
      ctx.globalAlpha = Math.min(1, bottomPulse * 1.4);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'italic 900 18px "Arial Black", Impact, sans-serif';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#090d16';
      ctx.strokeText(tierInfo.label, wheelX, wheelY);
      ctx.fillStyle = tierInfo.color;
      ctx.fillText(tierInfo.label, wheelX, wheelY);
      ctx.restore();
    }
    ctx.restore();

    // 7. Bottom Controls & Tier Legend
    const showDualPC = !this.netRole && !this.ai && this.mode !== 'training';
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'italic 900 15px "Arial Black", sans-serif';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#090d16';
    let promptText = 'CLIQUE NA TELA  ou  APERTE [O] / [ESPAÇO] NA ZONA COLORIDA!';
    if (showDualPC) {
      promptText = 'P1: [O] / [ESPAÇO]   •   P2: [6] / [ENTER]   (ACERTE A ZONA!)';
    } else if (this.touchActive) {
      promptText = 'TOQUE NO BOTÃO OU NA TELA QUANDO O PONTEIRO PASSAR NA ZONA!';
    }
    ctx.strokeText(promptText, this.width / 2, 482);
    ctx.fillStyle = '#fde047';
    ctx.fillText(promptText, this.width / 2, 482);

    ctx.font = 'bold 11px monospace';
    ctx.lineWidth = 3;
    const legend = 'VERMELHO 4pt  >  AMARELO 3pt  >  VERDE 2pt  >  AZUL 1pt  >  FORA ✕';
    ctx.strokeText(legend, this.width / 2, 504);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(legend, this.width / 2, 504);
    ctx.restore();

    ctx.restore();
  }

  _drawHUD(ctx) {
    const padX = 24;
    const barW = 335;
    const barH = 22;
    const topY = 26;

    // Portraits
    this._drawPortrait(ctx, this.p1, padX, 14, false);
    this._drawPortrait(ctx, this.p2, this.width - padX - 58, 14, true);

    // P1 Health Bar (drains right-to-left toward center)
    const p1X = padX + 64;
    this._drawHealthBar(ctx, p1X, topY, barW, barH, this.p1, false);

    // P2 Health Bar (drains left-to-right toward center)
    const p2X = this.width - padX - 64 - barW;
    this._drawHealthBar(ctx, p2X, topY, barW, barH, this.p2, true);

    // Center Timer Box
    const tx = this.width / 2;
    ctx.save();
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = this.isBossMatch ? '#c084fc' : '#facc15';
    ctx.lineWidth = 3;
    ctx.fillRect(tx - 34, 14, 68, 48);
    ctx.strokeRect(tx - 34, 14, 68, 48);
    ctx.font = '900 30px monospace';
    ctx.textAlign = 'center';
    const isSandbox = this.mode === 'training' || this.mode === 'tutorial';
    ctx.fillStyle = isSandbox ? '#38bdf8' : (this.roundTime <= 15 ? '#ef4444' : '#fef08a');
    const timerTxt = isSandbox ? '∞' : String(Math.ceil(this.roundTime)).padStart(2, '0');
    ctx.fillText(timerTxt, tx, 49);

    if (this.mode === 'arcade' && this.arcadeStage > 0) {
      ctx.font = 'bold 11px monospace';
      ctx.fillStyle = this.isBossMatch ? '#e879f9' : '#facc15';
      ctx.fillText(this.isBossMatch ? '★ BOSS FINAL ★' : `TORRE ${this.arcadeStage}/${this.arcadeTotal}`, tx, 76);
    } else if (this.mode === 'tutorial') {
      ctx.font = 'bold 11px monospace';
      ctx.fillStyle = '#4ade80';
      ctx.fillText('TUTORIAL', tx, 76);
    } else if (this.mode === 'training') {
      ctx.font = 'bold 11px monospace';
      ctx.fillStyle = '#38bdf8';
      ctx.fillText('MODO TREINO', tx, 76);
    } else if (this.mode === 'team3v3') {
      ctx.font = 'bold 11px monospace';
      ctx.fillStyle = '#fb923c';
      ctx.fillText('TIME 3v3', tx, 76);
    }
    ctx.restore();

    // Names & Win Orbs (or Team 3v3 Roster Pips)
    ctx.font = 'bold 13px monospace';
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    ctx.fillText(this.p1.config.name, p1X, topY + barH + 22);
    if (this.mode === 'team3v3' && this.p1Team) {
      this._drawTeamPips(ctx, p1X + barW - 76, topY + barH + 9, this.p1Team, this.p1TeamIdx, false);
    } else if (!isSandbox) {
      this._drawWinOrbs(ctx, p1X + barW - 34, topY + barH + 17, this.p1.wins);
    }

    ctx.fillStyle = this.p2.isBoss ? '#e879f9' : '#f8fafc';
    ctx.textAlign = 'right';
    ctx.fillText(this.p2.isBoss ? `★ ${this.p2.config.name} (BOSS)` : this.p2.config.name, p2X + barW, topY + barH + 22);
    if (this.mode === 'team3v3' && this.p2Team) {
      this._drawTeamPips(ctx, p2X + 4, topY + barH + 9, this.p2Team, this.p2TeamIdx, true);
    } else if (!isSandbox) {
      this._drawWinOrbs(ctx, p2X + 12, topY + barH + 17, this.p2.wins);
    }

    // Substitution Escape Charges (3 mini smoke icons right below each player's health bar)
    this._drawSubCharges(ctx, p1X, topY + barH + 29, this.p1, false);
    this._drawSubCharges(ctx, p2X + barW, topY + barH + 29, this.p2, true);

    // KOF Power Gauges at bottom
    this._drawPowerBar(ctx, 28, this.height - 34, 240, 14, this.p1, false);
    this._drawPowerBar(ctx, this.width - 28 - 240, this.height - 34, 240, 14, this.p2, true);

    // Steroid buff / FAKE NATTY debuff live countdown pills under HP bars
    const drawSteroidBadge = (f, x, align) => {
      if (!f || (f.steroidBuffTimer <= 0 && f.steroidDebuffTimer <= 0)) return;
      const isBuff = f.steroidBuffTimer > 0;
      const secs = Math.ceil(isBuff ? f.steroidBuffTimer : f.steroidDebuffTimer);
      const text = isBuff ? `💉 BUFF ${secs}s (+25%)` : `💀 FAKE NATTY ${secs}s (-30%)`;
      ctx.save();
      ctx.font = 'bold 12px monospace';
      const tw = ctx.measureText(text).width + 14;
      const bx = align === 'left' ? x : x - tw;
      const by = 92;
      ctx.fillStyle = isBuff ? 'rgba(185, 28, 28, 0.88)' : 'rgba(107, 33, 168, 0.88)';
      ctx.strokeStyle = isBuff ? '#fca5a5' : '#e879f9';
      ctx.lineWidth = 1.5;
      ctx.fillRect(bx, by, tw, 18);
      ctx.strokeRect(bx, by, tw, 18);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.fillText(text, bx + 7, by + 13);
      ctx.restore();
    };
    drawSteroidBadge(this.p1, 92, 'left');
    drawSteroidBadge(this.p2, this.width - 92, 'right');

    // Online Ping badge at bottom-center
    if (this.netRole) {
      ctx.save();
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = this.netPingMs > 140 ? '#f97316' : '#4ade80';
      const roleTag = this.netRole === 'host' ? 'HOST (P1)' : 'GUEST (P2)';
      ctx.fillText(`● ONLINE ${roleTag} · PING ${this.netPingMs || '--'}ms`, this.width / 2, this.height - 16);
      ctx.restore();
    }

    // Combo counters
    if (this.p1.comboCount >= 2) {
      this._drawCombo(ctx, 50, 138, this.p1.comboCount, this.p1.config.accent, 'left');
    }
    if (this.p2.comboCount >= 2) {
      this._drawCombo(ctx, this.width - 50, 138, this.p2.comboCount, this.p2.config.accent, 'right');
    }
  }

  _drawSubCharges(ctx, x, y, fighter, alignRight) {
    const maxC = fighter.maxSubCharges || 3;
    const charges = Math.max(0, Math.min(maxC, fighter.subCharges ?? 0));
    const full = Math.floor(charges);
    const partial = charges - full;
    const iconSize = 21;
    const gap = 5;
    const subFx = this.assets && this.assets.subFx;
    const subImg = subFx && subFx.img;
    const hudKey = (subFx && subFx.data && subFx.data.hudIcon) || 'smoke_2';
    const f = subFx && subFx.data && subFx.data.frames && subFx.data.frames[hudKey];

    ctx.save();
    for (let i = 0; i < maxC; i++) {
      const ix = alignRight
        ? x - (i + 1) * iconSize - i * gap
        : x + i * (iconSize + gap);
      const isFull = i < full;
      const isCharging = i === full && partial > 0.02;

      // Subtle dark circular backing behind each mini smoke icon
      ctx.fillStyle = isFull ? 'rgba(15, 23, 42, 0.72)' : 'rgba(15, 23, 42, 0.45)';
      ctx.beginPath();
      ctx.arc(ix + iconSize * 0.5, y + iconSize * 0.5, iconSize * 0.5 + 1.5, 0, Math.PI * 2);
      ctx.fill();

      if (subImg && f) {
        ctx.imageSmoothingEnabled = false;
        // Base dimmed silhouette
        ctx.save();
        ctx.globalAlpha = isFull ? 1 : 0.22;
        if (isFull) {
          ctx.shadowColor = '#e2e8f0';
          ctx.shadowBlur = 6;
        }
        ctx.drawImage(subImg, f.x, f.y, f.w, f.h, ix, y, iconSize, iconSize);
        ctx.restore();

        // Bottom-to-top clipped bright fill showing recharge progress
        if (isCharging) {
          ctx.save();
          const fillH = iconSize * partial;
          ctx.beginPath();
          ctx.rect(ix, y + iconSize - fillH, iconSize, fillH);
          ctx.clip();
          ctx.globalAlpha = 0.85;
          ctx.drawImage(subImg, f.x, f.y, f.w, f.h, ix, y, iconSize, iconSize);
          ctx.restore();
        }
      } else {
        ctx.fillStyle = isFull ? '#f8fafc' : 'rgba(148, 163, 184, 0.28)';
        ctx.beginPath();
        ctx.arc(ix + iconSize * 0.5, y + iconSize * 0.5, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  _drawTeamPips(ctx, x, y, team, activeIdx, flip) {
    const size = 22;
    const gap = 4;
    for (let i = 0; i < team.length; i++) {
      const idx = flip ? (team.length - 1 - i) : i;
      const px = x + i * (size + gap);
      const cfg = team[idx];
      const img = this.assets.portraits[cfg.id];
      const eliminated = idx < activeIdx;
      const active = idx === activeIdx;
      ctx.save();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(px, y, size, size);
      if (img) {
        if (eliminated) ctx.globalAlpha = 0.3;
        ctx.drawImage(img, px + 1, y + 1, size - 2, size - 2);
        ctx.globalAlpha = 1;
      }
      ctx.strokeStyle = active ? '#facc15' : (eliminated ? '#ef4444' : '#475569');
      ctx.lineWidth = active ? 2 : 1;
      ctx.strokeRect(px, y, size, size);
      if (eliminated) {
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px + 3, y + 3); ctx.lineTo(px + size - 3, y + size - 3);
        ctx.moveTo(px + size - 3, y + 3); ctx.lineTo(px + 3, y + size - 3);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawPortrait(ctx, fighter, x, y, flip) {
    const img = this.assets.portraits[fighter.config.id];
    ctx.save();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x, y, 58, 58);
    if (img) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 2, y + 2, 54, 54);
      ctx.clip();
      if (flip) {
        ctx.translate(x + 58, y);
        ctx.scale(-1, 1);
        ctx.drawImage(img, 2, 2, 54, 54);
      } else {
        ctx.drawImage(img, x + 2, y + 2, 54, 54);
      }
      ctx.restore();
    }
    const altInfo = fighter.isAltPalette ? getAltPaletteInfo(fighter.config.id) : null;
    ctx.strokeStyle = fighter.isBoss ? '#c084fc' : (altInfo ? altInfo.color : fighter.config.accent);
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x, y, 58, 58);

    if (altInfo) {
      ctx.fillStyle = altInfo.color;
      ctx.fillRect(x + 2, y + 43, 24, 13);
      ctx.font = '900 9px monospace';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('2P', x + 14, y + 50);
    }

    const cls = getFighterClass(fighter.config);
    ctx.fillStyle = 'rgba(9, 13, 22, 0.92)';
    ctx.fillRect(x, y + 60, 58, 15);
    ctx.strokeStyle = cls.color;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.5, y + 60.5, 57, 14);
    ctx.font = 'bold 9.5px monospace';
    ctx.fillStyle = cls.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cls.label, x + 29, y + 68);
    ctx.restore();
  }

  _drawHealthBar(ctx, x, y, w, h, fighter, flip) {
    const pct = Math.max(0, fighter.hp / fighter.maxHp);
    const dispPct = Math.max(0, fighter.displayHp / fighter.maxHp);

    ctx.save();
    ctx.fillStyle = '#1e1b2e';
    ctx.fillRect(x, y, w, h);

    // Red damage-trail bar
    ctx.fillStyle = '#dc2626';
    if (!flip) {
      ctx.fillRect(x + w * (1 - dispPct), y + 2, w * dispPct, h - 4);
    } else {
      ctx.fillRect(x, y + 2, w * dispPct, h - 4);
    }

    // Active golden-green KOF HP bar
    const grad = ctx.createLinearGradient(0, y, 0, y + h);
    if (pct < 0.25) {
      grad.addColorStop(0, '#f97316');
      grad.addColorStop(1, '#b91c1c');
    } else {
      grad.addColorStop(0, '#fde047');
      grad.addColorStop(1, '#22c55e');
    }
    ctx.fillStyle = grad;
    if (!flip) {
      ctx.fillRect(x + w * (1 - pct), y + 2, w * pct, h - 4);
    } else {
      ctx.fillRect(x, y + 2, w * pct, h - 4);
    }

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);

    // Guard Crush thin gauge right below the HP bar
    const gPct = Math.max(0, Math.min(1, (fighter.guardMeter || 0) / (fighter.maxGuard || 100)));
    const gy = y + h + 3;
    const gh = 5;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(x, gy, w, gh);
    if (gPct > 0.01) {
      ctx.fillStyle = gPct >= 0.75 ? '#f43f5e' : gPct >= 0.45 ? '#f97316' : '#38bdf8';
      const gw = (w - 2) * gPct;
      if (!flip) {
        ctx.fillRect(x + w - 1 - gw, gy + 1, gw, gh - 2);
      } else {
        ctx.fillRect(x + 1, gy + 1, gw, gh - 2);
      }
    }
    ctx.strokeStyle = gPct >= 0.75 ? '#f43f5e' : '#334155';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, gy, w, gh);
    ctx.restore();
  }

  _drawWinOrbs(ctx, x, y, wins) {
    for (let i = 0; i < 2; i++) {
      ctx.beginPath();
      ctx.arc(x + i * 18, y, 6, 0, Math.PI * 2);
      ctx.fillStyle = i < wins ? '#facc15' : '#1e293b';
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  _drawPowerBar(ctx, x, y, w, h, fighter, flip) {
    const stocks = Math.floor(fighter.power / 100);
    const rem = (fighter.power % 100) / 100;
    const fillPct = stocks >= 3 ? 1 : rem;
    const inMax = fighter.maxModeTimer > 0;

    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.fillRect(x, y, w, h);

    const grad = ctx.createLinearGradient(x, y, x + w, y);
    const supremeReady = stocks >= 3 && !inMax;
    if (inMax) {
      grad.addColorStop(0, '#dc2626');
      grad.addColorStop(1, '#f97316');
    } else if (supremeReady) {
      const shimmer = 0.5 + 0.5 * Math.sin(this.time * 8);
      grad.addColorStop(0, '#b45309');
      grad.addColorStop(0.35 + shimmer * 0.18, '#fde047');
      grad.addColorStop(0.7, '#f59e0b');
      grad.addColorStop(1, '#fef08a');
    } else {
      grad.addColorStop(0, '#0284c7');
      grad.addColorStop(1, stocks >= 1 ? '#38bdf8' : '#0369a1');
    }
    ctx.fillStyle = grad;
    if (supremeReady) {
      ctx.shadowColor = '#facc15';
      ctx.shadowBlur = 10 + Math.sin(this.time * 8) * 5;
    }
    const barRatio = inMax ? Math.max(0, fighter.maxModeTimer / 8.0) : fillPct;
    if (!flip) {
      ctx.fillRect(x + 2, y + 2, (w - 4) * barRatio, h - 4);
    } else {
      const fw = (w - 4) * barRatio;
      ctx.fillRect(x + w - 2 - fw, y + 2, fw, h - 4);
    }
    ctx.shadowBlur = 0;

    ctx.strokeStyle = inMax ? '#fb923c' : (supremeReady ? '#fde047' : (stocks >= 1 ? '#38bdf8' : '#475569'));
    ctx.lineWidth = supremeReady ? 2.5 : 2;
    ctx.strokeRect(x, y, w, h);

    ctx.font = 'bold 12px monospace';
    ctx.fillStyle = inMax ? '#fb923c' : (supremeReady ? '#fde047' : (fighter.powerUpTimer > 0 ? '#fde047' : (stocks >= 1 ? '#fde047' : '#94a3b8')));
    ctx.textAlign = flip ? 'right' : 'left';
    const baseLabel = supremeReady
      ? `★ SUPREMO PRONTO! [→↓→+K] ★`
      : (stocks >= 1 ? `POWER MAX x${stocks} [SUPER / MAX!]` : `POWER ${Math.floor(fighter.power)}%`);
    let label = baseLabel;
    if (inMax) {
      label = `🔥 MAX MODE +20% (${Math.ceil(fighter.maxModeTimer)}s) [x${stocks}]`;
    } else if (fighter.powerUpTimer > 0) {
      label = `★ POWER UP +30% (${Math.ceil(fighter.powerUpTimer)}s) ★`;
    }
    ctx.fillText(label, flip ? x + w : x, y - 6);
    ctx.restore();
  }

  _drawCombo(ctx, x, y, count, color, align) {
    ctx.save();
    ctx.textAlign = align;
    ctx.font = 'italic 900 32px "Arial Black", sans-serif';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#090d16';
    ctx.strokeText(`${count} HITS!`, x, y);
    ctx.fillStyle = color;
    ctx.fillText(`${count} HITS!`, x, y);
    ctx.restore();
  }
}
