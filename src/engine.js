// Core KOF Fighting Game Engine: Round flow, Hitboxes, Projectiles, Particles, Camera, HUD
import { Fighter } from './fighter.js?v=64';
import { getFighterClass } from './roster.js?v=67';
import { FighterAI } from './ai.js?v=57';
import { STAGES, drawStageBackground } from './stage.js';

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
      if (e.code === 'KeyR' && this.running && this.mode === 'training') {
        this.resetTrainingPositions();
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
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
    this._queuedTouchClashTaps = 0;
    this._notifySuperClashState();
    this.spawnFloatingText(640, -140, 'POSIÇÕES RESETADAS', '#38bdf8');
  }

  _createFighter(slot, cfg, startX, facing, isBoss = false, hpMult = 1.0, dmgMult = 1.0) {
    const sp = this.assets.sprites[cfg.id];
    const f = new Fighter(slot, cfg, sp.data, sp.img, startX, facing);
    f.isBoss = Boolean(isBoss);
    f.hpMult = isBoss ? Math.max(2.0, hpMult) : hpMult;
    f.dmgMult = isBoss ? Math.max(2.0, dmgMult) : dmgMult;
    if (f.hpMult !== 1.0 || f.isBoss) {
      f.reset(startX, facing);
    }
    return f;
  }

  startMatch({
    p1Config,
    p2Config,
    p1TeamConfigs = null,
    p2TeamConfigs = null,
    teamOpponent = 'cpu',
    mode = 'cpu',
    difficulty = 'normal',
    stageIndex = 'auto',
    brutalEnabled = true,
    arcadeStage = 0,
    arcadeTotal = 0,
    isBoss = false,
    enemyHpMult = 1.0,
    enemyDmgMult = 1.0,
    showHitboxes = false,
    dummyMode = 'stand',
    netRole = null,
    netSend = null,
  }) {
    this.mode = mode;
    this.difficulty = difficulty;
    this.teamOpponent = teamOpponent;
    this.brutalEnabled = brutalEnabled;
    this.showHitboxes = showHitboxes;
    this.dummyMode = dummyMode;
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
    this._guestMatchEndSent = false;

    if (netRole === 'host') {
      const SYNC_SFX = new Set([
        'hitLight', 'hitHeavy', 'block', 'parry', 'whoosh', 'special', 'superFlash',
        'ko', 'visceralExplosion', 'win', 'roundStart', 'dash', 'jump',
        'maxMode', 'guardCrush', 'guardCancel', 'clash', 'throwImpact', 'wallBounce', 'counterHit', 'superClashFinish', 'electricShock',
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

    if (stageIndex === 'auto') {
      this.stage = STAGES.find((s) => s.fighterId === activeP2.id) || STAGES[0];
    } else {
      this.stage = STAGES[Number(stageIndex) % STAGES.length] || STAGES[0];
    }

    const useAI = !netRole && (mode === 'cpu' || mode === 'arcade' || (mode === 'team3v3' && teamOpponent === 'cpu'));
    this.ai = useAI ? new FighterAI(difficulty) : (mode === 'training' ? new FighterAI('normal') : null);

    this.p1 = this._createFighter(1, activeP1, 420, 1, false, 1.0, 1.0);
    this.p2 = this._createFighter(2, activeP2, 860, -1, isBoss, enemyHpMult, enemyDmgMult);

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
      this.p1.reset(420, 1);
      this.p2.reset(860, -1);
    }

    if (this.mode === 'training') {
      this.p1.power = 300;
      this.p2.power = 300;
    }

    this.particles = [];
    this.projectiles = [];
    this.floatingTexts = [];
    this.groundWaves = [];
    this.groundRemains = [];
    this.superClash = null;
    this._queuedTouchClashTaps = 0;
    this._notifySuperClashState();
    this.counterFlash = 0;
    this.dramaticKoTimer = 0;
    this.dramaticZoom = 1;
    this.roundTime = 99;

    if (this.mode === 'training') {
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
    this.audio.superFlash();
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
    if (this.mode === 'training') {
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
    const active = Boolean(this.superClash);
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

  _readP1Input() {
    const k = this.keys;
    const t = this.touchInput;
    return {
      left:     k.has('KeyA') || Boolean(t.left),
      right:    k.has('KeyD') || Boolean(t.right),
      up:       k.has('KeyW') || Boolean(t.up),
      down:     k.has('KeyS') || Boolean(t.down),
      light:    k.has('KeyJ') || k.has('KeyF') || Boolean(t.light),
      heavy:    k.has('KeyK') || k.has('KeyG') || Boolean(t.heavy),
      kick:     k.has('KeyL') || k.has('KeyH') || Boolean(t.kick),
      special1: k.has('KeyU') || k.has('KeyR') || Boolean(t.special1),
      special2: k.has('KeyI') || k.has('KeyT') || Boolean(t.special2),
      super:    k.has('KeyO') || k.has('KeyY') || k.has('Space') || Boolean(t.super),
      maxMode:  k.has('KeyQ') || Boolean(t.maxMode),
      throw:    k.has('KeyE') || Boolean(t.throw),
    };
  }

  _readP2Input() {
    const k = this.keys;
    return {
      left:     k.has('ArrowLeft'),
      right:    k.has('ArrowRight'),
      up:       k.has('ArrowUp'),
      down:     k.has('ArrowDown'),
      light:    k.has('Numpad1') || k.has('Digit1'),
      heavy:    k.has('Numpad2') || k.has('Digit2'),
      kick:     k.has('Numpad3') || k.has('Digit3'),
      special1: k.has('Numpad4') || k.has('Digit4'),
      special2: k.has('Numpad5') || k.has('Digit5'),
      super:    k.has('Numpad6') || k.has('Digit6') || k.has('Enter'),
      maxMode:  k.has('Numpad7') || k.has('Digit7'),
      throw:    k.has('Numpad8') || k.has('Digit8'),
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
    } else if (this.phase === 'ko') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 1.2) {
        if (this.p1.hp > 0 && this.p2.hp <= 0) { this.p1.state = 'win'; this.p1.setAnim('win'); }
        if (this.p2.hp > 0 && this.p1.hp <= 0) { this.p2.state = 'win'; this.p2.setAnim('win'); }
      }
      if (this.phaseTimer <= 0) {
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
          if (this.onMatchEnd) this.onMatchEnd(winner, { p1Won, mode: this.mode, isBossMatch: this.isBossMatch });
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
      pu: Math.round(f.powerUpTimer * 10) / 10,
      mm: Math.round(f.maxModeTimer * 10) / 10,
      gm: Math.round(f.guardMeter),
      cc: f.comboCount,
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
    f.powerUpTimer = d.pu;
    f.maxModeTimer = d.mm;
    f.guardMeter = d.gm;
    f.comboCount = d.cc;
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
        b: Math.round(this.superClash.balance * 1000) / 1000,
        t: Math.round(this.superClash.timer * 100) / 100,
        e: Math.round(this.superClash.elapsed * 100) / 100,
        x: Math.round(this.superClash.cx),
        y: Math.round(this.superClash.cy),
        p1: Math.round(this.superClash.p1Pulse * 10) / 10,
        p2: Math.round(this.superClash.p2Pulse * 10) / 10,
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
      balance: snap.sc.b,
      timer: snap.sc.t,
      maxTimer: 3.8,
      elapsed: snap.sc.e,
      cx: snap.sc.x,
      cy: snap.sc.y,
      p1Pulse: snap.sc.p1,
      p2Pulse: snap.sc.p2,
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
    if (this.p1Team && snap.p1.id !== this.p1.config.id) {
      const cfg = this.p1Team.find((c) => c.id === snap.p1.id);
      if (cfg) this.p1 = this._createFighter(1, cfg, snap.p1.x, snap.p1.f, false);
    }
    if (this.p2Team && snap.p2.id !== this.p2.config.id) {
      const cfg = this.p2Team.find((c) => c.id === snap.p2.id);
      if (cfg) this.p2 = this._createFighter(2, cfg, snap.p2.x, snap.p2.f, false);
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
    this.superClash = {
      balance: 0.5,
      timer: 3.8,
      maxTimer: 3.8,
      elapsed: 0,
      cx,
      cy,
      p1Taps: 0,
      p2Taps: 0,
      prevP1Super: true,
      prevP2Super: true,
      cpuTapAcc: 0,
      sparkAcc: 0,
      p1Pulse: 0,
      p2Pulse: 0,
    };
    this._notifySuperClashState();
  }

  _updateSuperClash(dt) {
    const sc = this.superClash;
    if (!sc) return;

    sc.elapsed += dt;
    sc.timer -= dt;
    sc.p1Pulse = Math.max(0, sc.p1Pulse - dt * 5.5);
    sc.p2Pulse = Math.max(0, sc.p2Pulse - dt * 5.5);
    this.shake = Math.max(this.shake, 4.5);

    // Continuous fiery sparks at clash point
    sc.sparkAcc += dt;
    if (sc.sparkAcc >= 0.065) {
      sc.sparkAcc = 0;
      const frontX = this.p1.x + (this.p2.x - this.p1.x) * sc.balance;
      this.spawnSparks(frontX, sc.cy, Math.random() < 0.5 ? '#f97316' : '#fde047', 7, false);
    }

    // Read both players' SUPER button presses (rising edge only so holding doesn't auto-mash)
    const in1 = this._readP1Input();
    let in2 = {};
    const isCPU = Boolean(this.ai && this.netRole !== 'host' && (this.mode !== 'training' || this.dummyMode === 'cpu'));
    if (this.netRole === 'host') {
      in2 = this.remoteInput || {};
    } else if (!isCPU) {
      in2 = this._readP2Input();
    }

    const tapPower = 0.056;
    const touchTaps = this._queuedTouchClashTaps;
    this._queuedTouchClashTaps = 0;
    const p1Hits = Math.min(4, ((in1.super && !sc.prevP1Super) ? 1 : 0) + touchTaps);

    for (let h = 0; h < p1Hits; h++) {
      sc.balance = Math.min(1, sc.balance + tapPower);
      sc.p1Taps += 1;
      sc.p1Pulse = 1.0;
      this.shake = Math.max(this.shake, 9);
      this.audio.hitLight();
      this.spawnSparks(sc.cx, sc.cy, this.p1.config.accent || '#38bdf8', 10, false);
    }

    if (!isCPU && in2.super && !sc.prevP2Super) {
      sc.balance = Math.max(0, sc.balance - tapPower);
      sc.p2Taps += 1;
      sc.p2Pulse = 1.0;
      this.shake = Math.max(this.shake, 9);
      this.audio.hitLight();
      this.spawnSparks(sc.cx, sc.cy, this.p2.config.accent || '#ef4444', 10, false);
    }

    if (isCPU) {
      // Dynamic CPU mashing speed scaled by difficulty (exciting & beatable!)
      const baseRate = this.difficulty === 'hard' ? 7.6 : (this.difficulty === 'easy' ? 4.6 : 6.2);
      const bossBonus = this.isBossMatch ? 0.7 : 0;
      sc.cpuTapAcc += dt * (baseRate + bossBonus) * (0.8 + Math.random() * 0.4);
      while (sc.cpuTapAcc >= 1) {
        sc.cpuTapAcc -= 1;
        sc.balance = Math.max(0, sc.balance - tapPower);
        sc.p2Taps += 1;
        sc.p2Pulse = 1.0;
        this.shake = Math.max(this.shake, 8);
        this.audio.hitLight();
        this.spawnSparks(sc.cx, sc.cy, this.p2.config.accent || '#ef4444', 8, false);
      }
    }

    sc.prevP1Super = Boolean(in1.super);
    sc.prevP2Super = Boolean(in2.super);

    this._updateParticles(dt);

    // Check victory conditions
    let winner = null;
    if (sc.balance >= 1) {
      winner = this.p1;
    } else if (sc.balance <= 0) {
      winner = this.p2;
    } else if (sc.timer <= 0) {
      if (Math.abs(sc.balance - 0.5) < 0.002) {
        // Sudden death on exact tie!
        sc.timer = 0.5;
      } else {
        winner = sc.balance > 0.5 ? this.p1 : this.p2;
      }
    }

    if (winner) {
      const loser = winner === this.p1 ? this.p2 : this.p1;
      this._resolveSuperClash(winner, loser);
    }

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

    // Clear colliding Super projectiles so winner isn't hit by loser's leftover blast
    this.projectiles = this.projectiles.filter((p) => !(p.spec.isSuper || p.spec.piercing));

    winner.moveHasHit = true;
    winner.invulnTimer = Math.max(winner.invulnTimer, 0.55);

    // Ensure loser takes the full Super + 50% damage cleanly (cannot block or invuln-skip)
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
    if (!hb1 || !hb2) return false;
    if (!this._rectsOverlap(hb1, hb2)) return false;

    const cx = (Math.max(hb1.x, hb2.x) + Math.min(hb1.x + hb1.w, hb2.x + hb2.w)) / 2;
    const cy = (Math.max(hb1.y, hb2.y) + Math.min(hb1.y + hb1.h, hb2.y + hb2.h)) / 2;

    // Two SUPER melee moves colliding -> trigger SUPER CLASH minigame!
    if (f1.currentMove && f1.currentMove.type === 'super' && f2.currentMove && f2.currentMove.type === 'super') {
      this._startSuperClash(cx, cy);
      return true;
    }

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
      p.x += p.vx * dt;
      if (p.vy) p.y += p.vy * dt;
      if (p.spec.spin) p.angle = (p.angle || 0) + p.spec.spin * dt;
      p.life -= dt;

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

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += (pt.gravity || 420) * dt;
      if (pt.rot !== undefined && pt.vrot) pt.rot += pt.vrot * dt;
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

    this.p1.draw(ctx, this.stage.floorY);
    this.p2.draw(ctx, this.stage.floorY);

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

    drawClashPortrait(this.p1, true, sc.p1Pulse, sc.balance < 0.46);
    drawClashPortrait(this.p2, false, sc.p2Pulse, sc.balance > 0.54);

    // 4. Title + Countdown Banner
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'italic 900 34px "Arial Black", Impact, sans-serif';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#090d16';
    ctx.shadowColor = '#f97316';
    ctx.shadowBlur = 22;
    ctx.strokeText('⚡ SUPER CLASH! ⚡', this.width / 2, 112);
    ctx.fillStyle = '#fde047';
    ctx.fillText('⚡ SUPER CLASH! ⚡', this.width / 2, 112);

    ctx.shadowBlur = 0;
    ctx.font = 'bold 13px monospace';
    ctx.lineWidth = 4;
    const secStr = `${Math.max(0, sc.timer).toFixed(1)}s`;
    ctx.strokeText(`TEMPO: ${secStr}  •  PERDEDOR TOMA SUPER +50% DANO!`, this.width / 2, 136);
    ctx.fillStyle = '#fef3c7';
    ctx.fillText(`TEMPO: ${secStr}  •  PERDEDOR TOMA SUPER +50% DANO!`, this.width / 2, 136);
    ctx.restore();

    // 4.5. GIANT ANIMATED "SOCA! SOCA! SOCA!" + KEYCAP / MOBILE PROMPT
    const pulseBoost = Math.max(sc.p1Pulse, sc.p2Pulse);
    ctx.save();
    // Radiating kinetic speedlines around center
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.35)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const laneY = 186 + Math.floor(i / 2) * 24 + Math.sin(t * 28 + i) * 3;
      const len = 36 + ((t * 280 + i * 31) % 44);
      ctx.beginPath();
      ctx.moveTo(this.width / 2 + side * 235, laneY);
      ctx.lineTo(this.width / 2 + side * (235 + len), laneY);
      ctx.stroke();
    }

    const words = ['SOCA!', 'SOCA!', 'SOCA!'];
    const xOffsets = [-156, 0, 156];
    const socaColors = ['#fef08a', '#ffffff', '#fde047'];
    for (let i = 0; i < words.length; i++) {
      const phase = t * 16 + i * 1.15;
      const bounce = Math.abs(Math.sin(phase));
      const wy = 212 - bounce * 14;
      const wScale = 1 + bounce * 0.14 + pulseBoost * 0.10;
      const tilt = Math.sin(t * 14 + i * 1.7) * 0.08;

      ctx.save();
      ctx.translate(this.width / 2 + xOffsets[i], wy);
      ctx.rotate(tilt);
      ctx.scale(wScale, wScale);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'italic 900 38px "Arial Black", Impact, sans-serif';
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#090d16';
      ctx.shadowColor = i === 1 ? '#ef4444' : '#f97316';
      ctx.shadowBlur = 24;
      ctx.strokeText(words[i], 0, 0);

      const tg = ctx.createLinearGradient(0, -22, 0, 20);
      tg.addColorStop(0, '#ffffff');
      tg.addColorStop(0.45, socaColors[i]);
      tg.addColorStop(1, '#f97316');
      ctx.fillStyle = tg;
      ctx.fillText(words[i], 0, 0);
      ctx.restore();
    }
    ctx.restore();

    const isCPU = Boolean(this.ai && !this.netRole && (this.mode !== 'training' || this.dummyMode === 'cpu'));
    const isDummyStand = this.mode === 'training' && this.dummyMode !== 'cpu';
    const showDualPC = !this.netRole && !this.ai && this.mode !== 'training';

    if (!this.touchActive) {
      if (showDualPC) {
        const p1Hit = sc.p1Pulse > 0.25 || Math.floor(t * 12) % 2 === 0;
        const p2Hit = sc.p2Pulse > 0.25 || Math.floor(t * 12) % 2 === 1;

        ctx.save();
        ctx.textAlign = 'center';
        ctx.font = 'italic 900 15px "Arial Black", sans-serif';
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#090d16';
        ctx.strokeText('P1 APERTE', 355, 254);
        ctx.fillStyle = '#38bdf8';
        ctx.fillText('P1 APERTE', 355, 254);
        ctx.strokeText('P2 APERTE', 605, 254);
        ctx.fillStyle = '#f87171';
        ctx.fillText('P2 APERTE', 605, 254);
        ctx.restore();

        this._drawClashKeycap(ctx, 355, 304, 94, 76, 'O', '#38bdf8', p1Hit);
        this._drawClashKeycap(ctx, 605, 304, 94, 76, '6', '#f87171', p2Hit);

        ctx.save();
        ctx.textAlign = 'center';
        ctx.font = '900 14px "Arial Black", sans-serif';
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#090d16';
        ctx.strokeText('ou [ ESPAÇO ]', 355, 368);
        ctx.fillStyle = '#e0f2fe';
        ctx.fillText('ou [ ESPAÇO ]', 355, 368);
        ctx.strokeText('ou [ ENTER ]', 605, 368);
        ctx.fillStyle = '#fee2e2';
        ctx.fillText('ou [ ENTER ]', 605, 368);
        ctx.restore();
      } else {
        const p1Hit = sc.p1Pulse > 0.25 || Math.floor(t * 11) % 2 === 0;
        this._drawClashKeycap(ctx, 382, 304, 108, 84, 'O', '#fde047', p1Hit);
        this._drawClashKeycap(ctx, 582, 304, 176, 72, 'ESPAÇO', '#38bdf8', p1Hit);

        ctx.save();
        ctx.textAlign = 'center';
        ctx.font = 'italic 900 18px "Arial Black", sans-serif';
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#090d16';
        ctx.strokeText('OU', 468, 310);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText('OU', 468, 310);

        ctx.font = 'italic 900 20px "Arial Black", sans-serif';
        ctx.strokeText('APERTE SEM PARAR!', this.width / 2, 374);
        ctx.fillStyle = p1Hit ? '#fef08a' : '#fb923c';
        ctx.fillText('APERTE SEM PARAR!', this.width / 2, 374);
        ctx.restore();
      }
    } else {
      // Subtle pulsing target glow rays behind the HTML giant mash button on mobile/touch
      const targetR = 76 + Math.sin(t * 18) * 8 + pulseBoost * 16;
      const tg = ctx.createRadialGradient(this.width / 2, 326, 12, this.width / 2, 326, targetR * 1.4);
      tg.addColorStop(0, 'rgba(250, 204, 21, 0.34)');
      tg.addColorStop(0.55, 'rgba(249, 115, 22, 0.16)');
      tg.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.arc(this.width / 2, 326, targetR * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Flaming Tug-of-War Bar at the Bottom of the Screen
    const barW = 680;
    const barH = 34;
    const barX = (this.width - barW) / 2;
    const barY = this.height - 96;
    const frontX = barX + barW * sc.balance;

    ctx.save();

    // Outer fiery glow behind bar
    ctx.shadowColor = '#f97316';
    ctx.shadowBlur = 26;
    ctx.fillStyle = 'rgba(10, 6, 12, 0.92)';
    ctx.fillRect(barX - 4, barY - 4, barW + 8, barH + 8);
    ctx.shadowBlur = 0;

    // Animated rising flames along the top of the bar (strongest where the fire pushes!)
    const flameCount = 34;
    for (let i = 0; i < flameCount; i++) {
      const frac = i / (flameCount - 1);
      const fx = barX + frac * barW;
      const distToFront = Math.abs(fx - frontX);
      const nearFrontBoost = Math.max(0, 1 - distToFront / 130);
      const fh = 12 + Math.sin(t * 22 + i * 1.7) * 7 + Math.cos(t * 31 + i * 2.9) * 5 + nearFrontBoost * 28;
      const fw = 15 + nearFrontBoost * 9;

      const flGrad = ctx.createLinearGradient(fx, barY + 4, fx, barY - fh);
      flGrad.addColorStop(0, 'rgba(220, 38, 38, 0.95)');
      flGrad.addColorStop(0.55, 'rgba(249, 115, 22, 0.85)');
      flGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = flGrad;
      ctx.beginPath();
      ctx.moveTo(fx - fw / 2, barY + 2);
      ctx.quadraticCurveTo(fx + Math.sin(t * 19 + i) * 5, barY - fh * 0.65, fx, barY - fh);
      ctx.quadraticCurveTo(fx - Math.sin(t * 17 + i) * 5, barY - fh * 0.65, fx + fw / 2, barY + 2);
      ctx.closePath();
      ctx.fill();
    }

    // Left bar fill (P1's blazing orange-gold fire pushing right toward P2!)
    const p1FillW = Math.max(0, frontX - barX);
    if (p1FillW > 0) {
      const g1 = ctx.createLinearGradient(barX, barY, frontX, barY);
      g1.addColorStop(0, '#991b1b');
      g1.addColorStop(0.55, '#ea580c');
      g1.addColorStop(0.88, '#facc15');
      g1.addColorStop(1, '#ffffff');
      ctx.fillStyle = g1;
      ctx.fillRect(barX, barY, p1FillW, barH);
    }

    // Right bar fill (P2's blazing crimson-amber fire pushing left toward P1!)
    const p2FillW = Math.max(0, barX + barW - frontX);
    if (p2FillW > 0) {
      const g2 = ctx.createLinearGradient(barX + barW, barY, frontX, barY);
      g2.addColorStop(0, '#7f1d1d');
      g2.addColorStop(0.55, '#dc2626');
      g2.addColorStop(0.88, '#fb923c');
      g2.addColorStop(1, '#ffffff');
      ctx.fillStyle = g2;
      ctx.fillRect(frontX, barY, p2FillW, barH);
    }

    // Animated flame streaks inside the bar
    ctx.save();
    ctx.beginPath();
    ctx.rect(barX, barY, barW, barH);
    ctx.clip();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    for (let i = 0; i < 10; i++) {
      const sx = barX + ((i * 78 + t * 240) % (barW + 80)) - 40;
      ctx.fillRect(sx, barY + 3, 28, 5);
      ctx.fillRect(barX + barW - (sx - barX), barY + barH - 8, 22, 4);
    }
    ctx.restore();

    // Bar metallic-fire border & center tick
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3;
    ctx.strokeRect(barX, barY, barW, barH);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(this.width / 2, barY - 4);
    ctx.lineTo(this.width / 2, barY + barH + 4);
    ctx.stroke();

    // Molten fireball core right at the moving clash front
    const coreR = 24 + Math.sin(t * 34) * 4;
    const coreGrad = ctx.createRadialGradient(frontX, barY + barH / 2, 2, frontX, barY + barH / 2, coreR);
    coreGrad.addColorStop(0, '#ffffff');
    coreGrad.addColorStop(0.4, '#fef08a');
    coreGrad.addColorStop(0.75, 'rgba(249, 115, 22, 0.85)');
    coreGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(frontX, barY + barH / 2, coreR, 0, Math.PI * 2);
    ctx.fill();

    // Concise bottom labels beneath the bar
    const p1Blink = sc.p1Pulse > 0.1 || Math.floor(t * 10) % 2 === 0;
    const p2Blink = sc.p2Pulse > 0.1 || Math.floor(t * 10) % 2 === 1;
    const p1Prompt = this.netRole === 'guest'
      ? '1P (HOST) LUTANDO!'
      : (this.touchActive ? 'P1: TOQUE RÁPIDO!' : 'P1: [O] / [ESPAÇO]');
    const p2Prompt = this.netRole === 'guest'
      ? (this.touchActive ? 'P2: TOQUE RÁPIDO!' : 'P2: [O] / [ESPAÇO]')
      : (this.netRole === 'host'
        ? '2P (ONLINE) LUTANDO!'
        : (isCPU ? 'CPU RESISTINDO!' : (isDummyStand ? 'P2: BONECO' : 'P2: [6] / [ENTER]')));

    ctx.font = 'italic 900 17px "Arial Black", sans-serif';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#090d16';

    ctx.textAlign = 'left';
    ctx.strokeText(p1Prompt, barX, barY + barH + 28);
    ctx.fillStyle = p1Blink ? '#fde047' : '#fb923c';
    ctx.fillText(p1Prompt, barX, barY + barH + 28);

    ctx.textAlign = 'right';
    ctx.strokeText(p2Prompt, barX + barW, barY + barH + 28);
    ctx.fillStyle = p2Blink ? '#fde047' : '#f87171';
    ctx.fillText(p2Prompt, barX + barW, barY + barH + 28);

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
    ctx.fillStyle = this.mode === 'training' ? '#38bdf8' : (this.roundTime <= 15 ? '#ef4444' : '#fef08a');
    const timerTxt = this.mode === 'training' ? '∞' : String(Math.ceil(this.roundTime)).padStart(2, '0');
    ctx.fillText(timerTxt, tx, 49);

    if (this.mode === 'arcade' && this.arcadeStage > 0) {
      ctx.font = 'bold 11px monospace';
      ctx.fillStyle = this.isBossMatch ? '#e879f9' : '#facc15';
      ctx.fillText(this.isBossMatch ? '★ BOSS FINAL ★' : `TORRE ${this.arcadeStage}/${this.arcadeTotal}`, tx, 76);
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
    } else if (this.mode !== 'training') {
      this._drawWinOrbs(ctx, p1X + barW - 34, topY + barH + 17, this.p1.wins);
    }

    ctx.fillStyle = this.p2.isBoss ? '#e879f9' : '#f8fafc';
    ctx.textAlign = 'right';
    ctx.fillText(this.p2.isBoss ? `★ ${this.p2.config.name} (BOSS)` : this.p2.config.name, p2X + barW, topY + barH + 22);
    if (this.mode === 'team3v3' && this.p2Team) {
      this._drawTeamPips(ctx, p2X + 4, topY + barH + 9, this.p2Team, this.p2TeamIdx, true);
    } else if (this.mode !== 'training') {
      this._drawWinOrbs(ctx, p2X + 12, topY + barH + 17, this.p2.wins);
    }

    // KOF Power Gauges at bottom
    this._drawPowerBar(ctx, 28, this.height - 34, 240, 14, this.p1, false);
    this._drawPowerBar(ctx, this.width - 28 - 240, this.height - 34, 240, 14, this.p2, true);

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
    ctx.strokeStyle = fighter.isBoss ? '#c084fc' : fighter.config.accent;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x, y, 58, 58);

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
    if (inMax) {
      grad.addColorStop(0, '#dc2626');
      grad.addColorStop(1, '#f97316');
    } else {
      grad.addColorStop(0, '#0284c7');
      grad.addColorStop(1, stocks >= 1 ? '#38bdf8' : '#0369a1');
    }
    ctx.fillStyle = grad;
    const barRatio = inMax ? Math.max(0, fighter.maxModeTimer / 8.0) : fillPct;
    if (!flip) {
      ctx.fillRect(x + 2, y + 2, (w - 4) * barRatio, h - 4);
    } else {
      const fw = (w - 4) * barRatio;
      ctx.fillRect(x + w - 2 - fw, y + 2, fw, h - 4);
    }

    ctx.strokeStyle = inMax ? '#fb923c' : (stocks >= 1 ? '#38bdf8' : '#475569');
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);

    ctx.font = 'bold 12px monospace';
    ctx.fillStyle = inMax ? '#fb923c' : (fighter.powerUpTimer > 0 ? '#fde047' : (stocks >= 1 ? '#fde047' : '#94a3b8'));
    ctx.textAlign = flip ? 'right' : 'left';
    const baseLabel = stocks >= 1 ? `POWER MAX x${stocks} [SUPER / MAX!]` : `POWER ${Math.floor(fighter.power)}%`;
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
